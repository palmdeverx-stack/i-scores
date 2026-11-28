create function public.confirm_document_work_directives(
  target_school uuid,
  target_work uuid,
  sender uuid,
  expected_revision timestamptz,
  rendered_body text,
  directives jsonb,
  work_result text,
  work_note text,
  signature_slot text,
  signature_image text
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  work public.school_document_work%rowtype;
  directive jsonb;
begin
  select * into work from public.school_document_work
    where id = target_work and school_id = target_school
      and assignee_id = sender and completed_at is null
    for update;
  if not found then return false; end if;

  perform 1 from public.school_user_documents
    where id = work.document_id and school_id = target_school
      and status = 'submitted' and updated_at = expected_revision
    for update;
  if not found then return false; end if;

  if work.role_code = 'SIGNATORY' and (
    signature_slot is null or signature_image is null or
    not public.sign_document_work_slot(target_school, target_work, sender,
      expected_revision, signature_slot, signature_image, false)
  ) then
    return false;
  end if;

  for directive in select value from jsonb_array_elements(directives)
  loop
    if not public.send_document_work_directive(target_school, target_work, sender,
      directive->'recipients', directive->>'code', directive->>'name', directive->>'annotation') then
      raise exception using errcode = '23514', message = 'Document work no longer accepts directives';
    end if;
  end loop;

  update public.school_user_documents
    set content = jsonb_set(content, '{bodyHtml}', to_jsonb(rendered_body))
    where id = work.document_id;

  update public.school_document_work
    set result = work_result, completed_at = now(), note = coalesce(nullif(work_note, ''), note)
    where id = work.id;
  return true;
end;
$$;

revoke execute on function public.confirm_document_work_directives(uuid, uuid, uuid, timestamptz, text, jsonb, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.confirm_document_work_directives(uuid, uuid, uuid, timestamptz, text, jsonb, text, text, text, text)
  to service_role;
