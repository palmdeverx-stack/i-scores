alter table public.document_field_catalog
  add column presentation text check (presentation in ('details', 'dialog')),
  add column prompt text check (char_length(prompt) <= 150);
