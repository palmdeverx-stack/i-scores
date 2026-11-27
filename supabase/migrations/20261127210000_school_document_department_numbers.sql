alter table public.school_user_documents
  add column document_number_department_id uuid;

drop index public.school_documents_sequence_key;

create unique index school_documents_sequence_key
  on public.school_user_documents (school_id, document_sequence)
  where document_sequence is not null and document_number_department_id is null;

create unique index school_documents_department_sequence_key
  on public.school_user_documents (school_id, document_number_department_id, document_sequence)
  where document_sequence is not null and document_number_department_id is not null;

create table public.school_document_department_counters (
  school_id uuid not null references public.schools(id) on delete cascade,
  department_id uuid not null,
  current_sequence bigint not null check (current_sequence between 1 and 999999999999),
  primary key (school_id, department_id)
);

alter table public.school_document_department_counters enable row level security;
revoke all on public.school_document_department_counters from anon, authenticated;
grant select, insert, update on public.school_document_department_counters to service_role;

create or replace function public.assign_school_document_number()
returns trigger language plpgsql set search_path = public as $$
declare
  school public.schools%rowtype;
  next_number bigint;
  selected_department uuid := new.document_number_department_id;
  department_name text;
  number_prefix text;
  candidate text;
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
      or new.requested_document_sequence is distinct from old.requested_document_sequence
      or (old.document_sequence is not null and new.document_number_department_id is distinct from old.document_number_department_id) then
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

  if not should_issue and new.document_sequence is null then
    new.document_number_department_id := null;
  end if;

  if should_issue then
    select * into school from schools where id = new.school_id for update;
    if not found then raise exception 'School not found'; end if;

    if selected_department is not null then
      if new.status <> 'draft' then raise exception 'Department numbering requires a draft'; end if;
      select name into department_name from departments
        where id = selected_department and school_id = new.school_id;
      if not found then raise exception 'Department not found in school' using errcode = '23503'; end if;

      number_prefix := nullif(regexp_replace(btrim(school.document_prefix), '/+$', ''), '');
      loop
        insert into school_document_department_counters(school_id, department_id, current_sequence)
          values (new.school_id, selected_department, 1)
          on conflict (school_id, department_id)
          do update set current_sequence = school_document_department_counters.current_sequence + 1
          returning current_sequence into next_number;

        candidate := concat_ws('/',
          number_prefix,
          left(btrim(department_name), 128 - coalesce(char_length(number_prefix), 0) - char_length(next_number::text)),
          next_number::text
        );
        exit when not exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number = candidate
        );
      end loop;

      new.document_sequence := next_number;
      new.document_number := candidate;
    else
      if new.requested_document_sequence is not null then
        if new.status <> 'reserved' then raise exception 'Explicit numbers require a reservation'; end if;
        next_number := new.requested_document_sequence;
        if next_number <= school.document_sequence_current or exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number_department_id is null and document_sequence = next_number
        ) then
          raise exception 'Document number unavailable' using errcode = '23505';
        end if;
      else
        next_number := school.document_sequence_current + 1;
        while exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number_department_id is null and document_sequence = next_number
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
  end if;

  if new.content is not null then
    new.content := jsonb_set(new.content, '{documentNumber}', to_jsonb(coalesce(new.document_number, '')), true);
  end if;
  return new;
end;
$$;
