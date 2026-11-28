alter table public.school_document_work
  add column forward_note text check (char_length(forward_note) <= 2000);

create function public.send_document_work_directive(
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
begin
  if not public.annotate_document_work(target_school, source_work, sender, annotation) then
    return false;
  end if;

  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name,
    role_code, role_name, source_work_id, forward_note
  )
  select target_school, work.document_id, sender, recipient.id, recipient.name,
    directive_code, directive_name, source_work, annotation
  from public.school_document_work as work
  cross join jsonb_to_recordset(recipients) as recipient(id uuid, name text)
  where work.id = source_work;

  return true;
end;
$$;

revoke execute on function public.send_document_work_directive(uuid, uuid, uuid, jsonb, text, text, text)
  from public, anon, authenticated;
grant execute on function public.send_document_work_directive(uuid, uuid, uuid, jsonb, text, text, text)
  to service_role;
