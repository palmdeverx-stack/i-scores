import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import { canIssueDocumentNumber } from 'src/lib/document-number-permission';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงเอกสาร' }, { status: 403 });
  }

  const allowed = await canIssueDocumentNumber({ ...caller, schoolId: caller.schoolId });
  return NextResponse.json({ allowed }, { headers: { 'Cache-Control': 'private, no-store' } });
}
