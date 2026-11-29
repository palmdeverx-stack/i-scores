import type { DocumentApprovalRoute } from 'src/lib/document-types';

import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';

export async function validateApprovalRoute(schoolId: string, route?: DocumentApprovalRoute | null) {
  if (!route) return null;

  const [department, person] = await Promise.all([
    route.destination === 'department'
      ? supabaseAdmin
          .from('departments')
          .select('id')
          .eq('school_id', schoolId)
          .eq('id', route.departmentId)
          .maybeSingle()
      : null,
    route.destination === 'person'
      ? supabaseAdmin
          .from('app_users')
          .select('id')
          .eq('school_id', schoolId)
          .eq('id', route.personId)
          .eq('is_active', true)
          .in('role', ['school_admin', 'teacher'])
          .maybeSingle()
      : null,
  ]);

  if (department?.error || person?.error) {
    return NextResponse.json({ message: 'ตรวจสอบเส้นทางเอกสารไม่สำเร็จ' }, { status: 500 });
  }
  if ((department && !department.data) || (person && !person.data)) {
    return NextResponse.json({ message: 'ไม่พบฝ่ายหรือผู้รับผิดชอบในโรงเรียน' }, { status: 400 });
  }
  return null;
}
