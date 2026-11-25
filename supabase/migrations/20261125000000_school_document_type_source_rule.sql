alter table public.school_document_types
  add column source_rule text not null default 'any'
  check (source_rule in ('any', 'internal', 'external'));
