alter table public.school_user_documents add column approval_route_snapshot jsonb;
alter table public.school_document_work
  alter column assignee_id drop not null,
  add column target_department_id uuid references public.departments(id),
  add constraint school_document_work_queue_check check (
    assignee_id is not null or role_code in ('WORKFLOW_NUMBER', 'WORKFLOW_DELIVER')
  );

create unique index school_document_work_automatic_idx
  on public.school_document_work(document_id, role_code)
  where role_code in ('WORKFLOW_NUMBER', 'WORKFLOW_DELIVER', 'WORKFLOW_NOTICE');

create or replace function public.assign_school_document_number()
returns trigger language plpgsql set search_path = public as $$
declare
  school public.schools%rowtype;
  next_number bigint;
  selected_department uuid := new.document_number_department_id;
  department_name text;
  number_prefix text;
  candidate text;
  should_issue boolean := new.issue_document_number;
begin
  new.issue_document_number := false;
  if new.incoming_registration is not null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.school_id is distinct from old.school_id
      or new.document_sequence is distinct from old.document_sequence
      or new.document_number is distinct from old.document_number
      or new.requested_document_sequence is distinct from old.requested_document_sequence
      or (old.document_sequence is not null and new.document_number_department_id is distinct from old.document_number_department_id) then
      raise exception 'Document number is immutable';
    end if;
    should_issue := should_issue and old.document_sequence is null
      and old.status = new.status
      and (old.status = 'draft' or (old.status = 'submitted' and old.approval_route_snapshot->>'numbering' in ('issue', 'department')));
  else
    should_issue := should_issue or new.status = 'reserved';
    if not should_issue then
      new.document_sequence := null;
      new.document_number := null;
    end if;
  end if;

  if not should_issue and new.document_sequence is null then
    new.document_number_department_id := null;
  end if;

  if should_issue then
    select * into school from schools where id = new.school_id for update;
    if not found then raise exception 'School not found'; end if;

    if selected_department is not null then
      if new.status not in ('draft', 'submitted') then raise exception 'Invalid status for department numbering'; end if;
      select name into department_name from departments
        where id = selected_department and school_id = new.school_id;
      if not found then raise exception 'Department not found in school' using errcode = '23503'; end if;

      number_prefix := nullif(regexp_replace(btrim(school.document_prefix), '/+$', ''), '');
      loop
        insert into school_document_department_counters(school_id, department_id, current_sequence)
          values (new.school_id, selected_department, 1)
          on conflict (school_id, department_id)
          do update set current_sequence = school_document_department_counters.current_sequence + 1
          returning current_sequence into next_number;

        candidate := concat_ws('/',
          number_prefix,
          left(btrim(department_name), 128 - coalesce(char_length(number_prefix), 0) - char_length(next_number::text)),
          next_number::text
        );
        exit when not exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number = candidate
        );
      end loop;

      new.document_sequence := next_number;
      new.document_number := candidate;
    else
      if new.requested_document_sequence is not null then
        if new.status <> 'reserved' then raise exception 'Explicit numbers require a reservation'; end if;
        next_number := new.requested_document_sequence;
        if next_number <= school.document_sequence_current or exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number_department_id is null and document_sequence = next_number
        ) then
          raise exception 'Document number unavailable' using errcode = '23505';
        end if;
      else
        next_number := school.document_sequence_current + 1;
        while exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number_department_id is null and document_sequence = next_number
        ) loop
          next_number := next_number + 1;
        end loop;
        if next_number > 999999999999 then raise exception 'Document sequence exhausted'; end if;
        update schools set document_sequence_current = next_number where id = new.school_id;
      end if;

      new.document_sequence := next_number;
      new.document_number := case when nullif(btrim(school.document_prefix), '') is null
        then next_number::text
        else regexp_replace(btrim(school.document_prefix), '/+$', '') || '/' || next_number::text
      end;
    end if;
  end if;

  if new.content is not null then
    new.content := jsonb_set(new.content, '{documentNumber}', to_jsonb(coalesce(new.document_number, '')), true);
  end if;
  return new;
end;
$$;

create function public.advance_school_document_workflow()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  doc school_user_documents%rowtype;
  route jsonb;
  destination text;
  recipient uuid;
  unit uuid;
  recipient_name text;
  next_role text;
  next_label text;
begin
  if old.completed_at is not null or new.completed_at is null
     or new.role_code not in ('APPROVER', 'SIGNATORY', 'WORKFLOW_NUMBER', 'WORKFLOW_DELIVER') then
    return new;
  end if;

  select * into doc from school_user_documents
    where id = new.document_id and school_id = new.school_id for update;
  if not found or doc.status <> 'submitted' then return new; end if;

  if new.role_code = 'WORKFLOW_DELIVER' then
    update school_user_documents set status = 'ready', completed_at = now() where id = doc.id;
    return new;
  end if;

  route := doc.approval_route_snapshot;
  if new.role_code in ('APPROVER', 'SIGNATORY') then
    if not exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'APPROVER' and result = 'approved'
    ) or exists (
      select 1 from school_document_work
      where document_id = doc.id and (
        (role_code in ('APPROVER', 'SIGNATORY') and completed_at is null)
      )
    ) or exists (
      select 1 from (
        select distinct on (assignee_id) result from school_document_work
        where document_id = doc.id and role_code = 'APPROVER'
        order by assignee_id, created_at desc, id desc
      ) as latest_approvals where result is distinct from 'approved'
    ) then
      return new;
    end if;

    if route is not null then return new; end if;

    select approval_route into route from school_document_types
    where school_id = doc.school_id and id::text = doc.content->>'documentTypeId';
    if route is null then return new; end if;
    if coalesce(route->>'destination', 'manual') = 'manual'
       and coalesce(route->>'numbering', 'none') not in ('issue', 'department') then return new; end if;
    update school_user_documents set approval_route_snapshot = route where id = doc.id;

    if route->>'numbering' in ('issue', 'department')
       and nullif(doc.document_number, '') is null and doc.incoming_registration is null then
      insert into school_document_work
        (school_id, document_id, sender_id, assignee_name, role_code, role_name)
      values
        (doc.school_id, doc.id, doc.created_by, 'ผู้มีสิทธิ์ออกเลข', 'WORKFLOW_NUMBER', 'ออกเลขหนังสือ')
      on conflict do nothing;
      return new;
    end if;
  else
    if route->>'numbering' = 'department' and doc.document_number is null then
      select id into unit from departments
      where school_id = doc.school_id and id::text = doc.content->>'departmentId';
      if unit is null then
        raise exception using errcode = '23503', message = 'Document department missing';
      end if;
    end if;
    update school_user_documents
      set issue_document_number = true, document_number_department_id = unit
      where id = doc.id and document_number is null;
    unit := null;
  end if;

  destination := route->>'destination';
  if destination = 'close' then
    update school_user_documents set status = 'ready', completed_at = now() where id = doc.id;
    next_role := 'WORKFLOW_NOTICE';
    next_label := 'รับทราบผลการปิดเรื่อง';
    recipient := doc.created_by;
  elsif destination in ('author', 'department', 'person') then
    next_role := 'WORKFLOW_DELIVER';
    next_label := 'ดำเนินการต่อหลังอนุมัติ';
    if destination = 'department' then
      select id, name into unit, recipient_name from departments
      where school_id = doc.school_id and id::text = route->>'departmentId';
    elsif destination = 'person' then
      select id into recipient from app_users
      where school_id = doc.school_id and id::text = route->>'personId'
        and is_active and role in ('school_admin', 'teacher');
    else
      recipient := doc.created_by;
    end if;
    if recipient is null and unit is null then
      recipient := doc.created_by;
      next_label := 'ตรวจสอบปลายทางและดำเนินการต่อ';
    end if;
  else
    return new;
  end if;

  if recipient is not null then
    select nullif(concat_ws(' ', first_name, last_name), '') into recipient_name
    from app_users where id = recipient and school_id = doc.school_id;
  end if;
  insert into school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name, target_department_id, role_code, role_name
  ) values (
    doc.school_id, doc.id, doc.created_by, recipient, coalesce(recipient_name, 'ผู้จัดทำ'),
    unit, next_role, next_label
  ) on conflict do nothing;
  return new;
end;
$$;

create trigger school_document_work_advance
after update of completed_at on public.school_document_work
for each row execute function public.advance_school_document_workflow();

revoke execute on function public.advance_school_document_workflow() from public, anon, authenticated;


create function public.guard_school_document_work_assignment()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  doc school_user_documents%rowtype;
begin
  if new.role_code in ('APPROVER', 'SIGNATORY') then
    select * into doc from school_user_documents
    where id = new.document_id and school_id = new.school_id for update;
    if not found or doc.status <> 'submitted' or doc.approval_route_snapshot is not null then
      raise exception using errcode = '23514', message = 'Document is not accepting approval work';
    end if;
  end if;
  return new;
end;
$$;

create trigger school_document_work_guard_assignment
before insert on public.school_document_work
for each row execute function public.guard_school_document_work_assignment();

revoke execute on function public.guard_school_document_work_assignment() from public, anon, authenticated;
