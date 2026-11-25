import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_SIGNATURE_ROLE_FIELDS,
  DocumentSignatureRoleInputSchema,
} from 'src/lib/document-signature-roles';

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const result = DocumentSignatureRoleInputSchema.omit({ code: true }).safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(id).success || !result.success) {
    return NextResponse.json({ message: 'ข้อมูลหน้าที่ในการลงนามไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, description, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_signature_roles')
    .update({
      name: nameTh,
      ...(description !== undefined && { description: description || null }),
      is_active: isActive,
    })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select(DOCUMENT_SIGNATURE_ROLE_FIELDS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      {
        message: duplicate ? 'มีชื่อหรือรหัสหน้าที่นี้แล้ว' : 'ไม่สามารถแก้ไขหน้าที่ในการลงนามได้',
      },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบหน้าที่ในการลงนาม' }, { status: 404 });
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
    return NextResponse.json({ message: 'รหัสหน้าที่ในการลงนามไม่ถูกต้อง' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_signature_roles')
    .delete()
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถลบหน้าที่ในการลงนามได้' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบหน้าที่ในการลงนาม' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
