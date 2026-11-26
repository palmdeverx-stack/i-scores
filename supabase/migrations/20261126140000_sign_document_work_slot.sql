create function public.sign_document_work_slot(
  target_school uuid,
  target_work uuid,
  signer uuid,
  expected_updated_at timestamptz,
  slot_key text,
  signature_image text,
  completes_work boolean
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  work public.school_document_work%rowtype;
  document public.school_user_documents%rowtype;
  signed_at timestamptz := now();
begin
  select * into work from public.school_document_work
    where id = target_work and school_id = target_school and assignee_id = signer
      and role_code = 'SIGNATORY' and completed_at is null
    for update;
  if not found then return false; end if;

  select * into document from public.school_user_documents
    where id = work.document_id and school_id = target_school and status = 'submitted'
      and updated_at = expected_updated_at
    for update;
  if not found
    or split_part(slot_key, ':', 2) is distinct from signer::text
    or strpos(coalesce(document.content->>'bodyHtml', ''), 'data-document-signature-slot="' || slot_key || '"') = 0
    or coalesce(document.content->'electronicSignatures', '{}'::jsonb) ? slot_key
  then return false;
  end if;

  update public.school_user_documents
    set content = jsonb_set(
      document.content, '{electronicSignatures}',
      coalesce(document.content->'electronicSignatures', '{}'::jsonb)
        || jsonb_build_object(slot_key, jsonb_build_object('image', signature_image, 'signedAt', signed_at))
    )
    where id = document.id;

  if completes_work then
    update public.school_document_work
      set completed_at = signed_at, result = 'done'
      where id = work.id;
  end if;

  return true;
end;
$$;

revoke all on function public.sign_document_work_slot(uuid, uuid, uuid, timestamptz, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.sign_document_work_slot(uuid, uuid, uuid, timestamptz, text, text, boolean)
  to service_role;
