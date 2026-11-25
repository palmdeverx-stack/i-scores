create table public.school_document_signer_positions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  is_active boolean not null default true
);

create unique index school_document_signer_positions_school_name_idx
  on public.school_document_signer_positions (school_id, lower(btrim(name)));

alter table public.school_document_signer_positions enable row level security;

revoke all on public.school_document_signer_positions from public, anon, authenticated;
grant select, insert, update, delete on public.school_document_signer_positions to service_role;
