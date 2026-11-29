begin;

alter table public.school_document_work
  drop constraint school_document_work_queue_check,
  add constraint school_document_work_queue_check check (
    assignee_id is not null
    or role_code in ('WORKFLOW_NUMBER', 'WORKFLOW_DELIVER')
    or (role_code = 'READY_FORWARD' and target_department_id is not null)
  );

create unique index school_document_work_pending_ready_department_idx
  on public.school_document_work (document_id, target_department_id, role_code)
  where role_code = 'READY_FORWARD' and target_department_id is not null and completed_at is null;

create function public.forward_ready_school_document(
  target_school uuid,
  target_document uuid,
  sender uuid,
  recipient uuid,
  department uuid,
  mode text,
  instruction text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  recipient_name text;
  work_id uuid;
begin
  if (recipient is null) = (department is null)
    or mode not in ('forward', 'acknowledge')
    or (mode = 'acknowledge' and department is not null)
    or coalesce(char_length(btrim(instruction)), 0) not between 1 and 1000
  then return null; end if;

  perform 1 from public.school_user_documents
  where id = target_document and school_id = target_school and created_by = sender and status = 'ready'
  for update;
  if not found then return null; end if;

  if recipient is not null then
    select coalesce(nullif(btrim(concat_ws(' ', name_prefix, first_name, last_name)), ''), id::text)
      into recipient_name
    from public.app_users
    where id = recipient and school_id = target_school and is_active and role in ('teacher', 'school_admin');
  else
    select unit.name into recipient_name from public.departments as unit
    where unit.id = department and unit.school_id = target_school
      and exists (
        select 1
        from public.department_members as membership
        join public.app_users as member on member.id = membership.teacher_id
        where membership.department_id = unit.id and member.school_id = target_school
          and member.is_active and member.role in ('teacher', 'school_admin')
      );
  end if;
  if not found then return null; end if;

  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name, target_department_id,
    role_code, role_name, forward_note
  ) values (
    target_school, target_document, sender, recipient, recipient_name, department,
    case when mode = 'acknowledge' then 'READY_ACKNOWLEDGE' else 'READY_FORWARD' end,
    case when mode = 'acknowledge' then 'แจ้งเวียนเพื่อรับทราบ' else 'ส่งต่อหนังสือ' end,
    btrim(instruction)
  ) on conflict do nothing returning id into work_id;
  return work_id;
end;
$$;

revoke all on function public.forward_ready_school_document(uuid, uuid, uuid, uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.forward_ready_school_document(uuid, uuid, uuid, uuid, uuid, text, text)
  to service_role;

commit;
