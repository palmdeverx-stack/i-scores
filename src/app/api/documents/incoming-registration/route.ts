import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import {
  getDocumentDirectiveSteps,
  DocumentDirectivePlanSchema,
  hasDocumentDirectiveChanged,
  MAX_DOCUMENT_DIRECTIVE_STEPS,
  DocumentDirectiveStepIdSchema,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';

import { getSchoolDocumentTemplate } from 'src/sections/documents/document-catalog';
import {
  DocumentContentSchema,
  templateDocumentContent,
} from 'src/sections/documents/document-content';
import {
  incomingDocumentPath,
  incomingReceiptFilename,
  INCOMING_DOCUMENT_TYPES,
  INCOMING_DOCUMENT_BUCKET,
  IncomingReviewerIdsSchema,
  IncomingRegistrationSchema,
  INCOMING_DOCUMENT_MAX_BYTES,
  IncomingProposalSubjectSchema,
  IncomingReceiptStampColorSchema,
  IncomingRegistrationCreateSchema,
  IncomingReceiptStampPositionSchema,
} from 'src/sections/documents/incoming-registration-schema';

import { resolveDocumentType } from '../resolve-document-type';
import { validateDirectivePlan } from '../validate-directive-plan';

const CreateRegistrationSchema = IncomingRegistrationSchema.omit({ registrationNumber: true }).extend({
  returnToOrigin: z.boolean().default(false),
  reviewerIds: IncomingReviewerIdsSchema.optional(),
  proposalSubject: IncomingProposalSubjectSchema.optional(),
  receiptStampPosition: IncomingReceiptStampPositionSchema.optional(),
  receiptStampColor: IncomingReceiptStampColorSchema.optional(),
});

async function authorize(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) return null;
  return { ...caller, schoolId: caller.schoolId };
}

function invalid(message: string, status = 400) {
  return NextResponse.json({ message }, { status });
}

function numberingUnavailable() {
  return invalid('ระบบออกเลขทะเบียนรับยังไม่พร้อม กรุณาติดต่อผู้ดูแลระบบ', 503);
}

function activePersonnel(schoolId: string, ids: string[]) {
  return supabaseAdmin
    .from('app_users')
    .select('id, role')
    .eq('school_id', schoolId)
    .in('id', ids)
    .in('role', ['teacher', 'school_admin'])
    .eq('is_active', true);
}

async function validateReviewers(schoolId: string, ids: string[]) {
  if (!ids.length) return null;
  const people = await activePersonnel(schoolId, ids);
  if (people.error) return invalid('ตรวจสอบผู้พิจารณาไม่สำเร็จ', 500);
  return people.data.length === ids.length ? null : invalid('ผู้พิจารณาบางคนไม่พร้อมใช้งาน');
}

function matchesFileType(bytes: Buffer, type: string) {
  if (type === 'application/pdf') return bytes.toString('ascii', 0, 5) === '%PDF-';
  if (type === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === 'image/png') {
    return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return false;
}

export async function POST(request: Request) {
  const caller = await authorize(request);
  if (!caller) return invalid('ไม่มีสิทธิ์ลงทะเบียนหนังสือรับ', 403);
  const form = await request.formData().catch(() => null);
  const raw = form?.get('registration');
  let body: unknown;
  try {
    if (typeof raw === 'string') body = JSON.parse(raw);
  } catch {
    return invalid('ข้อมูลลงทะเบียนไม่ถูกต้อง');
  }
  const parsed = CreateRegistrationSchema.safeParse(body);
  const id = z.uuid().safeParse(form?.get('id'));
  if (!parsed.success || !id.success) return invalid('กรุณาตรวจข้อมูลลงทะเบียนหนังสือรับ');

  const receiptResponse = (
    registration: { registrationNumber: string; returnedToOriginAt?: string },
    status = 200
  ) =>
    NextResponse.json(
      {
        id: id.data,
        registrationNumber: registration.registrationNumber,
        returnedToOrigin: Boolean(registration.returnedToOriginAt),
      },
      { status }
    );
  const findRegistration = () =>
    supabaseAdmin
      .from('school_user_documents')
      .select('id, incoming_registration')
      .eq('school_id', caller.schoolId)
      .eq('created_by', caller.sub)
      .eq('id', id.data)
      .maybeSingle();

  const existing = await findRegistration();
  if (existing.error) return invalid('ตรวจสอบทะเบียนรับไม่สำเร็จ', 500);
  if (existing.data) {
    const registration = existing.data.incoming_registration;
    return registration?.registrationNumber
      ? receiptResponse(registration)
      : invalid('คำขอลงทะเบียนนี้ถูกใช้แล้ว', 409);
  }

  const file = form?.get('documentFile');
  if (!(file instanceof File)) return invalid('กรุณาแนบไฟล์หนังสือต้นฉบับ');
  if (!file.size || file.size > INCOMING_DOCUMENT_MAX_BYTES) {
    return invalid('ไฟล์ต้นฉบับต้องมีขนาดมากกว่า 0 และไม่เกิน 4 MB');
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesFileType(bytes, file.type)) return invalid('รองรับไฟล์ต้นฉบับ PDF, JPG หรือ PNG');

  const {
    returnToOrigin,
    receiptStampPosition,
    receiptStampColor,
    reviewerIds: selectedReviewers = [],
    proposalSubject,
    ...registration
  } = parsed.data;
  const reviewerIds = returnToOrigin ? [] : selectedReviewers;
  const invalidReviewers = await validateReviewers(caller.schoolId, reviewerIds);
  if (invalidReviewers) return invalidReviewers;
  let receiptStampSchoolName: string | undefined;
  if (receiptStampPosition) {
    const school = await supabaseAdmin.from('schools').select('name').eq('id', caller.schoolId).single();
    receiptStampSchoolName = school.data?.name?.trim();
    if (school.error || !receiptStampSchoolName) {
      return invalid('โหลดชื่อโรงเรียนสำหรับตรารับเข้าไม่สำเร็จ', 500);
    }
    try {
      const { loadIncomingReceiptSource } = await import('src/lib/incoming-receipt-stamp-pdf');
      await loadIncomingReceiptSource(bytes, file.type);
    } catch {
      return invalid('เปิดไฟล์เพื่อประทับตรารับเข้าไม่ได้ กรุณาตรวจสอบไฟล์ต้นฉบับ');
    }
  }
  const template = getSchoolDocumentTemplate('memo');
  if (!template) return invalid('ไม่พบแม่แบบหนังสือรับ', 500);
  const { data: user, error: userError } = await supabaseAdmin
    .from('app_users')
    .select('first_name, last_name')
    .eq('id', caller.sub)
    .maybeSingle();
  if (userError) return invalid('ตรวจสอบผู้ลงทะเบียนไม่สำเร็จ', 500);
  const registeredByName =
    [user?.first_name, user?.last_name].filter(Boolean).join(' ') || caller.username;

  const content = {
    ...templateDocumentContent(template, '', '', registeredByName, registration.documentDate),
    documentTypeId: registration.documentTypeId,
    externalOrganizationId: registration.senderOrganizationId,
    documentTypeName: '',
    externalOrganizationName: '',
    documentNumber: registration.documentNumber,
    subject: registration.subject,
    recipient: registration.recipient,
    incomingReviewerIds: reviewerIds,
    incomingProposalSubject: returnToOrigin ? undefined : proposalSubject,
    body: registration.description,
    sections: [],
  };
  const invalidReference = await resolveDocumentType(content, caller.schoolId);
  if (invalidReference) return invalidReference;

  const storage = supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET);
  const path = incomingDocumentPath(caller.schoolId, caller.sub, id.data);
  const upload = await storage.upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) {
    const retry = await findRegistration();
    const savedRegistration = retry.data?.incoming_registration;
    return savedRegistration?.registrationNumber
      ? receiptResponse(savedRegistration)
      : invalid('อัปโหลดไฟล์ต้นฉบับไม่สำเร็จ', 500);
  }

  const { data: saved, error } = await supabaseAdmin
    .from('school_user_documents')
    .insert({
      id: id.data,
      school_id: caller.schoolId,
      created_by: caller.sub,
      template_slug: template.slug,
      title: registration.subject,
      purpose: registration.description.slice(0, 1000) || null,
      content,
      status: returnToOrigin ? 'cancelled' : 'draft',
      incoming_registration: {
        ...registration,
        senderOrganizationName: content.externalOrganizationName,
        documentTypeName: content.documentTypeName,
        registeredBy: caller.sub,
        registeredByName,
        ...(returnToOrigin && { returnedToOriginAt: new Date().toISOString() }),
        ...(receiptStampSchoolName && { receiptStampSchoolName, receiptStampPosition, receiptStampColor }),
        documentFile: { name: file.name, size: file.size },
      },
    })
    .select('incoming_registration')
    .single();

  if (error) {
    const retry = await findRegistration();
    if (!retry.error && !retry.data?.incoming_registration?.documentFile) {
      await storage.remove([path]);
    }
    const savedRegistration = retry.data?.incoming_registration;
    if (savedRegistration?.registrationNumber) return receiptResponse(savedRegistration);
    if (
      error.code === '42P01' ||
      (error.code === '23514' &&
        error.message.includes('school_user_documents_incoming_registration_check'))
    ) {
      return numberingUnavailable();
    }
    if (error.code !== '23505') {
      console.error('Incoming registration insert failed', { code: error.code });
    }
    return error.code === '23505'
      ? invalid('คำขอลงทะเบียนนี้ถูกใช้แล้ว', 409)
      : invalid('บันทึกหนังสือรับไม่สำเร็จ', 500);
  }

  return receiptResponse(saved.incoming_registration, 201);
}

const DirectiveUpdateSchema = z.object({
  bookDetails: IncomingRegistrationCreateSchema.optional(),
  id: z.uuid(),
  revision: z.iso.datetime({ offset: true }),
  directivePlan: DocumentDirectivePlanSchema,
  pdfDirectivePositions: DocumentContentSchema.shape.incomingPdfDirectivePositions,
  action: z.enum(['save', 'submit']).default('save'),
  receiptStampPosition: IncomingReceiptStampPositionSchema.nullable().optional(),
  receiptStampColor: IncomingReceiptStampColorSchema.optional(),
  sendToRecipientGroup: z.boolean().optional(),
  requireRecipientAcknowledgment: z.boolean().optional(),
  reviewerIds: IncomingReviewerIdsSchema.optional(),
  proposalSubject: IncomingProposalSubjectSchema.optional(),
  pdfDirectiveIds: z
    .array(DocumentDirectiveStepIdSchema)
    .max(MAX_DOCUMENT_DIRECTIVE_STEPS)
    .optional(),
});

export async function PATCH(request: Request) {
  const caller = await authorize(request);
  if (!caller) return invalid('ไม่มีสิทธิ์แก้ไขหนังสือรับ', 403);

  const input = DirectiveUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return invalid('ข้อมูลแก้ไขหนังสือรับไม่ถูกต้อง');
  const { id, revision, action, bookDetails } = input.data;
  if (bookDetails && action !== 'save') return invalid('กรุณาบันทึกข้อมูลหนังสือก่อนส่ง');
  const record = () =>
    supabaseAdmin
      .from('school_user_documents')
      .select('content, status, updated_at, incoming_registration')
      .eq('id', id)
      .eq('school_id', caller.schoolId)
      .eq('created_by', caller.sub)
      .not('incoming_registration', 'is', null);
  const { data: current, error } = await record().maybeSingle();
  if (error) return invalid('โหลดข้อมูลหนังสือรับไม่สำเร็จ', 500);
  if (!current) return invalid('ไม่พบทะเบียนหนังสือรับ', 404);
  if (
    current.status !== 'draft' ||
    current.updated_at !== revision ||
    !current.content ||
    !current.incoming_registration
  ) {
    return invalid('หนังสือรับถูกแก้ไขหรือเปลี่ยนสถานะแล้ว กรุณาโหลดใหม่', 409);
  }

  const {
    directivePlan,
    pdfDirectiveIds,
    pdfDirectivePositions,
    requireRecipientAcknowledgment,
    sendToRecipientGroup,
  } = input.data;
  const invalidPlan = await validateDirectivePlan(
    caller.schoolId,
    directivePlan,
    current.content.directivePlan
  );
  if (invalidPlan) return invalidPlan;

  const previousSteps = new Map(
    getDocumentDirectiveSteps(current.content.directivePlan).map((step) => [step.id, step])
  );
  const signedByName = current.incoming_registration?.registeredByName?.trim() || caller.username;
  const steps = getDocumentDirectiveSteps(directivePlan).map((step) => {
    const { signatureImage, signatureDate, ...fields } = step;
    const previous = previousSteps.get(step.id);
    if (previous?.signatureImage && !hasDocumentDirectiveChanged(previous, step)) {
      return {
        ...fields,
        signedByName: previous.signedByName,
        signatureImage: previous.signatureImage,
        signatureDate: previous.signatureDate,
      };
    }

    const signed = signatureImage && signatureDate && signatureImage !== previous?.signatureImage;
    return {
      ...fields,
      signedByName: signed ? signedByName : undefined,
      signatureImage: signed ? signatureImage : undefined,
      signatureDate: signed ? signatureDate : undefined,
    };
  });
  const stepIds = new Set(steps.map(({ id: stepId }) => stepId));
  if (pdfDirectiveIds?.some((stepId) => !stepIds.has(stepId))) {
    return invalid('ไม่พบรายการเกษียนที่จะใส่ใน PDF');
  }
  if (pdfDirectiveIds?.length && !current.incoming_registration?.documentFile) {
    return invalid('ไม่พบไฟล์ PDF ต้นฉบับ');
  }
  const incomingPdfDirectiveIds = [
    ...new Set<string>(pdfDirectiveIds ?? current.content.incomingPdfDirectiveIds ?? []),
  ].filter((stepId) => stepIds.has(stepId));
  const savedPositions = DocumentContentSchema.shape.incomingPdfDirectivePositions.safeParse(
    current.content.incomingPdfDirectivePositions
  );
  const positions = new Map(
    (pdfDirectivePositions ?? (savedPositions.success ? savedPositions.data : undefined) ?? [])
      .filter((position) => incomingPdfDirectiveIds.includes(position.id))
      .map((position) => [position.id, position])
  );
  const reviewerIds = input.data.reviewerIds ?? current.content.incomingReviewerIds ?? [];
  const content = {
    ...current.content,
    ...(bookDetails && {
      subject: bookDetails.subject,
      documentNumber: bookDetails.documentNumber,
      documentDate: bookDetails.documentDate,
      documentTypeId: bookDetails.documentTypeId,
      externalOrganizationId: bookDetails.senderOrganizationId,
      recipient: bookDetails.recipient,
      body: bookDetails.description,
    }),
    directivePlan: { steps },
    incomingReviewerIds: reviewerIds,
    incomingProposalSubject: input.data.proposalSubject ?? current.content.incomingProposalSubject,
    incomingSendToRecipientGroup: true,
    incomingRequireRecipientAcknowledgment:
      requireRecipientAcknowledgment ??
      sendToRecipientGroup ??
      current.content.incomingRequireRecipientAcknowledgment ??
      current.content.incomingSendToRecipientGroup ??
      true,
    incomingPdfDirectiveIds,
    incomingPdfDirectivePositions: [...positions.values()],
  };
  if (action === 'submit') {
    if (input.data.receiptStampPosition !== undefined) return invalid('กรุณาบันทึกตรารับเข้าก่อนส่ง');
    const personIds = [...new Set(steps.flatMap(getDocumentDirectiveAssigneeIds))];
    if (steps.some((step) => !step.directiveTypeId || !getDocumentDirectiveAssigneeIds(step).length)) {
      return invalid('เลือกประเภทการเกษียนและผู้รับผิดชอบให้ครบทุกเกษียน');
    }
    if (personIds.length > 100) return invalid('เลือกผู้รับได้สูงสุด 100 คน');
    const group = await supabaseAdmin.rpc('incoming_registration_contact_group_members', {
      target_school: caller.schoolId,
      group_name: current.incoming_registration.recipient,
    });
    if (group.error?.code === '23514') {
      return invalid(
        'กลุ่มผู้รับว่างหรือมีรายชื่อที่จับคู่บัญชีไม่ได้ กรุณาตรวจสอบรายชื่อในข้อมูลหลัก'
      );
    }
    if (group.error?.code === 'PGRST202') {
      return invalid('ระบบส่งให้กลุ่มผู้รับยังไม่พร้อม กรุณาติดต่อผู้ดูแลระบบ', 503);
    }
    if (group.error || !group.data?.length) {
      return invalid('ตรวจสอบกลุ่มผู้รับไม่สำเร็จ', 500);
    }
    const groupMemberIds: string[] = group.data;
    const recipientIds = [...new Set([...personIds, ...groupMemberIds, ...reviewerIds])];
    const typeIds = [...new Set(steps.map(({ directiveTypeId }) => directiveTypeId))];
    const [people, types] = await Promise.all([
      activePersonnel(caller.schoolId, recipientIds),
      typeIds.length
        ? supabaseAdmin
            .from('school_document_directive_types')
            .select('id')
            .eq('school_id', caller.schoolId)
            .in('id', typeIds)
            .eq('is_active', true)
        : { data: [], error: null },
    ]);
    if (people.error || types.error) return invalid('ตรวจสอบผู้รับผิดชอบไม่สำเร็จ', 500);
    if (people.data.length !== recipientIds.length || types.data.length !== typeIds.length) {
      return invalid('ประเภทการเกษียนหรือผู้รับบางคนไม่พร้อมใช้งาน');
    }
    const permissions = await Promise.all(
      people.data.map(({ id: sub, role }) =>
        canViewViaPermission({ ...caller, sub, role }, 'documents.access')
      )
    );
    if (permissions.some((allowed) => !allowed))
      return invalid('ผู้รับบางคนยังไม่มีสิทธิ์เข้าถึงงานเอกสาร');

    const submitted = await supabaseAdmin.rpc('submit_incoming_registration', {
      target_school: caller.schoolId,
      target_document: id,
      sender: caller.sub,
      expected_revision: revision,
      draft_content: content,
      group_member_ids: groupMemberIds,
      ...(reviewerIds.length > 0 && { reviewer_ids: reviewerIds }),
    });
    if (submitted.error?.code === 'PGRST202') {
      return invalid('ระบบส่งหนังสือรับยังไม่พร้อม กรุณาติดต่อผู้ดูแลระบบ', 503);
    }
    if (
      submitted.error?.code === '23505' ||
      submitted.error?.code === '23514' ||
      (!submitted.error && !submitted.data)
    ) {
      return invalid('สถานะหนังสือหรือรายการผู้รับเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
    }
    if (submitted.error) return invalid('ส่งหนังสือรับไม่สำเร็จ', 500);
    return NextResponse.json(submitted.data);
  }

  if (input.data.reviewerIds !== undefined) {
    const invalidReviewers = await validateReviewers(caller.schoolId, reviewerIds);
    if (invalidReviewers) return invalidReviewers;
  }
  const stampPosition = input.data.receiptStampPosition;
  if (
    bookDetails &&
    bookDetails.receivedDate.slice(0, 4) !== current.incoming_registration.receivedDate.slice(0, 4)
  ) {
    return invalid('วันที่รับต้องอยู่ในปีเดียวกับเลขทะเบียนรับ');
  }
  let updatedRegistration;
  if (bookDetails) {
    const invalidReference = await resolveDocumentType(content, caller.schoolId, current.content);
    if (invalidReference) return invalidReference;
    if (!content.externalOrganizationId) return invalid('กรุณาเลือกประเภทหนังสือที่รองรับหน่วยงานภายนอก');
    updatedRegistration = {
      ...current.incoming_registration,
      ...bookDetails,
      documentTypeName: content.documentTypeName,
      senderOrganizationName: content.externalOrganizationName,
    };
  }
  if (stampPosition !== undefined) {
    updatedRegistration ??= { ...current.incoming_registration };
    if (stampPosition === null) {
      delete updatedRegistration.receiptStampSchoolName;
      delete updatedRegistration.receiptStampPosition;
      delete updatedRegistration.receiptStampColor;
    } else {
      if (!updatedRegistration.documentFile) return invalid('ไม่พบไฟล์ต้นฉบับ', 404);
      if (!updatedRegistration.receiptStampSchoolName) {
        const path = incomingDocumentPath(caller.schoolId, caller.sub, id);
        const [school, stored] = await Promise.all([
          supabaseAdmin.from('schools').select('name').eq('id', caller.schoolId).single(),
          supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET).download(path),
        ]);
        const schoolName = school.data?.name?.trim();
        if (school.error || !schoolName) return invalid('โหลดชื่อโรงเรียนสำหรับตรารับเข้าไม่สำเร็จ', 500);
        if (stored.error) return invalid('เปิดไฟล์ต้นฉบับไม่สำเร็จ', 500);
        updatedRegistration.receiptStampSchoolName = schoolName;
        try {
          const { loadIncomingReceiptSource } = await import('src/lib/incoming-receipt-stamp-pdf');
          await loadIncomingReceiptSource(new Uint8Array(await stored.data.arrayBuffer()), stored.data.type);
        } catch {
          return invalid('เปิดไฟล์เพื่อประทับตรารับเข้าไม่ได้ กรุณาตรวจสอบไฟล์ต้นฉบับ');
        }
      }
      updatedRegistration.receiptStampPosition = stampPosition;
      updatedRegistration.receiptStampColor =
        input.data.receiptStampColor ?? updatedRegistration.receiptStampColor;
    }
  }

  const result = await supabaseAdmin
    .from('school_user_documents')
    .update({
      content,
      ...(bookDetails && {
        title: bookDetails.subject,
        purpose: bookDetails.description.slice(0, 1000) || null,
      }),
      ...(updatedRegistration && { incoming_registration: updatedRegistration }),
    })
    .eq('id', id)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('status', 'draft')
    .eq('updated_at', revision)
    .not('incoming_registration', 'is', null)
    .select('title, purpose, content, updated_at, incoming_registration')
    .maybeSingle();
  if (result.error) return invalid('บันทึกหนังสือรับไม่สำเร็จ', 500);
  if (!result.data) return invalid('หนังสือรับถูกแก้ไขหรือเปลี่ยนสถานะแล้ว กรุณาโหลดใหม่', 409);
  return NextResponse.json(result.data);
}

export async function GET(request: Request) {
  const caller = await authorize(request);
  if (!caller) return invalid('ไม่มีสิทธิ์ดูไฟล์ต้นฉบับ', 403);
  const params = new URL(request.url).searchParams;
  const previewYear = params.get('previewYear');
  if (previewYear !== null) {
    const year = Number(previewYear);
    if (!/^\d{4}$/.test(previewYear) || year < 1) {
      return invalid('ปีของวันที่รับหนังสือไม่ถูกต้อง');
    }

    const { data, error } = await supabaseAdmin
      .from('school_incoming_registration_counters')
      .select('last_number::text')
      .eq('school_id', caller.schoolId)
      .eq('calendar_year', year)
      .maybeSingle();
    if (error?.code === 'PGRST205' || error?.code === '42P01') return numberingUnavailable();
    if (error) return invalid('โหลดเลขทะเบียนรับถัดไปไม่สำเร็จ', 500);

    return NextResponse.json(
      { registrationNumber: (BigInt(data?.last_number ?? '0') + BigInt(1)).toString() },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const rawId = params.get('id');
  if (rawId === null) {
    const { data, error } = await supabaseAdmin
      .from('school_user_documents')
      .select(
        'id, school_id, created_by, template_slug, title, purpose, content, incoming_registration, outgoing_registration, document_number, document_sequence, planned_date, reserved_at, status, submitted_at, completed_at, created_at, updated_at, returned_reviews:school_document_work!school_document_work_document_id_fkey(id)'
      )
      .eq('school_id', caller.schoolId)
      .eq('created_by', caller.sub)
      .eq('returned_reviews.school_id', caller.schoolId)
      .eq('returned_reviews.role_code', 'INCOMING_REVIEW')
      .eq('returned_reviews.result', 'returned')
      .limit(1, { referencedTable: 'returned_reviews' })
      .order('updated_at', { ascending: false });
    if (error) return invalid('โหลดรายการหนังสือไม่สำเร็จ', 500);
    return NextResponse.json(
      { documents: data ?? [] },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return invalid('รหัสเอกสารไม่ถูกต้อง');
  const download = params.get('download') === '1';
  const preview = params.get('preview') === '1';
  const schoolScope = params.get('scope') === 'school' && (download || preview);
  const query = supabaseAdmin
    .from('school_user_documents')
    .select('incoming_registration, created_by')
    .eq('school_id', caller.schoolId)
    .eq('id', id.data);
  const { data, error } = await (schoolScope ? query : query.eq('created_by', caller.sub)).maybeSingle();
  if (error) return invalid('อ่านข้อมูลหนังสือรับไม่สำเร็จ', 500);
  if (!data?.incoming_registration) return invalid('ไม่พบทะเบียนหนังสือรับ', 404);
  if (!download && !preview) {
    return NextResponse.json(
      { registration: data.incoming_registration },
      {
        headers: { 'Cache-Control': 'private, no-store' },
      }
    );
  }

  const fileName = data?.incoming_registration?.documentFile?.name;
  if (!fileName) return invalid('ไม่พบไฟล์ต้นฉบับ', 404);
  const storage = supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET);
  const path = incomingDocumentPath(caller.schoolId, data.created_by, id.data);
  const registration = data.incoming_registration;
  if ((preview && !download) || registration.receiptStampSchoolName) {
    const { data: file, error: storageError } = await storage.download(path);
    if (storageError || !file) return invalid('เปิดไฟล์ต้นฉบับไม่สำเร็จ', 500);
    if (!INCOMING_DOCUMENT_TYPES.some((type) => type === file.type)) {
      return invalid('ไม่รองรับการแสดงตัวอย่างไฟล์ชนิดนี้', 415);
    }
    if (registration.receiptStampSchoolName && (download || params.get('unstamped') !== '1')) {
      try {
        const { stampedIncomingReceipt } = await import('src/lib/incoming-receipt-stamp-pdf');
        const stamped = await stampedIncomingReceipt(file, registration);
        return new NextResponse(stamped, {
          headers: {
            'Content-Type': 'application/pdf',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            ...(download && {
              'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(incomingReceiptFilename(fileName))}`,
            }),
          },
        });
      } catch {
        return invalid('สร้างไฟล์ประทับตรารับเข้าไม่สำเร็จ', 500);
      }
    }
    return new NextResponse(file, {
      headers: {
        'Content-Type': file.type,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const signed = await storage.createSignedUrl(path, 60, { download: fileName });
  if (signed.error) return invalid('เปิดไฟล์ต้นฉบับไม่สำเร็จ', 500);
  return NextResponse.redirect(signed.data.signedUrl, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
