begin;

create or replace function public.assign_document_signers_on_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  route jsonb;
  reviewer_ids jsonb;
  assignments integer;
begin
  if new.incoming_registration is null and new.content->>'selfSignBeforeSubmit' = 'true' then
    reviewer_ids := new.content->'incomingReviewerIds';
    if not coalesce(jsonb_typeof(reviewer_ids) = 'array', false) then
      raise exception 'Missing proposal reviewers' using errcode = '23514';
    end if;
    if jsonb_array_length(reviewer_ids) not between 1 and 100
      or nullif(btrim(new.content->>'incomingProposalSubject'), '') is null
      or not exists (
        select 1
        from jsonb_each(coalesce(new.content->'electronicSignatures', '{}'::jsonb)) as signature
        where split_part(signature.key, ':', 2) = new.created_by::text
      )
    then
      raise exception 'Incomplete signed proposal' using errcode = '23514';
    end if;

    insert into public.school_document_work (
      school_id, document_id, sender_id, assignee_id, assignee_name, role_code, role_name
    )
    select new.school_id, new.id, new.created_by, person.id,
      coalesce(nullif(btrim(concat_ws(' ', person.name_prefix, person.first_name, person.last_name)), ''), person.id::text),
      'INCOMING_REVIEW', new.content->>'incomingProposalSubject'
    from public.app_users as person
    where reviewer_ids ? person.id::text
      and person.school_id = new.school_id and person.is_active
      and person.role in ('teacher', 'school_admin');

    get diagnostics assignments = row_count;
    if assignments <> jsonb_array_length(reviewer_ids) then
      raise exception 'Proposal reviewers changed' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.incoming_registration is null then
    select approval_route into route from public.school_document_types
    where school_id = new.school_id and id::text = new.content->>'documentTypeId';
    if route->>'numberingTiming' = 'before_signing' and route->>'numbering' in ('issue', 'department') then
      update public.school_user_documents set pre_approval_numbering_route = route where id = new.id;

      if new.document_number is null then
        insert into public.school_document_work (
          school_id, document_id, sender_id, assignee_name, role_code, role_name
        ) values (
          new.school_id, new.id, new.created_by, 'ผู้มีสิทธิ์ออกเลข',
          'WORKFLOW_NUMBER', 'ออกเลขหนังสือก่อนลงนาม'
        ) on conflict do nothing;
        return new;
      end if;
    end if;
  end if;

  perform public.assign_document_signers(new);
  return new;
end;
$$;

commit;
