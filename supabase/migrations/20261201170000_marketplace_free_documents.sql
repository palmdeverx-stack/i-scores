create table public.marketplace_free_documents (
  id uuid primary key,
  owner_identity_id uuid not null references public.marketplace_sso_identities(id) on delete cascade,
  template_slug text not null check (template_slug in ('blank', 'memo')),
  title text not null check (char_length(title) between 1 and 200),
  body_html text not null check (char_length(body_html) <= 120000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index marketplace_free_documents_owner_updated_idx
  on public.marketplace_free_documents (owner_identity_id, updated_at desc, id desc);

alter table public.marketplace_free_documents enable row level security;
revoke all on public.marketplace_free_documents from public, anon, authenticated;
grant select, insert, update on public.marketplace_free_documents to service_role;
