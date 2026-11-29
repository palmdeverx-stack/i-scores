begin;

create table public.school_order_number_counters (
  school_id uuid not null references public.schools(id) on delete cascade,
  buddhist_year integer not null,
  series text not null,
  current_sequence bigint not null check (current_sequence > 0),
  primary key (school_id, buddhist_year, series)
);

alter table public.school_order_number_counters enable row level security;
revoke all on public.school_order_number_counters from public, anon, authenticated;
grant select, insert, update on public.school_order_number_counters to service_role;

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
  is_order boolean;
  order_year integer;
  order_series text;
begin
  new.issue_document_number := false;
  if new.incoming_registration is not null then
    return new;
  end if;

  select exists (
    select 1 from public.school_document_types
    where school_id = new.school_id and id::text = new.content->>'documentTypeId' and name = 'คำสั่ง'
  ) into is_order;

  if tg_op = 'UPDATE' then
    if is_order and new.applied_number_reservation_id is distinct from old.applied_number_reservation_id then
      raise exception 'Official orders require an order number' using errcode = '23514';
    end if;
    if new.school_id is distinct from old.school_id
      or new.document_sequence is distinct from old.document_sequence
      or new.document_number is distinct from old.document_number
      or new.requested_document_sequence is distinct from old.requested_document_sequence
      or (old.document_sequence is not null and new.document_number_department_id is distinct from old.document_number_department_id) then
      raise exception 'Document number is immutable';
    end if;
    should_issue := should_issue and old.document_sequence is null and old.document_number is null
      and old.status = new.status
      and (old.status = 'draft' or (old.status = 'submitted' and coalesce(old.approval_route_snapshot, old.pre_approval_numbering_route)->>'numbering' in ('issue', 'department')));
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

    if is_order and new.status in ('draft', 'submitted') then
      order_year := extract(year from statement_timestamp() at time zone 'Asia/Bangkok')::integer + 543;
      order_series := coalesce(selected_department::text, 'central');
      if selected_department is not null then
        select name into department_name from departments
        where id = selected_department and school_id = new.school_id;
        if not found then raise exception 'Department not found in school' using errcode = '23503'; end if;
      end if;

      loop
        insert into school_order_number_counters(school_id, buddhist_year, series, current_sequence)
          values (new.school_id, order_year, order_series, 1)
          on conflict (school_id, buddhist_year, series)
          do update set current_sequence = school_order_number_counters.current_sequence + 1
          returning current_sequence into next_number;

        candidate := concat_ws('/', nullif(btrim(department_name), ''), next_number, order_year);
        exit when not exists (
          select 1 from school_user_documents
          where school_id = new.school_id and document_number = candidate
        );
      end loop;
      new.document_number := candidate;
    elsif selected_department is not null then
      if new.status not in ('draft', 'submitted') then raise exception 'Invalid status for department numbering'; end if;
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

create function public.preview_school_order_number(target_school uuid, target_department uuid)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  order_year integer := extract(year from statement_timestamp() at time zone 'Asia/Bangkok')::integer + 543;
  department_name text;
  last_number bigint;
  next_number bigint;
  candidate text;
begin
  if not exists (select 1 from public.schools where id = target_school) then return null; end if;
  if target_department is not null then
    select name into department_name from public.departments
    where id = target_department and school_id = target_school;
    if not found then return null; end if;
  end if;

  select current_sequence into last_number from public.school_order_number_counters
  where school_id = target_school and buddhist_year = order_year
    and series = coalesce(target_department::text, 'central');

  next_number := coalesce(last_number, 0) + 1;
  loop
    candidate := concat_ws('/', nullif(btrim(department_name), ''), next_number, order_year);
    exit when not exists (
      select 1 from public.school_user_documents where school_id = target_school and document_number = candidate
    );
    next_number := next_number + 1;
  end loop;

  return jsonb_build_object(
    'current', case when last_number is not null then concat_ws('/', nullif(btrim(department_name), ''), last_number, order_year) end,
    'next', candidate
  );
end;
$$;

revoke all on function public.preview_school_order_number(uuid, uuid) from public, anon, authenticated;
grant execute on function public.preview_school_order_number(uuid, uuid) to service_role;
notify pgrst, 'reload schema';

commit;
