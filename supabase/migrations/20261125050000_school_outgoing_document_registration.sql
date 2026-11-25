alter table public.school_user_documents
  add column outgoing_registration jsonb,
  add constraint school_outgoing_registration_object
    check (outgoing_registration is null or jsonb_typeof(outgoing_registration) = 'object');
