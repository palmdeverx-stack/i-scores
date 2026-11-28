import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import {
  readDocumentTemplates,
  writeDocumentTemplate,
  deleteDocumentTemplate,
} from 'src/lib/document-template-store';

async function getSchoolId(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (caller?.schoolId && (await canViewViaPermission(caller, 'documents.access'))) {
    return caller.schoolId;
  }
  return null;
}

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงแม่แบบ' }, { status: 403 });
  }
  return readDocumentTemplates(request, { schoolId: caller.schoolId }, caller.role === 'teacher');
}

export async function PUT(request: Request) {
  const schoolId = await getSchoolId(request);
  if (!schoolId) return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการแม่แบบ' }, { status: 403 });
  return writeDocumentTemplate(request, { schoolId });
}

export async function DELETE(request: Request) {
  const schoolId = await getSchoolId(request);
  if (!schoolId) return NextResponse.json({ message: 'ไม่มีสิทธิ์ลบแม่แบบ' }, { status: 403 });
  return deleteDocumentTemplate(request, { schoolId });
}
