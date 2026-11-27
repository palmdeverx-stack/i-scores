alter table public.document_field_catalog
  drop constraint document_field_catalog_option_source_check,
  add constraint document_field_catalog_option_source_check
    check (option_source ~ '^[a-z0-9][a-z0-9-]{0,79}$');
