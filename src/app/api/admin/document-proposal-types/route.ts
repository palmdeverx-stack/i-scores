import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_PROPOSAL_TYPE_FIELDS,
  DocumentProposalTypeInputSchema,
} from 'src/lib/document-proposal-types';

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_proposal_types')
    .select(DOCUMENT_PROPOSAL_TYPE_FIELDS)
    .eq('school_id', caller.schoolId)
    .order('sort_order')
    .order('name');

  if (error) {
    return NextResponse.json(
      { message: 'ไม่สามารถโหลดประเภทการเสนอหนังสือได้' },
      { status: 500 }
    );
  }

  return NextResponse.json({ items: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const result = DocumentProposalTypeInputSchema.partial({ isActive: true }).safeParse(
    await request.json().catch(() => null)
  );
  if (!result.success) {
    return NextResponse.json(
      { message: 'ข้อมูลประเภทการเสนอหนังสือไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const { code, nameTh, description, sortOrder, isActive, action } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_proposal_types')
    .insert({
      school_id: caller.schoolId,
      code,
      sort_order: sortOrder,
      action,
      name: nameTh,
      description: description || null,
      is_active: isActive ?? true,
    })
    .select(DOCUMENT_PROPOSAL_TYPE_FIELDS)
    .single();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      {
        message: duplicate
          ? 'มีชื่อหรือรหัสประเภทนี้แล้ว'
          : 'ไม่สามารถเพิ่มประเภทการเสนอหนังสือได้',
      },
      { status: duplicate ? 409 : 500 }
    );
  }

  return NextResponse.json({ item: data }, { status: 201 });
}
