import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canIssueDocumentNumber } from 'src/lib/document-number-permission';
import { canViewViaPermission } from 'src/lib/department-permission-access';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (
    !caller?.schoolId ||
    !(await canViewViaPermission(caller, 'documents.access')) ||
    !(await canIssueDocumentNumber({ ...caller, schoolId: caller.schoolId }))
  ) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดูชุดเลขหนังสือ' }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const departmentId = params.get('department');
  if (departmentId !== null && !z.uuid().safeParse(departmentId).success) {
    return NextResponse.json({ message: 'ฝ่ายที่เลือกไม่ถูกต้อง' }, { status: 400 });
  }

  const preview = params.get('series') === 'order'
    ? 'preview_school_order_number'
    : 'preview_school_document_number';
  const { data, error } = await supabaseAdmin.rpc(preview, {
    target_school: caller.schoolId,
    target_department: departmentId,
  });
  if (error)
    return NextResponse.json({ message: 'โหลดเลขที่คาดว่าจะออกไม่สำเร็จ' }, { status: 500 });
  if (!data) return NextResponse.json({ message: 'ไม่พบชุดเลขที่เลือก' }, { status: 404 });
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}
