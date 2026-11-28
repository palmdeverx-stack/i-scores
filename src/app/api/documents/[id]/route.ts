import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import { documentSignatureBlocks } from 'src/lib/document-electronic-signatures';
import {
  canIssueDocumentNumber,
  DOCUMENT_NUMBER_PERMISSION_DENIED,
} from 'src/lib/document-number-permission';

import { getSchoolDocumentTemplate } from 'src/sections/documents/document-catalog';
import {
  DocumentContentSchema,
  getDocumentSigningError,
  DOCUMENT_TYPE_REQUIRED_MESSAGE,
} from 'src/sections/documents/document-content';
import {
  incomingDocumentPath,
  documentAttachmentPath,
  DocumentAttachmentSchema,
  INCOMING_DOCUMENT_BUCKET,
  DOCUMENT_ATTACHMENT_LIMIT,
  DOCUMENT_ATTACHMENT_TYPES,
  INCOMING_DOCUMENT_MAX_BYTES,
} from 'src/sections/documents/incoming-registration-schema';

import { resolveDocumentType } from '../resolve-document-type';
import { readDocumentWorkflow } from '../read-document-workflow';
import { validateDirectivePlan } from '../validate-directive-plan';
import { validateDocumentDepartments } from '../validate-document-department';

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
  const workflow = await readDocumentWorkflow(caller.schoolId, data.id);
  return NextResponse.json({ document: { ...data, workflow } });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = requireRole(request, ['school_admin', 'teacher']);

  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการเอกสาร' }, { status: 403 });
  }

  const { id } = await params;
  let body;
  let files: FormDataEntryValue[] = [];
  try {
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const form = await request.formData();
      const payload = form.get('document');
      body = typeof payload === 'string' ? JSON.parse(payload) : null;
      files = form.getAll('attachments');
    } else {
      body = await request.json();
    }
  } catch {
    return NextResponse.json({ message: 'ข้อมูลเอกสารไม่ถูกต้อง' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ message: 'ข้อมูลเอกสารไม่ถูกต้อง' }, { status: 400 });
  }
  const action =
    body.action === 'update' || body.action === 'submit' || body.action === 'cancel'
      ? body.action
      : null;

  const removed = z
    .array(z.uuid())
    .max(DOCUMENT_ATTACHMENT_LIMIT)
    .safeParse(body.removeAttachmentIds ?? []);
  if (
    !action ||
    !removed.success ||
    (action !== 'update' && (files.length || removed.data.length))
  ) {
    return NextResponse.json({ message: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  }

  const { data: current, error: currentError } = await supabaseAdmin
    .from('school_user_documents')
    .select('id, status, content, incoming_registration, updated_at, document_number')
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

  const changingAttachments = files.length > 0 || removed.data.length > 0;
  if (changingAttachments && current.status !== 'draft') {
    return NextResponse.json(
      { message: 'จัดการไฟล์แนบได้เฉพาะฉบับร่าง' },
      { status: 403 }
    );
  }
  const storage = supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET);
  const attachmentPath = (fileId: string) =>
    documentAttachmentPath(caller.schoolId!, caller.sub, id, fileId);
  const uploadedPaths: string[] = [];
  const removedPaths: string[] = [];
  let changes: Record<string, unknown>;
  const issueDepartmentId = body.issueDepartmentId || null;
  if (
    issueDepartmentId &&
    (action !== 'update' ||
      body.issueNumber !== true ||
      !z.uuid().safeParse(issueDepartmentId).success)
  ) {
    return NextResponse.json({ message: 'ฝ่ายที่ใช้ออกเลขไม่ถูกต้อง' }, { status: 400 });
  }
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
    const documentTypeId = content === undefined
      ? current.content?.documentTypeId
      : content?.data?.documentTypeId;
    if (!documentTypeId) {
      return NextResponse.json({ message: DOCUMENT_TYPE_REQUIRED_MESSAGE }, { status: 400 });
    }
    const unit = content?.success ? content.data.departmentId : undefined;
    const changedUnit = unit !== current.content?.departmentId ? unit : undefined;
    if (!(await validateDocumentDepartments(caller.schoolId, issueDepartmentId, changedUnit))) {
      return NextResponse.json({ message: 'ไม่พบหน่วยงานที่เลือกในโรงเรียนนี้' }, { status: 400 });
    }
    if (content === null && current.content?.attachmentFiles?.length) {
      return NextResponse.json({ message: 'เอกสารที่มีไฟล์แนบต้องมีเนื้อหา' }, { status: 400 });
    }
    if (changingAttachments && !content?.success) {
      return NextResponse.json({ message: 'กรุณาระบุเนื้อหาเอกสารสำหรับไฟล์แนบ' }, { status: 400 });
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
      if (changingAttachments) {
        const previous = DocumentContentSchema.shape.attachmentFiles.safeParse(
          current.content?.attachmentFiles
        );
        if (!previous.success) {
          return NextResponse.json({ message: 'ข้อมูลไฟล์แนบเดิมไม่ถูกต้อง' }, { status: 400 });
        }
        const existing = previous.data ?? [];
        const removedIds = new Set(removed.data);
        const retained = existing.filter((file) => !removedIds.has(file.id));
        const attachments = files.filter((file): file is File => file instanceof File);
        const incomingSize = attachments.reduce((sum, file) => sum + file.size, 0);
        if (
          attachments.length !== files.length ||
          retained.length + attachments.length > DOCUMENT_ATTACHMENT_LIMIT ||
          incomingSize > INCOMING_DOCUMENT_MAX_BYTES ||
          attachments.some(
            (file) =>
              !file.size ||
              !file.name.length ||
              file.name.length > 255 ||
              !Object.hasOwn(DOCUMENT_ATTACHMENT_TYPES, file.type)
          )
        ) {
          return NextResponse.json(
            { message: 'ไฟล์แนบไม่ถูกต้องหรือมีจำนวนหรือขนาดเกินกำหนด' },
            { status: 400 }
          );
        }
        if (attachments.length && retained.length) {
          const retainedInfo = await Promise.all(
            retained.map((file) => storage.info(attachmentPath(file.id)))
          );
          if (retainedInfo.some(({ data, error }) => error || typeof data?.size !== 'number')) {
            return NextResponse.json(
              { message: 'ตรวจสอบขนาดไฟล์แนบเดิมไม่สำเร็จ' },
              { status: 500 }
            );
          }
          const total = retainedInfo.reduce(
            (sum, { data }) => sum + (data?.size ?? 0),
            incomingSize
          );
          if (total > INCOMING_DOCUMENT_MAX_BYTES) {
            return NextResponse.json({ message: 'ไฟล์แนบรวมกันต้องไม่เกิน 4 MB' }, { status: 400 });
          }
        }

        for (const file of attachments) {
          const fileId = crypto.randomUUID();
          const path = attachmentPath(fileId);
          const { error } = await storage.upload(path, file, {
            contentType: file.type,
            upsert: false,
          });
          if (error) {
            if (uploadedPaths.length) await storage.remove(uploadedPaths);
            return NextResponse.json({ message: 'อัปโหลดไฟล์แนบไม่สำเร็จ' }, { status: 500 });
          }
          uploadedPaths.push(path);
          retained.push({ id: fileId, name: file.name });
        }
        content.data.attachmentFiles = retained;
        removedPaths.push(
          ...existing
            .filter((file) => removedIds.has(file.id))
            .map((file) => attachmentPath(file.id))
        );
      }
    }
    changes = {
      ...(current.status === 'reserved' && content?.success && { status: 'draft' }),
      ...(content !== undefined && { content: content ? content.data : null }),
      ...(body.issueNumber === true &&
        !current.document_number && {
          issue_document_number: true,
          document_number_department_id: issueDepartmentId,
        }),
      template_slug: template?.slug ?? '',
      title,
      purpose: purpose || null,
    };
  } else if (action === 'submit') {
    if (!current.incoming_registration && !current.content?.documentTypeId) {
      return NextResponse.json({ message: DOCUMENT_TYPE_REQUIRED_MESSAGE }, { status: 400 });
    }
    if (current.content) {
      const message = getDocumentSigningError(current.content);
      if (message) return NextResponse.json({ message }, { status: 400 });
    }
    const signers = (current.content?.signers ?? []).filter(
      (signer: { personId?: string; name?: string }) => signer.personId && signer.name?.trim()
    ) as { personId: string; name: string }[];
    if (signers.length) {
      const slots = documentSignatureBlocks(current.content?.bodyHtml).blocks;
      const missing = signers.find(
        ({ personId }) => !slots.some(({ key }) => key.split(':')[1] === personId)
      );
      if (missing) {
        return NextResponse.json(
          { message: `กรุณาแทรกบล็อกลงนามของ ${missing.name} ก่อนส่งเอกสาร` },
          { status: 400 }
        );
      }
      const [people, duty] = await Promise.all([
        supabaseAdmin
          .from('app_users')
          .select('id, role')
          .eq('school_id', caller.schoolId)
          .in(
            'id',
            signers.map(({ personId }) => personId)
          )
          .in('role', ['school_admin', 'teacher'])
          .eq('is_active', true),
        supabaseAdmin
          .from('school_document_signature_roles')
          .select('id')
          .eq('school_id', caller.schoolId)
          .eq('code', 'SIGNATORY')
          .eq('is_active', true)
          .maybeSingle(),
      ]);
      if (people.error || duty.error) {
        return NextResponse.json({ message: 'ตรวจสอบผู้ลงนามไม่สำเร็จ' }, { status: 500 });
      }
      if (!duty.data) {
        return NextResponse.json(
          { message: 'กรุณาเปิดใช้งานหน้าที่ผู้ลงนามก่อนส่งเอกสาร' },
          { status: 400 }
        );
      }
      const denied = await Promise.all(
        signers.map(async ({ personId, name }) => {
          const person = people.data?.find(({ id: personKey }) => personKey === personId);
          return person &&
            (await canViewViaPermission(
              { ...caller, sub: personId, role: person.role },
              'documents.access'
            ))
            ? null
            : name;
        })
      );
      if (denied.some(Boolean)) {
        return NextResponse.json(
          { message: `ผู้ลงนามยังรับงานเอกสารไม่ได้: ${denied.filter(Boolean).join(', ')}` },
          { status: 400 }
        );
      }
    }
    const typeId = z.uuid().safeParse(current.content?.documentTypeId);
    if (!current.document_number && !current.incoming_registration && typeId.success) {
      const { data: type, error: typeError } = await supabaseAdmin
        .from('school_document_types')
        .select('approval_route')
        .eq('school_id', caller.schoolId)
        .eq('id', typeId.data)
        .maybeSingle();
      if (typeError)
        return NextResponse.json({ message: 'ตรวจการตั้งค่าออกเลขไม่สำเร็จ' }, { status: 500 });
      if (type?.approval_route?.numbering === 'department') {
        const departmentId = z.uuid().safeParse(current.content?.departmentId);
        if (
          !departmentId.success ||
          !(await validateDocumentDepartments(caller.schoolId, departmentId.data))
        ) {
          return NextResponse.json(
            { message: 'เลือกหน่วยงานเจ้าของเรื่องก่อนส่งเอกสารเพื่อออกเลขตามหน่วยงาน' },
            { status: 400 }
          );
        }
      }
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
    .eq('updated_at', current.updated_at)
    .select(DOCUMENT_FIELDS)
    .maybeSingle();

  if ((error || !data) && uploadedPaths.length) await storage.remove(uploadedPaths);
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

  if (removedPaths.length) await storage.remove(removedPaths);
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
