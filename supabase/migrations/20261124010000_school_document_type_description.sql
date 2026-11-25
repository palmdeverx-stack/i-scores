alter table public.school_document_types
  add column description text
    check (description is null or char_length(description) <= 1000);
