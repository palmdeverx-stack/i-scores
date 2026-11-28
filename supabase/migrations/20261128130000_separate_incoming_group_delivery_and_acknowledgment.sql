begin;

create or replace function public.submit_incoming_registration(
  target_school uuid,
  target_document uuid,
  sender uuid,
  expected_revision timestamptz,
  draft_content jsonb,
  group_member_ids uuid[]
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  result jsonb;
  registration jsonb;
  group_name text;
  saved public.school_user_documents%rowtype;
  group_only boolean := draft_content #> '{directivePlan,steps}' = '[]'::jsonb;
  group_tasks integer;
  group_role text := case
    when draft_content->'incomingRequireRecipientAcknowledgment' = 'false'::jsonb
      then 'CONTACT_GROUP_NOTICE'
    else 'CONTACT_GROUP'
  end;
begin
  if coalesce(cardinality(group_member_ids), 0) = 0 then
    raise exception 'No eligible incoming document recipients' using errcode = '23514';
  end if;

  if group_only then
    update public.school_user_documents
    set content = draft_content,
        status = 'submitted',
        submitted_at = now()
    where id = target_document and school_id = target_school and created_by = sender
      and incoming_registration is not null and status = 'draft'
      and updated_at = expected_revision
    returning * into saved;

    if not found then return null; end if;

    registration := saved.incoming_registration;
    result := jsonb_build_object(
      'content', saved.content,
      'updated_at', saved.updated_at,
      'status', saved.status,
      'submitted_at', saved.submitted_at
    );
  else
    result := public.submit_incoming_registration(
      target_school, target_document, sender, expected_revision, draft_content
    );
    if result is null then
      return result;
    end if;

    select document.incoming_registration into strict registration
    from public.school_user_documents as document
    where document.id = target_document and document.school_id = target_school;
  end if;

  group_name := registration->>'recipient';
  if public.incoming_registration_contact_group_members(target_school, group_name)
     is distinct from group_member_ids then
    raise exception 'Incoming registration contact group changed' using errcode = '23514';
  end if;

  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name,
    role_code, role_name, due_date
  )
  select target_school, target_document, sender, person.id,
    concat_ws(' ', nullif(btrim(person.name_prefix), ''), nullif(btrim(person.first_name), ''), nullif(btrim(person.last_name), '')),
    group_role, group_name,
    case when group_role = 'CONTACT_GROUP' then nullif(registration->>'dueDate', '')::date end
  from public.app_users as person
  where person.school_id = target_school and person.id = any(group_member_ids)
    and not exists (
      select 1 from public.school_document_work as work
      where work.document_id = target_document and work.assignee_id = person.id
        and work.role_code = group_role and work.completed_at is null
    );

  get diagnostics group_tasks = row_count;
  if group_tasks <> cardinality(group_member_ids) then
    raise exception 'Incoming registration contact group changed' using errcode = '23514';
  end if;

  return result;
end;
$$;

commit;
