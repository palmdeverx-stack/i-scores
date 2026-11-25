alter table public.school_document_signature_roles
  add column description text check (char_length(description) <= 1000);

create function public.default_school_document_signature_roles()
returns table (code text, name text, sort_order integer, description text)
language sql immutable set search_path = '' as $$
  values
    ('AUTHOR', 'ผู้จัดทำ', 10, 'ร่างเอกสาร รวบรวมข้อมูลและเอกสารแนบ และปรับแก้ร่างตามข้อเสนอแนะ'),
    ('PROPOSER', 'ผู้เสนอเรื่อง', 20, 'เสนอเรื่องต่อผู้มีอำนาจพิจารณา พร้อมระบุเหตุผลและสิ่งที่ต้องการให้ดำเนินการ'),
    ('REVIEWER', 'ผู้ตรวจสอบ', 30, 'ตรวจความถูกต้องและความครบถ้วนของเนื้อหา ข้อมูลอ้างอิง และเอกสารแนบก่อนส่งต่อ'),
    ('ENDORSER', 'ผู้ให้ความเห็น', 40, 'ให้ความเห็นหรือข้อเสนอแนะประกอบการพิจารณาของผู้อนุมัติ'),
    ('APPROVER', 'ผู้อนุมัติ', 50, 'พิจารณาและตัดสินใจอนุมัติ ไม่อนุมัติ หรือส่งกลับให้แก้ไขตามอำนาจหน้าที่'),
    ('SIGNATORY', 'ผู้ลงนาม', 60, 'ลงลายมือชื่อในเอกสารฉบับที่พร้อมออกหรือใช้เป็นทางการ'),
    ('CERTIFIER', 'ผู้รับรอง', 70, 'ยืนยันความถูกต้องของข้อมูล สำเนา หรือข้อเท็จจริงที่ระบุในเอกสาร'),
    ('ACKNOWLEDGER', 'ผู้รับทราบ', 80, 'ยืนยันว่าได้รับและอ่านเอกสารแล้ว การรับทราบมีผลเป็นหลักฐานการรับรู้เรื่อง');
$$;

revoke all on function public.default_school_document_signature_roles() from public, anon, authenticated;

update public.school_document_signature_roles as role
set description = defaults.description
from public.default_school_document_signature_roles() as defaults
where role.code = defaults.code and role.description is null;

create or replace function public.seed_school_document_signature_roles(school uuid)
returns void language sql set search_path = '' as $$
  insert into public.school_document_signature_roles (school_id, code, name, sort_order, description)
  select school, code, name, sort_order, description
  from public.default_school_document_signature_roles();
$$;
