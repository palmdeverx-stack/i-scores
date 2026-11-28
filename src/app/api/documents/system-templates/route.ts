import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import {
  readDocumentTemplates,
  writeDocumentTemplate,
  deleteDocumentTemplate,
} from 'src/lib/document-template-store';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher', 'master_admin']);
  if (caller?.role === 'master_admin' && !caller.schoolId) {
    return readDocumentTemplates(request, { schoolId: null }, false);
  }
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดูแม่แบบติดระบบ' }, { status: 403 });
  }
  return readDocumentTemplates(request, { schoolId: null }, true);
}

function canWrite(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  return Boolean(caller && !caller.schoolId);
}

export async function PUT(request: Request) {
  if (!canWrite(request)) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการแม่แบบติดระบบ' }, { status: 403 });
  }
  return writeDocumentTemplate(request, { schoolId: null });
}

export async function DELETE(request: Request) {
  if (!canWrite(request)) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ลบแม่แบบกลาง' }, { status: 403 });
  }
  return deleteDocumentTemplate(request, { schoolId: null });
}
