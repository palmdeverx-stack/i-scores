import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงเอกสาร' }, { status: 403 });
  }

  const forWork = new URL(request.url).searchParams.get('for') === 'work';
  const roles = forWork ? ['teacher', 'school_admin'] : ['teacher'];

  const { data, error } = await supabaseAdmin
    .from('app_users')
    .select('id, name_prefix, first_name, last_name, position_title, avatar_url')
    .eq('school_id', caller.schoolId)
    .in('role', roles)
    .eq('is_active', true)
    .order('first_name')
    .order('last_name')
    .order('id');

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถโหลดรายชื่อบุคลากรได้' }, { status: 500 });
  }

  const items = data.flatMap((person) => {
    const fullName = [person.first_name, person.last_name]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' ');
    if (!fullName) return [];
    const name = [person.name_prefix?.trim(), fullName].filter(Boolean).join(' ');
    return [
      {
        id: person.id,
        name,
        fullName,
        position: person.position_title?.trim() ?? '',
        avatarUrl: person.avatar_url,
      },
    ];
  });

  return NextResponse.json({ items }, { headers: { 'Cache-Control': 'private, no-store' } });
}
