alter table public.school_document_work
  add column source_work_id uuid references public.school_document_work(id) on delete set null;

create index school_document_work_source_work_idx on public.school_document_work(source_work_id)
  where source_work_id is not null;

create function public.forward_document_work(
  target_school uuid,
  source_work uuid,
  sender uuid,
  recipient uuid,
  recipient_name text,
  target_role text,
  target_role_name text,
  target_due_date date
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  work_document uuid;
begin
  select document_id into work_document from public.school_document_work
  where id = source_work and school_id = target_school
    and assignee_id = sender and completed_at is null
  for update;
  if not found then return false; end if;

  perform 1 from public.school_user_documents
  where id = work_document and school_id = target_school and status = 'submitted'
  for update;
  if not found then return false; end if;

  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name, role_code, role_name, due_date, source_work_id
  ) values (
    target_school, work_document, sender, recipient, recipient_name, target_role, target_role_name, target_due_date, source_work
  );
  return true;
end;
$$;

revoke execute on function public.forward_document_work(uuid, uuid, uuid, uuid, text, text, text, date)
  from public, anon, authenticated;
grant execute on function public.forward_document_work(uuid, uuid, uuid, uuid, text, text, text, date)
  to service_role;

create function public.annotate_document_work(
  target_school uuid,
  target_work uuid,
  author uuid,
  annotation text
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  work_document uuid;
begin
  select document_id into work_document from public.school_document_work
  where id = target_work and school_id = target_school
    and assignee_id = author and completed_at is null
  for update;
  if not found then return false; end if;

  perform 1 from public.school_user_documents
  where id = work_document and school_id = target_school and status = 'submitted'
  for update;
  if not found then return false; end if;

  update public.school_document_work set note = annotation
  where id = target_work;
  return true;
end;
$$;

revoke execute on function public.annotate_document_work(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.annotate_document_work(uuid, uuid, uuid, text)
  to service_role;
