import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { DOCUMENT_TYPE_FIELDS, CreateDocumentTypeSchema } from 'src/lib/document-types';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_types')
    .select(DOCUMENT_TYPE_FIELDS)
    .eq('school_id', caller.schoolId)
    .order('sort_order')
    .order('name');

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถโหลดประเภทเอกสารได้' }, { status: 500 });
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const result = CreateDocumentTypeSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลประเภทเอกสารไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, nameEn, description, sourceRule, sortOrder } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_types')
    .insert({
      school_id: caller.schoolId,
      name: nameTh,
      name_en: nameEn || null,
      description: description || null,
      source_rule: sourceRule ?? 'none',
      sort_order: sortOrder,
    })
    .select(DOCUMENT_TYPE_FIELDS)
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีประเภทเอกสารชื่อนี้แล้ว' : 'ไม่สามารถเพิ่มประเภทเอกสารได้' },
      { status: duplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
