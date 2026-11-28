begin;

lock table public.school_user_documents in share row exclusive mode;

create table public.school_incoming_registration_counters (
  school_id uuid not null references public.schools(id) on delete cascade,
  calendar_year integer not null check (calendar_year between 1 and 9999),
  last_number bigint not null check (last_number >= 0),
  primary key (school_id, calendar_year)
);

alter table public.school_incoming_registration_counters enable row level security;
revoke all on public.school_incoming_registration_counters from public, anon, authenticated;
grant select, insert, update on public.school_incoming_registration_counters to service_role;

-- Keep the numbers already recorded. Start after the largest recognizable
-- sequence for each school and year, including legacy numbers such as 007/2569.
with legacy as (
  select
    school_id,
    substring(incoming_registration->>'receivedDate' from '^[0-9]{4}') as calendar_year,
    substring(
      btrim(incoming_registration->>'registrationNumber')
      from '^([0-9]{1,18})(/[0-9]{4})?$'
    ) as sequence
  from public.school_user_documents
  where incoming_registration is not null
)
insert into public.school_incoming_registration_counters (school_id, calendar_year, last_number)
select school_id, calendar_year::integer, max(sequence::bigint)
from legacy
where calendar_year is not null and calendar_year <> '0000' and sequence is not null
group by school_id, calendar_year;

drop index public.school_incoming_registration_number_idx;

create unique index school_incoming_registration_number_idx
  on public.school_user_documents (
    school_id,
    (left(incoming_registration->>'receivedDate', 4)),
    (incoming_registration->>'registrationNumber')
  )
  where incoming_registration is not null;

create function public.assign_incoming_registration_number()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  received_year integer := extract(year from (new.incoming_registration->>'receivedDate')::date);
  assigned_number bigint;
begin
  insert into public.school_incoming_registration_counters as counter
    (school_id, calendar_year, last_number)
  values (new.school_id, received_year, 1)
  on conflict (school_id, calendar_year) do update
    set last_number = counter.last_number + 1
  returning last_number into assigned_number;

  new.incoming_registration := jsonb_set(
    new.incoming_registration,
    '{registrationNumber}',
    to_jsonb(assigned_number::text)
  );
  return new;
end;
$$;

revoke all on function public.assign_incoming_registration_number() from public, anon, authenticated;
grant execute on function public.assign_incoming_registration_number() to service_role;

create trigger assign_incoming_registration_number
  before insert on public.school_user_documents
  for each row when (new.incoming_registration is not null)
  execute function public.assign_incoming_registration_number();

commit;
