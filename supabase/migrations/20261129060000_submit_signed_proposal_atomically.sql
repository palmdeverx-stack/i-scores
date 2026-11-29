begin;

create or replace function public.submit_self_signed_document_proposal(
  target_school uuid,
  target_document uuid,
  sender uuid,
  expected_revision timestamptz,
  slot_key text,
  signature_image text
)
returns setof public.school_user_documents
language plpgsql
set search_path = ''
as $$
begin
  if split_part(slot_key, ':', 2) is distinct from sender::text
    or nullif(signature_image, '') is null then
    raise exception 'Invalid creator signature' using errcode = '23514';
  end if;

  return query
  update public.school_user_documents as document
  set status = 'submitted',
      submitted_at = now(),
      content = jsonb_set(
        document.content,
        '{electronicSignatures}',
        jsonb_build_object(slot_key, jsonb_build_object('image', signature_image, 'signedAt', now()))
      )
  where document.id = target_document
    and document.school_id = target_school
    and document.created_by = sender
    and document.status = 'draft'
    and document.updated_at = expected_revision
    and document.incoming_registration is null
    and document.content->>'selfSignBeforeSubmit' = 'true'
    and strpos(
      coalesce(document.content->>'bodyHtml', ''),
      'data-document-signature-slot="' || slot_key || '"'
    ) > 0
  returning document.*;
end;
$$;

revoke all on function public.submit_self_signed_document_proposal(uuid, uuid, uuid, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_self_signed_document_proposal(uuid, uuid, uuid, timestamptz, text, text)
  to service_role;

commit;
