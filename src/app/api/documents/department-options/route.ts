import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงเอกสาร' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('departments')
    .select('id, name, parent_id')
    .eq('school_id', caller.schoolId)
    .order('name');

  if (error) {
    return NextResponse.json({ message: 'โหลดรายชื่อหน่วยงานไม่สำเร็จ' }, { status: 500 });
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
