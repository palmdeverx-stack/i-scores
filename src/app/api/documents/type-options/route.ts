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
    .from('school_document_types')
    .select('id, name, description, source_rule')
    .eq('school_id', caller.schoolId)
    .eq('is_active', true)
    .order('sort_order')
    .order('name');

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถโหลดประเภทเอกสารได้' }, { status: 500 });
  }

  if (new URL(request.url).searchParams.get('view') === 'workflow-guide') {
    const internal = data?.find((type) => type.name.trim() === 'หนังสือภายใน');
    if (internal) {
      const { data: route, error: routeError } = await supabaseAdmin.rpc(
        'resolve_school_document_approval_route',
        { target_school: caller.schoolId, target_type: internal.id }
      );
      if (routeError) {
        return NextResponse.json({ message: 'โหลดเส้นทางหนังสือภายในไม่สำเร็จ' }, { status: 500 });
      }

      return NextResponse.json(
        {
          items: data,
          internalRoute: route
            ? {
                numbering: route.numbering,
                numberingTiming: route.numberingTiming,
                destination: route.destination,
              }
            : null,
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}
