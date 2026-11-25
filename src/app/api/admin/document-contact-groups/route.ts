import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_CONTACT_GROUP_FIELDS,
  DocumentContactGroupInputSchema,
} from 'src/lib/document-contact-groups';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_contact_groups')
    .select(DOCUMENT_CONTACT_GROUP_FIELDS)
    .eq('school_id', caller.schoolId)
    .order('name');

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถโหลดกลุ่มรายชื่อได้' }, { status: 500 });
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const result = DocumentContactGroupInputSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลกลุ่มรายชื่อไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, people, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_contact_groups')
    .insert({ school_id: caller.schoolId, name: nameTh, people, is_active: isActive })
    .select(DOCUMENT_CONTACT_GROUP_FIELDS)
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีกลุ่มชื่อนี้แล้ว' : 'ไม่สามารถเพิ่มกลุ่มรายชื่อได้' },
      { status: duplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
