begin;

create or replace function public.advance_school_document_workflow()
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
  issued_number text;
begin
  if old.completed_at is not null or new.completed_at is null
     or new.role_code not in ('APPROVER', 'SIGNATORY', 'WORKFLOW_NUMBER', 'WORKFLOW_DELIVER') then
    return new;
  end if;

  select * into doc from school_user_documents
    where id = new.document_id and school_id = new.school_id for update;
  if not found or doc.status <> 'submitted' then return new; end if;

  if exists (
    select 1 from (
      select distinct on (assignee_id) result
      from school_document_work
      where school_id = doc.school_id and document_id = doc.id and role_code = 'SIGNATORY'
      order by assignee_id, created_at desc, id desc
    ) as latest_signatures where result = 'rejected'
  ) then
    return new;
  end if;

  if new.role_code = 'WORKFLOW_DELIVER' then
    update school_user_documents set status = 'ready', completed_at = now() where id = doc.id;
    return new;
  end if;

  route := coalesce(doc.approval_route_snapshot, doc.pre_approval_numbering_route);
  if route is null then
    select approval_route into route from school_document_types
    where school_id = doc.school_id and id::text = doc.content->>'documentTypeId';
  end if;
  if route is null then return new; end if;

  if new.role_code = 'WORKFLOW_NUMBER' then
    if route->>'numbering' = 'department' and doc.document_number is null then
      select id into unit from departments
      where school_id = doc.school_id and id::text = doc.content->>'departmentId';
      if unit is null then
        raise exception using errcode = '23503', message = 'Document department missing';
      end if;
    end if;
    update school_user_documents
      set issue_document_number = true, document_number_department_id = unit
      where id = doc.id and document_number is null
      returning document_number into issued_number;
    if doc.document_number is null and issued_number is null then
      raise exception using errcode = '23514', message = 'Document number was not issued';
    end if;
    if route->>'numberingTiming' = 'before_signing' and doc.approval_route_snapshot is null then
      perform public.assign_document_signers(doc);
      return new;
    end if;
    unit := null;
  elsif doc.approval_route_snapshot is not null then
    return new;
  end if;

  if route->>'numberingTiming' = 'after_signing'
     and route->>'numbering' in ('issue', 'department')
     and doc.incoming_registration is null then
    if not exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'SIGNATORY' and result = 'done'
    ) or exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'SIGNATORY' and completed_at is null
    ) then
      return new;
    end if;

    if new.role_code <> 'WORKFLOW_NUMBER' and nullif(doc.document_number, '') is null then
      update school_user_documents set pre_approval_numbering_route = route where id = doc.id;
      insert into school_document_work
        (school_id, document_id, sender_id, assignee_name, role_code, role_name)
      values
        (doc.school_id, doc.id, doc.created_by, 'ผู้มีสิทธิ์ออกเลข', 'WORKFLOW_NUMBER', 'ออกเลขหนังสือหลังลงนาม')
      on conflict do nothing;
      return new;
    end if;
  elsif new.role_code <> 'WORKFLOW_NUMBER' and (
    not exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'APPROVER' and result = 'approved'
    ) or exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'SIGNATORY' and completed_at is null
    )
  ) then
    return new;
  end if;

  if doc.approval_route_snapshot is null then
    if exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'APPROVER' and completed_at is null
    ) or exists (
      select 1 from (
        select distinct on (assignee_id) result from school_document_work
        where document_id = doc.id and role_code = 'APPROVER'
        order by assignee_id, created_at desc, id desc
      ) as latest_approvals where result is distinct from 'approved'
    ) then
      return new;
    end if;

    if coalesce(route->>'destination', 'manual') = 'manual'
       and coalesce(route->>'numbering', 'none') not in ('issue', 'department') then return new; end if;
    update school_user_documents set approval_route_snapshot = route where id = doc.id;

    if new.role_code <> 'WORKFLOW_NUMBER'
       and route->>'numbering' in ('issue', 'department')
       and nullif(doc.document_number, '') is null and doc.incoming_registration is null then
      insert into school_document_work
        (school_id, document_id, sender_id, assignee_name, role_code, role_name)
      values
        (doc.school_id, doc.id, doc.created_by, 'ผู้มีสิทธิ์ออกเลข', 'WORKFLOW_NUMBER', 'ออกเลขหนังสือ')
      on conflict do nothing;
      return new;
    end if;
  end if;

  destination := route->>'destination';
  if destination = 'close' then
    update school_user_documents set status = 'ready', completed_at = now() where id = doc.id;
    next_role := 'WORKFLOW_NOTICE';
    next_label := 'รับทราบผลการปิดเรื่อง';
    recipient := doc.created_by;
  elsif destination in ('author', 'department', 'person') then
    next_role := 'WORKFLOW_DELIVER';
    next_label := case
      when route->>'numberingTiming' = 'after_signing' then 'ดำเนินการต่อหลังออกเลข'
      else 'ดำเนินการต่อหลังอนุมัติ'
    end;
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

create or replace function public.guard_school_document_work_assignment()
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
    if doc.pre_approval_numbering_route->>'numberingTiming' = 'before_signing'
       and doc.document_number is null then
      raise exception using errcode = '23514', message = 'Document is waiting for numbering';
    end if;
    if new.role_code = 'SIGNATORY'
       and doc.pre_approval_numbering_route->>'numberingTiming' = 'after_signing' then
      raise exception using errcode = '23514', message = 'Document has finished signing';
    end if;
  end if;
  return new;
end;
$$;

commit;
