create table public.school_document_templates (
  school_id uuid not null references public.schools(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80 and slug <> 'new'),
  version text not null check (version in ('draft', 'published')),
  data jsonb not null,
  primary key (school_id, slug, version)
);

alter table public.school_document_templates enable row level security;
revoke all on public.school_document_templates from public, anon, authenticated;
grant select, insert, update on public.school_document_templates to service_role;
