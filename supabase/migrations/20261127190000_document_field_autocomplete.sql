alter table public.document_field_catalog
  drop constraint document_field_catalog_kind_check,
  add constraint document_field_catalog_kind_check
    check (kind in ('references', 'phone', 'department', 'recipient', 'number', 'text', 'date', 'datetime', 'textarea', 'autocomplete')),
  add constraint document_field_catalog_autocomplete_source_check
    check (kind <> 'autocomplete' or (option_source is not null and option_source <> 'manual'));
