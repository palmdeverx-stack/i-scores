import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';

// ----------------------------------------------------------------------

type RouteParams = { params: Promise<{ id: string }> };

const ITEM_SELECT =
  'id, category, code, name, name_en, sort_order, is_active, is_system, can_issue_document_number, created_at, updated_at';

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (body && Object.keys(body).length === 1 && typeof body.canIssueDocumentNumber === 'boolean') {
    const { data, error } = await supabaseAdmin
      .from('staff_master_items')
      .update({ can_issue_document_number: body.canIssueDocumentNumber })
      .eq('id', id)
      .eq('school_id', caller.schoolId)
      .eq('category', 'position')
      .select(ITEM_SELECT)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ message: 'บันทึกสิทธิ์ออกเลขไม่สำเร็จ' }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ message: 'ไม่พบตำแหน่ง' }, { status: 404 });
    }

    return NextResponse.json({ item: data });
  }

  const name = typeof body?.nameTh === 'string' ? body.nameTh.trim() : '';
  const nameEn = typeof body?.nameEn === 'string' ? body.nameEn.trim() : '';
  const isActive = body?.isActive;
  const sortOrder = body?.sortOrder;
  const canIssueDocumentNumber = body?.canIssueDocumentNumber;

  if (!name || typeof isActive !== 'boolean' || !Number.isInteger(sortOrder)) {
    return NextResponse.json({ message: 'ข้อมูลรายการไม่ถูกต้อง' }, { status: 400 });
  }

  const { data: currentItem } = await supabaseAdmin
    .from('staff_master_items')
    .select('id, category, name')
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .maybeSingle();
  if (!currentItem) {
    return NextResponse.json({ message: 'ไม่พบรายการ' }, { status: 404 });
  }

  if (
    canIssueDocumentNumber !== undefined &&
    (currentItem.category !== 'position' || typeof canIssueDocumentNumber !== 'boolean')
  ) {
    return NextResponse.json(
      { message: 'สิทธิ์ออกเลขใช้ได้กับรายการตำแหน่งเท่านั้น' },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from('staff_master_items')
    .update({
      name,
      name_en: nameEn || null,
      is_active: isActive,
      sort_order: sortOrder,
      ...(canIssueDocumentNumber !== undefined && {
        can_issue_document_number: canIssueDocumentNumber,
      }),
    })
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .select(ITEM_SELECT)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return NextResponse.json(
      { message: duplicate ? 'มีชื่อรายการนี้อยู่แล้ว' : error.message },
      { status: duplicate ? 409 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ message: 'ไม่พบรายการ' }, { status: 404 });
  }

  if (
    currentItem.name !== name &&
    currentItem.category !== 'staff_type' &&
    currentItem.category !== 'employment_status'
  ) {
    const column =
      currentItem.category === 'prefix'
        ? 'name_prefix'
        : currentItem.category === 'position'
          ? 'position_title'
          : 'academic_rank';
    const { error: cascadeError } = await supabaseAdmin
      .from('app_users')
      .update({ [column]: name })
      .eq('school_id', caller.schoolId)
      .eq('role', 'teacher')
      .eq(column, currentItem.name);
    if (cascadeError) {
      return NextResponse.json({ message: cascadeError.message }, { status: 500 });
    }
  }

  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const { id } = await params;
  const { data: item } = await supabaseAdmin
    .from('staff_master_items')
    .select('id, category, code, name, is_system')
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .maybeSingle();

  if (!item) {
    return NextResponse.json({ message: 'ไม่พบรายการ' }, { status: 404 });
  }
  if (item.is_system) {
    return NextResponse.json(
      { message: 'รายการมาตรฐานของระบบลบไม่ได้ กรุณาปิดใช้งานแทน' },
      { status: 409 }
    );
  }

  const usedColumn =
    item.category === 'staff_type'
      ? 'staff_type'
      : item.category === 'employment_status'
        ? 'employment_status'
        : item.category === 'position'
          ? 'position_title'
          : item.category === 'prefix'
            ? 'name_prefix'
            : 'academic_rank';
  const usedValue =
    item.category === 'staff_type' || item.category === 'employment_status' ? item.code : item.name;
  const { count } = await supabaseAdmin
    .from('app_users')
    .select('id', { count: 'exact', head: true })
    .eq('school_id', caller.schoolId)
    .eq('role', 'teacher')
    .eq(usedColumn, usedValue);

  if (count) {
    return NextResponse.json(
      { message: `รายการนี้มีบุคลากรใช้งานอยู่ ${count} คน กรุณาปิดใช้งานแทน` },
      { status: 409 }
    );
  }

  if (item.category === 'staff_type' && item.code) {
    await supabaseAdmin
      .from('staff_type_permissions')
      .delete()
      .eq('school_id', caller.schoolId)
      .eq('staff_type', item.code);
  }

  const { error } = await supabaseAdmin
    .from('staff_master_items')
    .delete()
    .eq('id', id)
    .eq('school_id', caller.schoolId);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
