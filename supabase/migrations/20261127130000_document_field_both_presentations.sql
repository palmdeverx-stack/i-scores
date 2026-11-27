alter table public.document_field_catalog
  drop constraint document_field_catalog_presentation_check,
  add constraint document_field_catalog_presentation_check
    check (presentation in ('details', 'dialog', 'both'));
