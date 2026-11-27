alter table public.document_field_catalog
  drop constraint document_field_catalog_date_display_check,
  add constraint document_field_catalog_date_display_check
    check (date_display in ('full', 'day', 'month', 'year', 'day-month', 'day-year', 'month-year'));
