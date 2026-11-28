create function public.assign_document_signers_on_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name, role_code, role_name
  )
  select distinct new.school_id, new.id, new.created_by, person.id,
    coalesce(nullif(btrim(concat_ws(' ', person.name_prefix, person.first_name, person.last_name)), ''), person.id::text),
    'SIGNATORY', duty.name
  from jsonb_array_elements(
    case when jsonb_typeof(new.content->'signers') = 'array'
      then new.content->'signers' else '[]'::jsonb end
  ) as signer
  join public.app_users as person
    on person.id::text = signer->>'personId'
    and person.school_id = new.school_id
    and person.is_active and person.role in ('teacher', 'school_admin')
  join public.school_document_signature_roles as duty
    on duty.school_id = new.school_id and duty.code = 'SIGNATORY' and duty.is_active
  where nullif(btrim(signer->>'name'), '') is not null
  on conflict do nothing;

  return new;
end;
$$;

create trigger school_documents_assign_signers
after update of status on public.school_user_documents
for each row
when (old.status = 'draft' and new.status = 'submitted')
execute function public.assign_document_signers_on_submission();

revoke execute on function public.assign_document_signers_on_submission() from public, anon, authenticated;
