begin;

create function public.assign_issued_order_signatory(
  target_school uuid, target_document uuid, owner_id uuid, expected_revision timestamptz,
  recipient uuid, signer jsonb, rendered_body text
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  doc public.school_user_documents%rowtype;
  duty text;
begin
  select * into doc from public.school_user_documents
  where id = target_document and school_id = target_school and created_by = owner_id
    and status = 'submitted' and document_number is not null
    and pre_approval_numbering_route->>'numberingTiming' = 'after_proposal'
    and approval_route_snapshot is null and updated_at = expected_revision
    and incoming_registration is null and outgoing_registration is null
  for update;
  if not found or not exists (
    select 1 from public.school_document_types
    where school_id = target_school and id::text = doc.content->>'documentTypeId' and name = 'คำสั่ง'
  ) or exists (
    select 1 from public.school_document_work
    where document_id = target_document and school_id = target_school
      and role_code = 'SIGNATORY' and assignee_id = recipient
  ) or coalesce(jsonb_array_length(doc.content->'signers'), 0) >= 20 then return false; end if;

  if not exists (
    select 1 from public.app_users where id = recipient and school_id = target_school
      and is_active and role in ('school_admin','teacher')
  ) then return false; end if;

  select name into duty from public.school_document_signature_roles
  where school_id = target_school and code = 'SIGNATORY' and is_active;
  if duty is null then return false; end if;

  update public.school_user_documents
  set content = doc.content || jsonb_build_object(
    'bodyHtml', rendered_body,
    'signers', coalesce(doc.content->'signers','[]'::jsonb) || jsonb_build_array(signer)
  )
  where id = target_document;
  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name, role_code, role_name
  ) values (target_school,target_document,owner_id,recipient,signer->>'name','SIGNATORY',duty);
  return true;
end;
$$;

revoke all on function public.assign_issued_order_signatory(uuid,uuid,uuid,timestamptz,uuid,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.assign_issued_order_signatory(uuid,uuid,uuid,timestamptz,uuid,jsonb,text)
  to service_role;
notify pgrst, 'reload schema';

commit;
