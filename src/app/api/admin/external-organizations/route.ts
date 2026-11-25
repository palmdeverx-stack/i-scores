import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  EXTERNAL_ORGANIZATION_FIELDS,
  CreateExternalOrganizationSchema,
} from 'src/lib/external-organizations';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_external_organizations')
    .select(EXTERNAL_ORGANIZATION_FIELDS)
    .eq('school_id', caller.schoolId)
    .order('sort_order')
    .order('name');

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถโหลดหน่วยงานภายนอกได้' }, { status: 500 });
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const result = CreateExternalOrganizationSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลหน่วยงานภายนอกไม่ถูกต้อง' }, { status: 400 });
  }

  const { nameTh, nameEn, description, details, sortOrder, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_external_organizations')
    .insert({
      school_id: caller.schoolId,
      name: nameTh,
      name_en: nameEn || null,
      description: description || null,
      details: details ?? null,
      is_active: isActive ?? true,
      sort_order: sortOrder,
    })
    .select(EXTERNAL_ORGANIZATION_FIELDS)
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีหน่วยงานภายนอกชื่อนี้แล้ว' : 'ไม่สามารถเพิ่มหน่วยงานภายนอกได้' },
      { status: duplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
