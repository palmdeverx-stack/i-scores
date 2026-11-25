alter table public.school_user_documents
  add column issue_document_number boolean not null default false;

create or replace function public.assign_school_document_number()
returns trigger language plpgsql set search_path = public as $$
declare
  school public.schools%rowtype;
  next_number bigint;
  should_issue boolean := new.issue_document_number;
begin
  new.issue_document_number := false;
  if new.incoming_registration is not null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.school_id is distinct from old.school_id
      or new.document_sequence is distinct from old.document_sequence
      or new.document_number is distinct from old.document_number
      or new.requested_document_sequence is distinct from old.requested_document_sequence then
      raise exception 'Document number is immutable';
    end if;
    should_issue := should_issue and old.document_sequence is null
      and old.status = 'draft' and new.status = 'draft';
  else
    should_issue := should_issue or new.status = 'reserved';
    if not should_issue then
      new.document_sequence := null;
      new.document_number := null;
    end if;
  end if;

  if should_issue then
    select * into school from schools where id = new.school_id for update;
    if not found then raise exception 'School not found'; end if;

    if new.requested_document_sequence is not null then
      if new.status <> 'reserved' then raise exception 'Explicit numbers require a reservation'; end if;
      next_number := new.requested_document_sequence;
      if next_number <= school.document_sequence_current or exists (
        select 1 from school_user_documents
        where school_id = new.school_id and document_sequence = next_number
      ) then
        raise exception 'Document number unavailable' using errcode = '23505';
      end if;
    else
      next_number := school.document_sequence_current + 1;
      while exists (
        select 1 from school_user_documents
        where school_id = new.school_id and document_sequence = next_number
      ) loop
        next_number := next_number + 1;
      end loop;
      if next_number > 999999999999 then raise exception 'Document sequence exhausted'; end if;
      update schools set document_sequence_current = next_number where id = new.school_id;
    end if;

    new.document_sequence := next_number;
    new.document_number := case when nullif(btrim(school.document_prefix), '') is null
      then next_number::text
      else regexp_replace(btrim(school.document_prefix), '/+$', '') || '/' || next_number::text
    end;
  end if;

  if new.content is not null then
    new.content := jsonb_set(new.content, '{documentNumber}', to_jsonb(coalesce(new.document_number, '')), true);
  end if;
  return new;
end;
$$;
