alter table public.document_field_catalog
  add column date_display text check (date_display in ('full', 'day', 'month', 'year'));
