begin;

create or replace function public.seed_school_document_directive_types(target_school_id uuid)
returns void language sql set search_path = '' as $$
  insert into public.school_document_directive_types (school_id, code, name, sort_order)
  select target_school_id, defaults.code, defaults.name, defaults.sort_order
  from (values
    ('ACKNOWLEDGE', 'รับทราบ', 10),
    ('COMMENT', 'ให้ความเห็น', 20),
    ('VERIFY', 'ตรวจสอบ', 30),
    ('REVIEW', 'พิจารณา', 40),
    ('ENDORSEMENT', 'พิจารณาให้ความเห็นชอบ', 50),
    ('APPROVAL', 'พิจารณาอนุมัติ', 60),
    ('PERMISSION', 'พิจารณาอนุญาต', 70),
    ('INSTRUCTION', 'พิจารณาสั่งการ', 80),
    ('CERTIFY', 'รับรอง', 90),
    ('OPERATION', 'ดำเนินการ', 100),
    ('REPORT', 'รายงานผล', 110),
    ('OTHER', 'อื่น ๆ', 120)
  ) as defaults(code, name, sort_order)
  on conflict (school_id, code) do update
    set name = excluded.name, sort_order = excluded.sort_order, is_active = true;
$$;

-- Keep the existing ID for the renamed review type.
update public.school_document_directive_types as existing
set code = 'REVIEW'
where existing.code = 'CONSIDER'
  and lower(btrim(existing.name)) = 'พิจารณา'
  and not exists (
    select 1 from public.school_document_directive_types as canonical
    where canonical.school_id = existing.school_id and canonical.code = 'REVIEW'
  );

update public.school_document_directive_types
set is_active = false
where code in (
  'CONSIDER', 'ENDORSE', 'NOT_ENDORSE', 'APPROVE', 'REJECT', 'INSTRUCT',
  'ASSIGN', 'FORWARD', 'CIRCULATE', 'RETURN', 'REQUEST_INFORMATION', 'FILE'
);

select public.seed_school_document_directive_types(id) from public.schools;

commit;
