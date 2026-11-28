alter table public.school_document_types
  add column approval_route jsonb,
  add constraint school_document_types_approval_route_object
    check (jsonb_typeof(approval_route) = 'object');
