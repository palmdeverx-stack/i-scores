create table public.system_document_templates (
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80 and slug <> 'new'),
  version text not null check (version in ('draft', 'published')),
  data jsonb not null,
  primary key (slug, version)
);

alter table public.system_document_templates enable row level security;
revoke all on public.system_document_templates from public, anon, authenticated;
grant select, insert, update on public.system_document_templates to service_role;
