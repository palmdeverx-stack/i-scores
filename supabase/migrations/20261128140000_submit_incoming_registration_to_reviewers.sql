begin;

create function public.submit_incoming_registration(
  target_school uuid,
  target_document uuid,
  sender uuid,
  expected_revision timestamptz,
  draft_content jsonb,
  group_member_ids uuid[],
  reviewer_ids uuid[]
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  submitted jsonb;
  review_tasks integer;
begin
  if to_jsonb(reviewer_ids) is distinct from draft_content->'incomingReviewerIds'
     or coalesce(cardinality(reviewer_ids), 0) not between 1 and 100 then
    raise exception 'Invalid reviewers for incoming registration' using errcode = '23514';
  end if;

  submitted := public.submit_incoming_registration(
    target_school, target_document, sender, expected_revision, draft_content, group_member_ids
  );
  if submitted is null then return null; end if;

  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name,
    role_code, role_name, due_date
  )
  select target_school, target_document, sender, person.id,
    coalesce(nullif(btrim(concat_ws(' ', person.name_prefix, person.first_name, person.last_name)), ''), person.id::text),
    'INCOMING_REVIEW', 'พิจารณาสั่งการ',
    nullif(document.incoming_registration->>'dueDate', '')::date
  from public.app_users as person
  join public.school_user_documents as document
    on document.id = target_document and document.school_id = target_school
  where person.id = any(reviewer_ids)
    and person.school_id = target_school and person.is_active
    and person.role in ('teacher', 'school_admin');

  get diagnostics review_tasks = row_count;
  if review_tasks <> cardinality(reviewer_ids) then
    raise exception 'Incoming registration reviewers changed' using errcode = '23514';
  end if;

  return submitted;
end;
$$;

revoke all on function public.submit_incoming_registration(uuid, uuid, uuid, timestamptz, jsonb, uuid[], uuid[])
  from public, anon, authenticated;
grant execute on function public.submit_incoming_registration(uuid, uuid, uuid, timestamptz, jsonb, uuid[], uuid[])
  to service_role;

commit;
