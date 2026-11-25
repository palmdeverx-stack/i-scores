alter table public.school_document_types
  drop constraint school_document_types_source_rule_check,
  alter column source_rule set default 'none',
  add constraint school_document_types_source_rule_check
    check (source_rule in ('none', 'any', 'internal', 'external'));
