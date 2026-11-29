import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  DOCUMENT_PROPOSAL_TYPE_FIELDS,
  DocumentProposalTypeInputSchema,
} from 'src/lib/document-proposal-types';

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const result = DocumentProposalTypeInputSchema.omit({ code: true }).safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(id).success || !result.success) {
    return NextResponse.json(
      { message: 'ข้อมูลประเภทการเสนอหนังสือไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const { nameTh, description, sortOrder, isActive, action } = result.data;
  const { data, error } = await supabaseAdmin
    .from('school_document_proposal_types')
    .update({
      name: nameTh,
      sort_order: sortOrder,
      action,
      ...(description !== undefined && { description: description || null }),
      is_active: isActive,
    })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select(DOCUMENT_PROPOSAL_TYPE_FIELDS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      {
        message: duplicate ? 'มีชื่อประเภทนี้แล้ว' : 'ไม่สามารถแก้ไขประเภทการเสนอหนังสือได้',
      },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบประเภทการเสนอหนังสือ' }, { status: 404 });
  }

  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { message: 'รหัสประเภทการเสนอหนังสือไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from('school_document_proposal_types')
    .delete()
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { message: 'ไม่สามารถลบประเภทการเสนอหนังสือได้' },
      { status: 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบประเภทการเสนอหนังสือ' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
