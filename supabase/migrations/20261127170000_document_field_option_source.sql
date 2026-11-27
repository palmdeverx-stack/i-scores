alter table public.document_field_catalog
  add column option_source text
  check (option_source in ('manual', 'contact-groups', 'departments', 'document-types', 'external-organizations'));
