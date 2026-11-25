import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_DIRECTIVE_TYPE_FIELDS,
  DocumentDirectiveTypeInputSchema,
} from 'src/lib/document-directive-types';

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const result = DocumentDirectiveTypeInputSchema.omit({ code: true }).safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(id).success || !result.success) {
    return NextResponse.json(
      { message: 'ข้อมูลประเภทการเกษียน / สั่งการไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const { nameTh, description, sortOrder, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_directive_types')
    .update({
      name: nameTh,
      sort_order: sortOrder,
      ...(description !== undefined && { description: description || null }),
      is_active: isActive,
    })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select(DOCUMENT_DIRECTIVE_TYPE_FIELDS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      {
        message: duplicate ? 'มีชื่อประเภทนี้แล้ว' : 'ไม่สามารถแก้ไขประเภทการเกษียน / สั่งการได้',
      },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบประเภทการเกษียน / สั่งการ' }, { status: 404 });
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
    return NextResponse.json(
      { message: 'รหัสประเภทการเกษียน / สั่งการไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_directive_types')
    .delete()
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { message: 'ไม่สามารถลบประเภทการเกษียน / สั่งการได้' },
      { status: 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบประเภทการเกษียน / สั่งการ' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
