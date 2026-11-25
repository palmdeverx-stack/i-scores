import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import {
  canIssueDocumentNumber,
  DOCUMENT_NUMBER_PERMISSION_DENIED,
} from 'src/lib/document-number-permission';

import { getSchoolDocumentTemplate } from 'src/sections/documents/document-catalog';
import {
  DocumentContentSchema,
  getDocumentSigningError,
} from 'src/sections/documents/document-content';
import {
  incomingDocumentPath,
  documentAttachmentPath,
  DocumentAttachmentSchema,
  INCOMING_DOCUMENT_BUCKET,
} from 'src/sections/documents/incoming-registration-schema';

import { resolveDocumentType } from '../resolve-document-type';
import { validateDirectivePlan } from '../validate-directive-plan';

// ----------------------------------------------------------------------

type RouteParams = { params: Promise<{ id: string }> };

const DOCUMENT_FIELDS =
  'id, school_id, created_by, template_slug, title, purpose, content, incoming_registration, document_number, document_sequence, planned_date, reserved_at, status, submitted_at, completed_at, created_at, updated_at';

export async function GET(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access')))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดูเอกสาร' }, { status: 403 });
  const { id } = await params;
  const { data, error } = await supabaseAdmin
    .from('school_user_documents')
    .select(DOCUMENT_FIELDS)
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .maybeSingle();
  if (error) return NextResponse.json({ message: 'โหลดเอกสารไม่สำเร็จ' }, { status: 500 });
  if (!data) return NextResponse.json({ message: 'ไม่พบเอกสาร' }, { status: 404 });
  const attachmentId = new URL(request.url).searchParams.get('attachment');
  if (attachmentId !== null) {
    const files = DocumentContentSchema.shape.attachmentFiles.safeParse(
      data.content?.attachmentFiles
    );
    const file = files.data?.find((item) => item.id === attachmentId);
    if (!file) return NextResponse.json({ message: 'ไม่พบไฟล์แนบ' }, { status: 404 });

    const { data: signed, error: storageError } = await supabaseAdmin.storage
      .from(INCOMING_DOCUMENT_BUCKET)
      .createSignedUrl(documentAttachmentPath(caller.schoolId, caller.sub, id, file.id), 60, {
        download: file.name,
      });
    if (storageError || !signed) {
      return NextResponse.json({ message: 'ดาวน์โหลดไฟล์แนบไม่สำเร็จ' }, { status: 500 });
    }
    return NextResponse.redirect(signed.signedUrl, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ document: data });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin', 'teacher']);

  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการเอกสาร' }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();
  const action =
    body.action === 'update' || body.action === 'submit' || body.action === 'cancel'
      ? body.action
      : null;

  if (!action) {
    return NextResponse.json({ message: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  }

  const { data: current, error: currentError } = await supabaseAdmin
    .from('school_user_documents')
    .select('id, status, content, incoming_registration')
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .maybeSingle();

  if (currentError) {
    return NextResponse.json({ message: currentError.message }, { status: 500 });
  }
  if (!current) {
    return NextResponse.json({ message: 'ไม่พบเอกสารนี้' }, { status: 404 });
  }
  if (action === 'submit' && current.status !== 'draft') {
    return NextResponse.json({ message: 'ส่งได้เฉพาะเอกสารฉบับร่าง' }, { status: 409 });
  }
  if (action === 'update' && !['draft', 'reserved'].includes(current.status)) {
    return NextResponse.json({ message: 'แก้ไขได้เฉพาะเอกสารฉบับร่าง' }, { status: 409 });
  }
  if (action === 'cancel' && !['draft', 'submitted', 'reserved'].includes(current.status)) {
    return NextResponse.json({ message: 'ไม่สามารถยกเลิกเอกสารสถานะนี้ได้' }, { status: 409 });
  }

  let changes: Record<string, unknown>;
  if (action === 'update') {
    if (
      body.issueNumber === true &&
      !(await canIssueDocumentNumber({ ...caller, schoolId: caller.schoolId }))
    ) {
      return NextResponse.json({ message: DOCUMENT_NUMBER_PERMISSION_DENIED }, { status: 403 });
    }
    if (current.incoming_registration) {
      return NextResponse.json(
        { message: 'หนังสือรับต้องจัดการจากทะเบียนหนังสือรับ' },
        { status: 409 }
      );
    }
    const templateSlug = typeof body.templateSlug === 'string' ? body.templateSlug.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
    const template = getSchoolDocumentTemplate(templateSlug);

    if (templateSlug && !template) {
      return NextResponse.json({ message: 'ไม่พบแม่แบบเอกสาร' }, { status: 400 });
    }
    if (!title) {
      return NextResponse.json({ message: 'กรุณาระบุชื่อเอกสาร' }, { status: 400 });
    }
    if (title.length > 200 || purpose.length > 1000) {
      return NextResponse.json({ message: 'ข้อมูลเอกสารยาวเกินกำหนด' }, { status: 400 });
    }

    const content =
      body.content === undefined
        ? undefined
        : body.content === null
          ? null
          : DocumentContentSchema.safeParse(body.content);
    if (content && !content.success)
      return NextResponse.json(
        { message: 'เนื้อหาเอกสารไม่ถูกต้องหรือยาวเกินกำหนด' },
        { status: 400 }
      );
    if (content === null && current.content?.attachmentFiles?.length) {
      return NextResponse.json({ message: 'เอกสารที่มีไฟล์แนบต้องมีเนื้อหา' }, { status: 400 });
    }
    if (content?.success) {
      const message = getDocumentSigningError(content.data);
      if (message) return NextResponse.json({ message }, { status: 400 });
      content.data.attachmentFiles = current.content?.attachmentFiles;
      const invalidType = await resolveDocumentType(content.data, caller.schoolId, current.content);
      if (invalidType) return invalidType;
      const invalidPlan = await validateDirectivePlan(
        caller.schoolId,
        content.data.directivePlan,
        current.content?.directivePlan
      );
      if (invalidPlan) return invalidPlan;
    }
    changes = {
      ...(current.status === 'reserved' && content?.success && { status: 'draft' }),
      ...(content !== undefined && { content: content ? content.data : null }),
      ...(body.issueNumber === true && { issue_document_number: true }),
      template_slug: template?.slug ?? '',
      title,
      purpose: purpose || null,
    };
  } else if (action === 'submit') {
    if (current.content) {
      const message = getDocumentSigningError(current.content);
      if (message) return NextResponse.json({ message }, { status: 400 });
    }
    changes = { status: 'submitted', submitted_at: new Date().toISOString() };
  } else {
    changes = { status: 'cancelled' };
  }

  const { data, error } = await supabaseAdmin
    .from('school_user_documents')
    .update(changes)
    .eq('id', current.id)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('status', current.status)
    .select(DOCUMENT_FIELDS)
    .maybeSingle();

  if (!error && !data)
    return NextResponse.json(
      { message: 'สถานะเอกสารเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่' },
      { status: 409 }
    );
  if (error || !data) {
    return NextResponse.json(
      { message: error?.message ?? 'ไม่สามารถอัปเดตสถานะเอกสารได้' },
      { status: 500 }
    );
  }

  return NextResponse.json({ document: data });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin', 'teacher']);

  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ลบเอกสาร' }, { status: 403 });
  }

  const { id } = await params;
  const { data: current, error: currentError } = await supabaseAdmin
    .from('school_user_documents')
    .select('id, status, content, incoming_registration')
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .maybeSingle();

  if (currentError) {
    return NextResponse.json({ message: currentError.message }, { status: 500 });
  }
  if (!current) {
    return NextResponse.json({ message: 'ไม่พบเอกสารนี้' }, { status: 404 });
  }
  if (current.status !== 'draft') {
    return NextResponse.json({ message: 'ลบได้เฉพาะเอกสารฉบับร่าง' }, { status: 409 });
  }

  const { data: deleted, error } = await supabaseAdmin
    .from('school_user_documents')
    .delete()
    .eq('id', current.id)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('status', 'draft')
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
  if (!deleted) {
    return NextResponse.json({ message: 'สถานะเอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่' }, { status: 409 });
  }
  if (current.incoming_registration?.documentFile) {
    await supabaseAdmin.storage
      .from(INCOMING_DOCUMENT_BUCKET)
      .remove([incomingDocumentPath(caller.schoolId, caller.sub, current.id)]);
  }

  const files = DocumentAttachmentSchema.array().safeParse(current.content?.attachmentFiles);
  if (files.data?.length) {
    await supabaseAdmin.storage
      .from(INCOMING_DOCUMENT_BUCKET)
      .remove(
        files.data.map((file) =>
          documentAttachmentPath(caller.schoolId!, caller.sub, current.id, file.id)
        )
      );
  }

  return NextResponse.json({ success: true });
}
