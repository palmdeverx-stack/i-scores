create table public.document_field_catalog (
  scope text not null,
  key text not null,
  label text not null,
  kind text not null check (kind in ('references', 'phone', 'department', 'recipient', 'number', 'text')),
  active boolean not null default true,
  deleted boolean not null default false,
  primary key (scope, key)
);

alter table public.document_field_catalog enable row level security;
revoke all on table public.document_field_catalog from anon, authenticated;
grant select, insert, update, delete on table public.document_field_catalog to service_role;
