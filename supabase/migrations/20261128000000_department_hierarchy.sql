alter table public.departments
  add column parent_id uuid,
  add constraint departments_school_id_id_key unique (school_id, id),
  add constraint departments_parent_id_fkey
    foreign key (school_id, parent_id) references public.departments (school_id, id);

create index departments_parent_id_idx on public.departments (school_id, parent_id);

create function public.check_department_hierarchy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.school_id::text, 0));

  if new.parent_id = new.id or exists (
    with recursive ancestors as (
      select id, parent_id from public.departments
      where school_id = new.school_id and id = new.parent_id
      union
      select department.id, department.parent_id
      from public.departments as department
      join ancestors on department.id = ancestors.parent_id
      where department.school_id = new.school_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception using errcode = '23514', message = 'Department hierarchy cycle';
  end if;

  return new;
end;
$$;

create trigger departments_check_hierarchy
before insert or update of parent_id on public.departments
for each row execute function public.check_department_hierarchy();
