import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_CONTACT_GROUP_FIELDS,
  DocumentContactGroupInputSchema,
} from 'src/lib/document-contact-groups';

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const result = DocumentContactGroupInputSchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !result.success) {
    return NextResponse.json({ message: 'ข้อมูลกลุ่มรายชื่อไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, people, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_contact_groups')
    .update({ name: nameTh, people, is_active: isActive })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select(DOCUMENT_CONTACT_GROUP_FIELDS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีกลุ่มชื่อนี้แล้ว' : 'ไม่สามารถแก้ไขกลุ่มรายชื่อได้' },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบกลุ่มรายชื่อ' }, { status: 404 });
  }

  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ message: 'รหัสกลุ่มรายชื่อไม่ถูกต้อง' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_contact_groups')
    .delete()
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถลบกลุ่มรายชื่อได้' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบกลุ่มรายชื่อ' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
