create table public.school_document_signature_roles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  code text not null check (code ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  sort_order integer not null default 100,
  is_active boolean not null default true,
  unique (school_id, code)
);

create unique index school_document_signature_roles_school_name_idx
  on public.school_document_signature_roles (school_id, lower(btrim(name)));

alter table public.school_document_signature_roles enable row level security;
revoke all on public.school_document_signature_roles from public, anon, authenticated;
grant select, insert, update, delete on public.school_document_signature_roles to service_role;

create function public.seed_school_document_signature_roles(school uuid)
returns void language sql set search_path = '' as $$
  insert into public.school_document_signature_roles (school_id, code, name, sort_order)
  values
    (school, 'AUTHOR', 'ผู้จัดทำ', 10),
    (school, 'PROPOSER', 'ผู้เสนอเรื่อง', 20),
    (school, 'REVIEWER', 'ผู้ตรวจสอบ', 30),
    (school, 'ENDORSER', 'ผู้ให้ความเห็น', 40),
    (school, 'APPROVER', 'ผู้อนุมัติ', 50),
    (school, 'SIGNATORY', 'ผู้ลงนาม', 60),
    (school, 'CERTIFIER', 'ผู้รับรอง', 70),
    (school, 'ACKNOWLEDGER', 'ผู้รับทราบ', 80);
$$;

revoke all on function public.seed_school_document_signature_roles(uuid) from public, anon, authenticated;

create function public.seed_new_school_document_signature_roles()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.seed_school_document_signature_roles(new.id);
  return new;
end;
$$;

revoke all on function public.seed_new_school_document_signature_roles() from public, anon, authenticated;

create trigger seed_new_school_document_signature_roles
  after insert on public.schools
  for each row execute function public.seed_new_school_document_signature_roles();

do $$
begin
  perform public.seed_school_document_signature_roles(id) from public.schools;
end;
$$;
