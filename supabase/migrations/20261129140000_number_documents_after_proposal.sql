begin;

create or replace function public.assign_document_signers_on_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  route jsonb;
  reviewer_ids jsonb;
  assignments integer;
begin
  if new.incoming_registration is null and new.outgoing_registration is null then
    route := public.resolve_school_document_approval_route(new.school_id, new.content->>'documentTypeId');
  end if;
  if route->>'numberingTiming' = 'after_proposal' and route->>'numbering' in ('issue', 'department') then
    reviewer_ids := new.content->'incomingReviewerIds';
    if not coalesce(jsonb_typeof(reviewer_ids) = 'array', false) then
      raise exception 'กรุณาเลือกผู้ตรวจสอบก่อนส่ง' using errcode = '23514';
    end if;
    if jsonb_array_length(reviewer_ids) not between 1 and 100
      or nullif(btrim(new.content->>'incomingProposalSubject'), '') is null
      or new.content->>'selfSignBeforeSubmit' = 'true'
      or new.document_number is not null
    then
      raise exception 'กรุณาตรวจข้อมูลการเสนอพิจารณาก่อนออกเลข' using errcode = '23514';
    end if;

    update public.school_user_documents set pre_approval_numbering_route = route where id = new.id;
    insert into public.school_document_work (
      school_id, document_id, sender_id, assignee_id, assignee_name, role_code, role_name
    )
    select new.school_id, new.id, new.created_by, person.id,
      coalesce(nullif(btrim(concat_ws(' ', person.name_prefix, person.first_name, person.last_name)), ''), person.id::text),
      'PROPOSAL_VERIFY', new.content->>'incomingProposalSubject'
    from public.app_users as person
    where reviewer_ids ? person.id::text
      and person.school_id = new.school_id and person.is_active
      and person.role in ('teacher', 'school_admin');
    get diagnostics assignments = row_count;
    if assignments <> jsonb_array_length(reviewer_ids) then
      raise exception 'ผู้พิจารณาบางคนไม่พร้อมรับงานเอกสาร' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.incoming_registration is null and new.content->>'selfSignBeforeSubmit' = 'true' then
    reviewer_ids := new.content->'incomingReviewerIds';
    if not coalesce(jsonb_typeof(reviewer_ids) = 'array', false) then
      raise exception 'Missing proposal reviewers' using errcode = '23514';
    end if;
    if jsonb_array_length(reviewer_ids) not between 1 and 100
      or nullif(btrim(new.content->>'incomingProposalSubject'), '') is null
      or not exists (
        select 1
        from jsonb_each(coalesce(new.content->'electronicSignatures', '{}'::jsonb)) as signature
        where split_part(signature.key, ':', 2) = new.created_by::text
      )
    then
      raise exception 'Incomplete signed proposal' using errcode = '23514';
    end if;

    insert into public.school_document_work (
      school_id, document_id, sender_id, assignee_id, assignee_name, role_code, role_name
    )
    select new.school_id, new.id, new.created_by, person.id,
      coalesce(nullif(btrim(concat_ws(' ', person.name_prefix, person.first_name, person.last_name)), ''), person.id::text),
      'INCOMING_REVIEW', new.content->>'incomingProposalSubject'
    from public.app_users as person
    where reviewer_ids ? person.id::text
      and person.school_id = new.school_id and person.is_active
      and person.role in ('teacher', 'school_admin');

    get diagnostics assignments = row_count;
    if assignments <> jsonb_array_length(reviewer_ids) then
      raise exception 'Proposal reviewers changed' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.incoming_registration is null then
    route := public.resolve_school_document_approval_route(new.school_id, new.content->>'documentTypeId');
    if route->>'numberingTiming' = 'before_signing' and route->>'numbering' in ('issue', 'department') then
      update public.school_user_documents set pre_approval_numbering_route = route where id = new.id;

      if new.document_number is null then
        insert into public.school_document_work (
          school_id, document_id, sender_id, assignee_name, role_code, role_name
        ) values (
          new.school_id, new.id, new.created_by, 'ผู้มีสิทธิ์ออกเลข',
          'WORKFLOW_NUMBER', 'ออกเลขหนังสือก่อนลงนาม'
        ) on conflict do nothing;
        return new;
      end if;
    end if;
  end if;

  perform public.assign_document_signers(new);
  return new;
end;
$$;

create or replace function public.advance_school_document_workflow_for(
  target_school uuid,
  target_document uuid,
  completed_role text
)
returns void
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
  select * into doc from school_user_documents
    where id = target_document and school_id = target_school for update;
  if not found or doc.status <> 'submitted' then return; end if;
  if completed_role = 'PROPOSAL_APPROVE'
     and (doc.incoming_registration is not null or doc.outgoing_registration is not null) then
    return;
  end if;

  if exists (
    select 1 from (
      select distinct on (assignee_id) result
      from school_document_work
      where school_id = doc.school_id and document_id = doc.id and role_code = 'SIGNATORY'
      order by assignee_id, created_at desc, id desc
    ) as latest_signatures where result = 'rejected'
  ) then
    return;
  end if;

  if completed_role = 'WORKFLOW_DELIVER' then
    update school_user_documents set status = 'ready', completed_at = now() where id = doc.id;
    return;
  end if;

  route := coalesce(doc.approval_route_snapshot, doc.pre_approval_numbering_route);
  if route is null then
    route := public.resolve_school_document_approval_route(doc.school_id, doc.content->>'documentTypeId');
  end if;
  if route is null then return; end if;

  if route->>'numberingTiming' = 'after_proposal' then
    if not exists (
      select 1 from school_document_work
      where school_id = doc.school_id and document_id = doc.id and role_code = 'PROPOSAL_VERIFY'
    ) or exists (
      select 1 from school_document_work
      where school_id = doc.school_id and document_id = doc.id and role_code = 'PROPOSAL_VERIFY'
        and (completed_at is null or result is distinct from 'done')
    ) then return; end if;

    if completed_role = 'PROPOSAL_VERIFY' then
      insert into school_document_work
        (school_id, document_id, sender_id, assignee_name, role_code, role_name)
      values (
        doc.school_id, doc.id, doc.created_by, 'ผู้มีสิทธิ์ออกเลข', 'WORKFLOW_NUMBER',
        'ออกเลขหลังเสนอพิจารณา'
      ) on conflict do nothing;
      return;
    end if;

    if completed_role = 'SIGNATORY' and (
      doc.document_number is null
      or not exists (
        select 1 from school_document_work where school_id = doc.school_id and document_id = doc.id
          and role_code = 'SIGNATORY' and result = 'done'
      ) or exists (
        select 1 from school_document_work where school_id = doc.school_id and document_id = doc.id
          and role_code = 'SIGNATORY' and completed_at is null
      )
    ) then return; end if;
    if completed_role not in ('SIGNATORY', 'WORKFLOW_NUMBER') then return; end if;
  end if;

  if completed_role = 'WORKFLOW_NUMBER' then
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
    if route->>'numberingTiming' in ('before_signing', 'after_proposal') and doc.approval_route_snapshot is null then
      perform public.assign_document_signers(doc);
      return;
    end if;
    unit := null;
  elsif doc.approval_route_snapshot is not null then
    return;
  end if;

  if route->>'numberingTiming' = 'after_signing'
     and route->>'numbering' in ('issue', 'department')
     and doc.incoming_registration is null then
    if not (
      exists (
        select 1 from school_document_work
        where document_id = doc.id and role_code = 'SIGNATORY' and result = 'done'
      ) or (
        coalesce(doc.content->>'selfSignBeforeSubmit' = 'true', false) and exists (
          select 1 from jsonb_each(coalesce(doc.content->'electronicSignatures', '{}'::jsonb)) as signature
          where split_part(signature.key, ':', 2) = doc.created_by::text
        )
      )
    ) or exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'SIGNATORY' and completed_at is null
    ) then
      return;
    end if;

    if completed_role <> 'WORKFLOW_NUMBER' and nullif(doc.document_number, '') is null then
      update school_user_documents set pre_approval_numbering_route = route where id = doc.id;
      insert into school_document_work
        (school_id, document_id, sender_id, assignee_name, role_code, role_name)
      values
        (doc.school_id, doc.id, doc.created_by, 'ผู้มีสิทธิ์ออกเลข', 'WORKFLOW_NUMBER', 'ออกเลขหนังสือหลังลงนาม')
      on conflict do nothing;
      return;
    end if;
  elsif route->>'numberingTiming' is distinct from 'after_proposal' and completed_role <> 'WORKFLOW_NUMBER' and (
    not exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code in ('APPROVER', 'PROPOSAL_APPROVE') and result = 'approved'
    ) or exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code = 'SIGNATORY' and completed_at is null
    )
  ) then
    return;
  end if;

  if doc.approval_route_snapshot is null then
    if exists (
      select 1 from school_document_work
      where document_id = doc.id and role_code in ('APPROVER', 'PROPOSAL_APPROVE') and completed_at is null
    ) or exists (
      select 1 from (
        select distinct on (role_code, assignee_id) result from school_document_work
        where document_id = doc.id and role_code in ('APPROVER', 'PROPOSAL_APPROVE')
        order by role_code, assignee_id, created_at desc, id desc
      ) as latest_approvals where result is distinct from 'approved'
    ) then
      return;
    end if;

    if coalesce(route->>'destination', 'manual') = 'manual'
       and coalesce(route->>'numbering', 'none') not in ('issue', 'department') then return; end if;
    update school_user_documents set approval_route_snapshot = route where id = doc.id;

    if completed_role <> 'WORKFLOW_NUMBER'
       and route->>'numbering' in ('issue', 'department')
       and nullif(doc.document_number, '') is null and doc.incoming_registration is null then
      insert into school_document_work
        (school_id, document_id, sender_id, assignee_name, role_code, role_name)
      values
        (doc.school_id, doc.id, doc.created_by, 'ผู้มีสิทธิ์ออกเลข', 'WORKFLOW_NUMBER', 'ออกเลขหนังสือ')
      on conflict do nothing;
      return;
    end if;
  end if;

  destination := route->>'destination';
  if route->>'numberingTiming' = 'after_proposal' and coalesce(destination, 'manual') = 'manual' then
    update school_user_documents set status = 'ready', completed_at = now() where id = doc.id;
    return;
  elsif destination = 'close' then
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
    return;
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
  return;
end;
$$;

create or replace function public.advance_school_document_workflow()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.completed_at is null
     and new.completed_at is not null
     and new.role_code in ('APPROVER', 'PROPOSAL_APPROVE', 'PROPOSAL_VERIFY', 'SIGNATORY', 'WORKFLOW_NUMBER', 'WORKFLOW_DELIVER')
  then
    perform public.advance_school_document_workflow_for(new.school_id, new.document_id, new.role_code);
  end if;
  return new;
end;
$$;

create function public.guard_school_document_review_numbering()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'draft' and new.issue_document_number and new.incoming_registration is null
    and public.resolve_school_document_approval_route(new.school_id, new.content->>'documentTypeId')->>'numberingTiming' = 'after_proposal' then
    raise exception 'ต้องตรวจสอบเอกสารก่อนออกเลข' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger school_documents_00_review_numbering
before insert or update of issue_document_number on public.school_user_documents
for each row execute function public.guard_school_document_review_numbering();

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
    if doc.pre_approval_numbering_route->>'numberingTiming' in ('before_signing', 'after_proposal')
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
