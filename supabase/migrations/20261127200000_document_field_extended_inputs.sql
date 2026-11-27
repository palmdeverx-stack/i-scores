alter table public.document_field_catalog
  drop constraint document_field_catalog_kind_check,
  add constraint document_field_catalog_kind_check
    check (kind in (
      'references', 'phone', 'department', 'recipient', 'number',
      'text', 'date', 'datetime', 'textarea', 'autocomplete', 'time',
      'number-input', 'phone-input', 'checkbox', 'switch', 'slider', 'rating',
      'code', 'country-select', 'select', 'radio-group', 'multi-select',
      'multi-checkbox', 'multi-switch', 'editor'
    )),
  drop constraint document_field_catalog_autocomplete_source_check,
  add constraint document_field_catalog_choice_source_check
    check (
      kind not in ('autocomplete', 'select', 'radio-group', 'multi-select', 'multi-checkbox', 'multi-switch')
      or (option_source is not null and option_source <> 'manual')
    );
