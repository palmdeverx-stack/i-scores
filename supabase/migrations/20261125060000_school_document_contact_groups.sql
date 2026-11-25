create table public.school_document_contact_groups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  people jsonb not null default '[]'::jsonb
    check (jsonb_typeof(people) = 'array' and jsonb_array_length(people) <= 100),
  is_active boolean not null default true,
  unique (school_id, name)
);

alter table public.school_document_contact_groups enable row level security;

revoke all on public.school_document_contact_groups from public, anon, authenticated;
grant select, insert, update, delete on public.school_document_contact_groups to service_role;
