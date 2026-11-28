begin;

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
    and assignee_id = sender
    and (completed_at is null or (role_code = 'CONTACT_GROUP' and result = 'done'))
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

create or replace function public.confirm_document_work_directives(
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
      and assignee_id = sender
      and (completed_at is null or (role_code = 'CONTACT_GROUP' and result = 'done'))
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
    set result = work_result, completed_at = coalesce(completed_at, now()), note = coalesce(nullif(work_note, ''), note)
    where id = work.id;
  return true;
end;
$$;

commit;
