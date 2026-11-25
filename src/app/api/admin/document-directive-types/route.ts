import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_DIRECTIVE_TYPE_FIELDS,
  DocumentDirectiveTypeInputSchema,
} from 'src/lib/document-directive-types';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_directive_types')
    .select(DOCUMENT_DIRECTIVE_TYPE_FIELDS)
    .eq('school_id', caller.schoolId)
    .order('sort_order')
    .order('name');

  if (error) {
    return NextResponse.json(
      { message: 'ไม่สามารถโหลดประเภทการเกษียน / สั่งการได้' },
      { status: 500 }
    );
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const result = DocumentDirectiveTypeInputSchema.partial({ isActive: true }).safeParse(
    await request.json().catch(() => null)
  );
  if (!result.success) {
    return NextResponse.json(
      { message: 'ข้อมูลประเภทการเกษียน / สั่งการไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const { code, nameTh, description, sortOrder, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_directive_types')
    .insert({
      school_id: caller.schoolId,
      code,
      sort_order: sortOrder,
      name: nameTh,
      description: description || null,
      is_active: isActive ?? true,
    })
    .select(DOCUMENT_DIRECTIVE_TYPE_FIELDS)
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      {
        message: duplicate
          ? 'มีชื่อหรือรหัสประเภทนี้แล้ว'
          : 'ไม่สามารถเพิ่มประเภทการเกษียน / สั่งการได้',
      },
      { status: duplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
