create table public.school_external_organizations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  code text not null default gen_random_uuid()::text,
  name text not null check (btrim(name) <> ''),
  description text,
  name_en text check (name_en is null or btrim(name_en) <> ''),
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (school_id, code)
);

alter table public.school_external_organizations enable row level security;

revoke all on public.school_external_organizations from public, anon, authenticated;
grant select, insert, update, delete on public.school_external_organizations to service_role;

create trigger set_school_external_organizations_updated_at
  before update on public.school_external_organizations
  for each row execute function public.handle_updated_at();
