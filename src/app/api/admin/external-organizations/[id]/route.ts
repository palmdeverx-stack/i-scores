import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  EXTERNAL_ORGANIZATION_FIELDS,
  UpdateExternalOrganizationSchema,
} from 'src/lib/external-organizations';

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const result = UpdateExternalOrganizationSchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !result.success) {
    return NextResponse.json({ message: 'ข้อมูลหน่วยงานภายนอกไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, nameEn, description, details, sortOrder, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_external_organizations')
    .update({
      name: nameTh,
      name_en: nameEn || null,
      ...(description !== undefined && { description: description || null }),
      ...(details !== undefined && { details }),
      sort_order: sortOrder,
      is_active: isActive,
    })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select(EXTERNAL_ORGANIZATION_FIELDS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีหน่วยงานภายนอกชื่อนี้แล้ว' : 'ไม่สามารถแก้ไขหน่วยงานภายนอกได้' },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบหน่วยงานภายนอก' }, { status: 404 });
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
    return NextResponse.json({ message: 'รหัสหน่วยงานภายนอกไม่ถูกต้อง' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_external_organizations')
    .delete()
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .eq('is_system', false)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถลบหน่วยงานภายนอกได้' }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบหน่วยงานภายนอกที่ลบได้' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
