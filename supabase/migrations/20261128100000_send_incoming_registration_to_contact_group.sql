begin;

create function public.incoming_registration_contact_group_members(target_school uuid, group_name text)
returns uuid[]
language plpgsql
stable
set search_path = ''
as $$
declare
  recipients uuid[];
begin
  select array_agg(case when cardinality(matches.ids) = 1 then matches.ids[1] end)
    into recipients
  from public.school_document_contact_groups as contact_group
  cross join lateral jsonb_array_elements(contact_group.people) as member(person)
  cross join lateral (
    select array_agg(account.id) as ids
    from public.app_users as account
    cross join lateral (
      select concat_ws(' ', nullif(btrim(account.first_name), ''), nullif(btrim(account.last_name), '')) as full_name
    ) as names
    where account.school_id = target_school and account.is_active
      and account.role in ('teacher', 'school_admin')
      and names.full_name <> ''
      and regexp_replace(btrim(member.person->>'name'), '[[:space:]]+', ' ', 'g') in (
        regexp_replace(names.full_name, '[[:space:]]+', ' ', 'g'),
        regexp_replace(concat_ws(' ', nullif(btrim(account.name_prefix), ''), names.full_name), '[[:space:]]+', ' ', 'g')
      )
  ) as matches
  where contact_group.school_id = target_school
    and contact_group.name = group_name and contact_group.is_active;

  if recipients is null or array_position(recipients, null) is not null then
    raise exception 'Unresolved incoming registration contact group' using errcode = '23514';
  end if;

  return array(select distinct member_id from unnest(recipients) as member(member_id) order by member_id);
end;
$$;

create function public.submit_incoming_registration(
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
begin
  result := public.submit_incoming_registration(
    target_school, target_document, sender, expected_revision, draft_content
  );
  if result is null or not coalesce((draft_content->>'incomingSendToRecipientGroup')::boolean, true) then
    return result;
  end if;

  select document.incoming_registration into strict registration
  from public.school_user_documents as document
  where document.id = target_document and document.school_id = target_school;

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
    'CONTACT_GROUP', group_name, nullif(registration->>'dueDate', '')::date
  from public.app_users as person
  where person.school_id = target_school and person.id = any(group_member_ids)
    and not exists (
      select 1 from public.school_document_work as work
      where work.document_id = target_document and work.assignee_id = person.id and work.completed_at is null
    );

  return result;
end;
$$;

revoke all on function public.incoming_registration_contact_group_members(uuid, text) from public, anon, authenticated;
grant execute on function public.incoming_registration_contact_group_members(uuid, text) to service_role;
revoke all on function public.submit_incoming_registration(uuid, uuid, uuid, timestamptz, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.submit_incoming_registration(uuid, uuid, uuid, timestamptz, jsonb, uuid[]) to service_role;

commit;
