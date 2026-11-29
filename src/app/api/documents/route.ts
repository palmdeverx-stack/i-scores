import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import {
  canIssueDocumentNumber,
  DOCUMENT_NUMBER_PERMISSION_DENIED,
} from 'src/lib/document-number-permission';

import { EXTERNAL_DOCUMENT_TYPES, getSchoolDocumentTemplate } from 'src/sections/documents/document-catalog';
import {
  DocumentContentSchema,
  getDocumentSigningError,
  DOCUMENT_TYPE_REQUIRED_MESSAGE,
} from 'src/sections/documents/document-content';
import { READY_FORWARD_ROLES, getLatestDocumentDecisions, getDocumentForwardingStatus } from 'src/sections/documents/document-workflow-decisions';
import {
  documentAttachmentPath,
  INCOMING_DOCUMENT_BUCKET,
  DOCUMENT_ATTACHMENT_LIMIT,
  DOCUMENT_ATTACHMENT_TYPES,
  INCOMING_DOCUMENT_MAX_BYTES,
} from 'src/sections/documents/incoming-registration-schema';

import { resolveDocumentType } from './resolve-document-type';
import { validateDirectivePlan } from './validate-directive-plan';
import { saveDraftDocumentSignature } from './save-draft-document-signature';
import { validateDocumentDepartments } from './validate-document-department';

// ----------------------------------------------------------------------

const DOCUMENT_FIELDS =
  'id, school_id, created_by, template_slug, title, purpose, content, incoming_registration, document_number, document_sequence, requested_document_sequence, planned_date, reserved_at, status, submitted_at, completed_at, created_at, updated_at, archive_location';
const EXTERNAL_TYPE_NAMES = [...Object.values(EXTERNAL_DOCUMENT_TYPES), 'หนังสือส่งออกภายนอก'];

async function authorize(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);

  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return null;
  }

  return { ...caller, schoolId: caller.schoolId };
}

export async function GET(request: Request) {
  const caller = await authorize(request);

  if (!caller) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงเอกสาร' }, { status: 403 });
  }

  const internalOnly = new URL(request.url).searchParams.get('scope') === 'internal';
  const query = supabaseAdmin
    .from('school_user_documents')
    .select(
      `${DOCUMENT_FIELDS}, current_work:school_document_work!school_document_work_document_id_fkey(assignee_name, role_name), decision_work:school_document_work!school_document_work_document_id_fkey(assignee_id, role_code, result), forwarding_work:school_document_work!school_document_work_document_id_fkey(role_code, completed_at, result)`
    )
    .eq('decision_work.school_id', caller.schoolId)
    .in('decision_work.role_code', ['SIGNATORY', 'APPROVER'])
    .eq('forwarding_work.school_id', caller.schoolId)
    .in('forwarding_work.role_code', READY_FORWARD_ROLES)
    .order('created_at', { ascending: false, referencedTable: 'decision_work' })
    .order('id', { ascending: false, referencedTable: 'decision_work' })
    .eq('current_work.school_id', caller.schoolId)
    .is('current_work.completed_at', null)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .order('updated_at', { ascending: false });
  if (internalOnly) {
    query
      .is('incoming_registration', null)
      .is('outgoing_registration', null)
      .neq('status', 'reserved')
      .or('reserved_at.is.null,content.not.is.null');
  }

  const [{ data, error }, externalTypes] = await Promise.all([
    query,
    internalOnly
      ? supabaseAdmin
          .from('school_document_types')
          .select('id')
          .eq('school_id', caller.schoolId)
          .in('name', EXTERNAL_TYPE_NAMES)
      : null,
  ]);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  if (externalTypes?.error) {
    return NextResponse.json({ message: 'โหลดประเภทเอกสารไม่สำเร็จ' }, { status: 500 });
  }

  const externalIds = new Set(externalTypes?.data?.map(({ id }) => id));
  const documents = (data ?? []).filter(({ content, template_slug }) => {
    if (!internalOnly) return true;
    const typeName =
      content?.documentTypeName?.trim() || getSchoolDocumentTemplate(template_slug)?.code || '';
    return !externalIds.has(content?.documentTypeId) && !EXTERNAL_TYPE_NAMES.includes(typeName);
  });
  return NextResponse.json({
    documents: documents.map(({ decision_work, forwarding_work, ...document }) => {
      const workflow_rejected =
        document.status === 'submitted' &&
        getLatestDocumentDecisions(decision_work ?? []).some(({ result }) => result === 'rejected');
      return {
        ...document,
        workflow_rejected,
        forwarding_status: getDocumentForwardingStatus(forwarding_work ?? []),
      };
    }),
  });
}

export async function POST(request: Request) {
  const caller = await authorize(request);

  if (!caller) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์สร้างเอกสาร' }, { status: 403 });
  }

  const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
  let body;
  let files: FormDataEntryValue[] = [];
  try {
    if (multipart) {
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
  const attachments = files.filter((file): file is File => file instanceof File);
  if (
    attachments.length !== files.length ||
    attachments.length > DOCUMENT_ATTACHMENT_LIMIT ||
    attachments.some(
      (file) =>
        !file.size ||
        !file.name.length ||
        file.name.length > 255 ||
        !Object.hasOwn(DOCUMENT_ATTACHMENT_TYPES, file.type)
    ) ||
    attachments.reduce((sum, file) => sum + file.size, 0) > INCOMING_DOCUMENT_MAX_BYTES
  ) {
    return NextResponse.json({ message: 'ไฟล์แนบไม่ถูกต้องหรือมีขนาดเกินกำหนด' }, { status: 400 });
  }
  const reserve = body.action === 'reserve';
  if (body.action !== undefined && !reserve)
    return NextResponse.json({ message: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  const issueDepartmentId = body.issueDepartmentId || null;
  if (issueDepartmentId && (reserve || body.issueNumber !== true || !z.uuid().safeParse(issueDepartmentId).success)) {
    return NextResponse.json({ message: 'ฝ่ายที่ใช้ออกเลขไม่ถูกต้อง' }, { status: 400 });
  }
  if ((reserve || body.issueNumber === true) && !(await canIssueDocumentNumber(caller))) {
    return NextResponse.json({ message: DOCUMENT_NUMBER_PERMISSION_DENIED }, { status: 403 });
  }
  if (
    reserve &&
    (!z.uuid().safeParse(body.id).success ||
      !z.union([z.iso.date(), z.literal('')]).safeParse(body.plannedDate ?? '').success)
  )
    return NextResponse.json({ message: 'ข้อมูลการจองเลขไม่ถูกต้อง' }, { status: 400 });
  const requestedSequence = body.requestedSequence ?? '';
  if (
    reserve &&
    !z
      .string()
      .regex(/^$|^[1-9][0-9]{0,11}$/)
      .safeParse(requestedSequence).success
  )
    return NextResponse.json({ message: 'เลขที่จองไม่ถูกต้อง' }, { status: 400 });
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
    body.content === undefined || body.content === null
      ? null
      : DocumentContentSchema.safeParse(body.content);
  if (content && !content.success)
    return NextResponse.json(
      { message: 'เนื้อหาเอกสารไม่ถูกต้องหรือยาวเกินกำหนด' },
      { status: 400 }
    );
  if (!reserve && !content?.data?.documentTypeId) {
    return NextResponse.json({ message: DOCUMENT_TYPE_REQUIRED_MESSAGE }, { status: 400 });
  }
  if (!reserve && content?.success) {
    const message = getDocumentSigningError(content.data);
    if (message) return NextResponse.json({ message }, { status: 400 });
    const draftSignatureError = saveDraftDocumentSignature(
      content.data,
      caller.sub,
      Object.hasOwn(body, 'draftSignature') ? body.draftSignature : body.draftSignatureImage
    );
    if (draftSignatureError) {
      return NextResponse.json({ message: draftSignatureError }, { status: 400 });
    }
    const invalidType = await resolveDocumentType(content.data, caller.schoolId);
    if (invalidType) return invalidType;
    const invalidPlan = await validateDirectivePlan(caller.schoolId, content.data.directivePlan);
    if (invalidPlan) return invalidPlan;
  }
  const findReservation = async () => {
    const existing = await supabaseAdmin
      .from('school_user_documents')
      .select(DOCUMENT_FIELDS)
      .eq('id', body.id)
      .eq('school_id', caller.schoolId)
      .eq('created_by', caller.sub)
      .maybeSingle();
    if (existing.error)
      return NextResponse.json({ message: 'ตรวจสอบเลขจองไม่สำเร็จ' }, { status: 500 });
    if (!existing.data) return null;
    const row = existing.data;
    return row.template_slug === (template?.slug ?? '') &&
      row.title === title &&
      (row.requested_document_sequence ?? null) ===
        (requestedSequence ? Number(requestedSequence) : null) &&
      (row.purpose ?? '') === purpose &&
      (row.planned_date ?? '') === (body.plannedDate ?? '')
      ? NextResponse.json({ document: row }, { status: 200 })
      : NextResponse.json(
          { message: 'คำขอจองนี้ถูกใช้งานแล้ว กรุณาโหลดข้อมูลใหม่' },
          { status: 409 }
        );
  };
  if (reserve) {
    const existing = await findReservation();
    if (existing) return existing;
  }
  const documentId = attachments.length ? crypto.randomUUID() : undefined;
  if (!(await validateDocumentDepartments(caller.schoolId, issueDepartmentId, (content?.success ? content.data.departmentId : undefined)))) {
    return NextResponse.json({ message: 'ไม่พบหน่วยงานที่เลือกในโรงเรียนนี้' }, { status: 400 });
  }
  const uploaded: { id: string; name: string }[] = [];
  const uploadedPaths: string[] = [];
  if (content?.success) delete content.data.attachmentFiles;
  if (documentId) {
    if (reserve || !content?.success) {
      return NextResponse.json({ message: 'กรุณาระบุเนื้อหาเอกสารสำหรับไฟล์แนบ' }, { status: 400 });
    }
    const storage = supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET);
    for (const file of attachments) {
      const id = crypto.randomUUID();
      const path = documentAttachmentPath(caller.schoolId, caller.sub, documentId, id);
      const { error } = await storage.upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        if (uploadedPaths.length) await storage.remove(uploadedPaths);
        return NextResponse.json({ message: 'อัปโหลดไฟล์แนบไม่สำเร็จ' }, { status: 500 });
      }
      uploadedPaths.push(path);
      uploaded.push({ id, name: file.name });
    }
    content.data.attachmentFiles = uploaded;
  }
  const { data, error } = await supabaseAdmin
    .from('school_user_documents')
    .insert({
      ...(documentId && { id: documentId }),
      ...(reserve && {
        id: body.id,
        requested_document_sequence: requestedSequence ? Number(requestedSequence) : null,
        planned_date: body.plannedDate || null,
        reserved_at: new Date().toISOString(),
      }),
      school_id: caller.schoolId,
      created_by: caller.sub,
      template_slug: template?.slug ?? '',
      title,
      purpose: purpose || null,
      content: reserve ? null : content ? content.data : null,
      status: reserve ? 'reserved' : 'draft',
      ...(body.issueNumber === true && {
        issue_document_number: true,
        document_number_department_id: issueDepartmentId,
      }),
    })
    .select(DOCUMENT_FIELDS)
    .single();

  if (reserve && error?.code === '23505') {
    const existing = await findReservation();
    if (existing) return existing;
    return NextResponse.json(
      { message: 'เลขนี้ถูกใช้หรือจองแล้ว หรือไม่มากกว่าเลขปัจจุบัน กรุณาเลือกเลขใหม่' },
      { status: 409 }
    );
  }
  if (error || !data) {
    if (uploadedPaths.length) {
      await supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET).remove(uploadedPaths);
    }
    return NextResponse.json(
      { message: error?.message ?? 'ไม่สามารถสร้างเอกสารได้' },
      { status: 500 }
    );
  }

  return NextResponse.json({ document: data }, { status: 201 });
}
