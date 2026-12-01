import { z } from 'zod';
import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { UpdateDocumentTypeSchema, DOCUMENT_TYPE_ADMIN_FIELDS } from 'src/lib/document-types';

import { validateApprovalRoute } from '../approval-route';
import { documentTypeSchoolScope } from '../school-scope';

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const schoolId = documentTypeSchoolScope(request);
  if (!schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const result = UpdateDocumentTypeSchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !result.success) {
    return NextResponse.json({ message: 'ข้อมูลประเภทเอกสารไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, nameEn, description, sourceRule, approvalRoute, sortOrder, isActive } =
    result.data;
  const invalidRoute = await validateApprovalRoute(schoolId, approvalRoute);
  if (invalidRoute) return invalidRoute;

  const { data, error } = await supabaseAdmin
    .from('school_document_types')
    .update({
      name: nameTh,
      name_en: nameEn || null,
      ...(description !== undefined && { description: description || null }),
      ...(sourceRule !== undefined && { source_rule: sourceRule }),
      ...(approvalRoute !== undefined && { approval_route: approvalRoute }),
      sort_order: sortOrder,
      is_active: isActive,
    })
    .eq('school_id', schoolId)
    .eq('id', id)
    .select(DOCUMENT_TYPE_ADMIN_FIELDS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีประเภทเอกสารชื่อนี้แล้ว' : 'ไม่สามารถแก้ไขประเภทเอกสารได้' },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบประเภทเอกสาร' }, { status: 404 });
  }

  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const schoolId = documentTypeSchoolScope(request, true);
  if (!schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ message: 'รหัสประเภทเอกสารไม่ถูกต้อง' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_types')
    .delete()
    .eq('school_id', schoolId)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      {
        message:
          error.code === '23503' ? 'ประเภทเอกสารนี้ยังถูกใช้งานอยู่' : 'ไม่สามารถลบประเภทเอกสารได้',
      },
      { status: error.code === '23503' ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบประเภทเอกสารที่ลบได้' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
