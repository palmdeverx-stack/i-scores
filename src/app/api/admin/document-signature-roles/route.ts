import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_SIGNATURE_ROLE_FIELDS,
  DocumentSignatureRoleInputSchema,
} from 'src/lib/document-signature-roles';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_signature_roles')
    .select(DOCUMENT_SIGNATURE_ROLE_FIELDS)
    .eq('school_id', caller.schoolId)
    .order('sort_order')
    .order('code');

  if (error) {
    return NextResponse.json({ message: 'ไม่สามารถโหลดหน้าที่ในการลงนามได้' }, { status: 500 });
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const result = DocumentSignatureRoleInputSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลหน้าที่ในการลงนามไม่ถูกต้อง' }, { status: 400 });
  }

  const { code, nameTh, description, isActive } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_signature_roles')
    .insert({
      school_id: caller.schoolId,
      code,
      name: nameTh,
      description: description || null,
      is_active: isActive,
    })
    .select(DOCUMENT_SIGNATURE_ROLE_FIELDS)
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      {
        message: duplicate ? 'มีชื่อหรือรหัสหน้าที่นี้แล้ว' : 'ไม่สามารถเพิ่มหน้าที่ในการลงนามได้',
      },
      { status: duplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
