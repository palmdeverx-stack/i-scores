create table public.school_document_directive_types (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text not null check (code ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text check (char_length(description) <= 1000),
  sort_order integer not null check (sort_order >= 0),
  is_active boolean not null default true,
  unique (school_id, code)
);

create unique index school_document_directive_types_school_name_idx
  on public.school_document_directive_types (school_id, lower(btrim(name)));

alter table public.school_document_directive_types enable row level security;
revoke all on public.school_document_directive_types from public, anon, authenticated;
grant select, insert, update, delete on public.school_document_directive_types to service_role;

create function public.seed_school_document_directive_types(target_school_id uuid)
returns void language sql set search_path = '' as $$
  insert into public.school_document_directive_types (school_id, code, name, sort_order)
  select target_school_id, defaults.code, defaults.name, defaults.sort_order
  from (values
    ('ACKNOWLEDGE', 'รับทราบ', 10),
    ('COMMENT', 'ให้ความเห็น', 20),
    ('CONSIDER', 'พิจารณา', 30),
    ('ENDORSE', 'เห็นชอบ', 40),
    ('NOT_ENDORSE', 'ไม่เห็นชอบ', 50),
    ('APPROVE', 'อนุมัติ', 60),
    ('REJECT', 'ไม่อนุมัติ', 70),
    ('INSTRUCT', 'สั่งการ', 80),
    ('ASSIGN', 'มอบหมาย', 90),
    ('FORWARD', 'ส่งต่อ', 100),
    ('CIRCULATE', 'แจ้งเวียน', 110),
    ('RETURN', 'ส่งกลับแก้ไข', 120),
    ('REQUEST_INFORMATION', 'ขอข้อมูลเพิ่มเติม', 130),
    ('FILE', 'เก็บเรื่อง', 140),
    ('OTHER', 'อื่น ๆ', 150)
  ) as defaults(code, name, sort_order);
$$;

revoke all on function public.seed_school_document_directive_types(uuid)
  from public, anon, authenticated;

create function public.seed_new_school_document_directive_types()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.seed_school_document_directive_types(new.id);
  return new;
end;
$$;

revoke all on function public.seed_new_school_document_directive_types()
  from public, anon, authenticated;

create trigger seed_new_school_document_directive_types
  after insert on public.schools
  for each row execute function public.seed_new_school_document_directive_types();

select public.seed_school_document_directive_types(id) from public.schools;
