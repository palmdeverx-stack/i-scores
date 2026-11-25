alter table public.school_external_organizations
  add column details jsonb,
  add constraint school_external_organizations_details_object
    check (details is null or jsonb_typeof(details) = 'object');
