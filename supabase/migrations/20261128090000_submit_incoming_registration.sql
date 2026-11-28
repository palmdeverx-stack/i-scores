begin;

create function public.submit_incoming_registration(
  target_school uuid,
  target_document uuid,
  sender uuid,
  expected_revision timestamptz,
  draft_content jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  saved public.school_user_documents%rowtype;
  deadline date;
  expected_tasks integer;
  actual_tasks integer;
begin
  update public.school_user_documents
    set content = draft_content,
        status = 'submitted',
        submitted_at = now()
    where id = target_document and school_id = target_school and created_by = sender
      and incoming_registration is not null and status = 'draft'
      and updated_at = expected_revision
    returning * into saved;

  if not found then return null; end if;

  deadline := nullif(saved.incoming_registration->>'dueDate', '')::date;

  select count(*) into expected_tasks
  from (
    select distinct entry.step->>'directiveTypeId', recipient.id
    from jsonb_array_elements(draft_content #> '{directivePlan,steps}') as entry(step)
    cross join lateral jsonb_array_elements_text(
      coalesce(entry.step->'assigneeIds', jsonb_build_array(entry.step->>'assigneeId'))
    ) as recipient(id)
  ) as expected;

  with steps as (
    select step, ordinal
    from jsonb_array_elements(draft_content #> '{directivePlan,steps}') with ordinality as entries(step, ordinal)
  ), targets as (
    select steps.ordinal, person.id as assignee_id,
      coalesce(nullif(btrim(concat_ws(' ', person.name_prefix, person.first_name, person.last_name)), ''), person.id::text) as assignee_name,
      'DIRECTIVE_' || directive.id::text as role_code,
      directive.name as role_name,
      concat_ws(E'\n', directive.name,
        case when nullif(steps.step->>'addressee', '') is not null then 'เรียน ' || (steps.step->>'addressee') end,
        nullif(steps.step->>'details', '')) as note
    from steps
    cross join lateral jsonb_array_elements_text(
      coalesce(steps.step->'assigneeIds', jsonb_build_array(steps.step->>'assigneeId'))
    ) as recipient(id)
    join public.app_users as person on person.id::text = recipient.id
      and person.school_id = target_school and person.is_active
      and person.role in ('teacher', 'school_admin')
    join public.school_document_directive_types as directive on directive.id::text = steps.step->>'directiveTypeId'
      and directive.school_id = target_school and directive.is_active
  )
  insert into public.school_document_work (
    school_id, document_id, sender_id, assignee_id, assignee_name,
    role_code, role_name, due_date, forward_note
  )
  select target_school, target_document, sender, assignee_id, assignee_name,
    role_code, role_name, deadline, left(string_agg(note, E'\n\n' order by ordinal), 2000)
  from targets
  group by assignee_id, assignee_name, role_code, role_name;

  get diagnostics actual_tasks = row_count;
  if actual_tasks = 0 or actual_tasks <> expected_tasks then
    raise exception 'No eligible incoming document recipients' using errcode = '23514';
  end if;

  return jsonb_build_object(
    'content', saved.content,
    'updated_at', saved.updated_at,
    'status', saved.status,
    'submitted_at', saved.submitted_at
  );
end;
$$;

revoke all on function public.submit_incoming_registration(uuid, uuid, uuid, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_incoming_registration(uuid, uuid, uuid, timestamptz, jsonb)
  to service_role;

commit;
