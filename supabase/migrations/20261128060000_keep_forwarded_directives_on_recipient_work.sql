create or replace function public.send_document_work_directive(
  target_school uuid,
  source_work uuid,
  sender uuid,
  recipients jsonb,
  directive_code text,
  directive_name text,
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
  where id = source_work and school_id = target_school
    and assignee_id = sender and completed_at is null
  for update;
  if not found then return false; end if;

  perform 1 from public.school_user_documents
  where id = work_document and school_id = target_school and status = 'submitted'
  for update;
  if not found then return false; end if;

  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name,
    role_code, role_name, source_work_id, forward_note
  )
  select target_school, work_document, sender, recipient.id, recipient.name,
    directive_code, directive_name, source_work, annotation
  from jsonb_to_recordset(recipients) as recipient(id uuid, name text);

  return true;
end;
$$;
