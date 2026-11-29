import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canIssueDocumentNumber } from 'src/lib/document-number-permission';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import { readDocumentSignaturePosition } from 'src/lib/document-signature-slot';
import { readDocumentImageSource, DOCUMENT_BODY_HTML_LIMIT } from 'src/lib/document-image';
import { DOCUMENT_FONT_WEIGHTS, DOCUMENT_FONT_FAMILIES } from 'src/lib/document-text-format';
import { getDocumentProposalAction, DOCUMENT_PROPOSAL_ACTIONS } from 'src/lib/document-proposal-types';
import {
  documentSignatureBlocks,
  readElectronicSignatureImage,
  readDocumentElectronicSignatures,
  DOCUMENT_SIGNATURE_MAX_DATA_LENGTH,
} from 'src/lib/document-electronic-signatures';
import {
  DirectiveBlockTextSchema,
  MAX_DOCUMENT_DIRECTIVE_STEPS,
  MAX_DOCUMENT_DIRECTIVE_DETAILS_LENGTH,
  MAX_DOCUMENT_DIRECTIVE_ADDRESSEE_LENGTH,
} from 'src/lib/document-directive-plan';
import { isDocumentLink, isDirectiveColor, readDirectiveLine, isDirectiveFontSize, DIRECTIVE_ALIGNMENTS, DIRECTIVE_TEXT_TRANSFORMS, documentDirectiveBlockHtml, appendDocumentDirectiveBlocks, positionedIncomingDirectiveHtml, insertProposalApprovalSignature, getProposalApprovalSignatureSlot } from 'src/lib/document-directive-block';

import { EXTERNAL_DOCUMENT_TYPES } from 'src/sections/documents/document-catalog';
import { DocumentArchiveLocationSchema } from 'src/sections/documents/document-archive-schema';
import {
  incomingDocumentPath,
  documentAttachmentPath,
  incomingReceiptFilename,
  INCOMING_DOCUMENT_TYPES,
  INCOMING_DOCUMENT_BUCKET,
  DocumentAttachmentSchema,
} from 'src/sections/documents/incoming-registration-schema';

import { readDocumentWorkflow } from '../read-document-workflow';
import { readDrawnDocumentSignature } from '../read-drawn-document-signature';

const headers = { 'Cache-Control': 'private, no-store' };
const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status, headers });

async function authorize(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId) return null;
  const [allowed, account] = await Promise.all([
    canViewViaPermission(caller, 'documents.access'),
    supabaseAdmin
      .from('app_users')
      .select('id')
      .eq('id', caller.sub)
      .eq('school_id', caller.schoolId)
      .eq('role', caller.role)
      .eq('is_active', true)
      .maybeSingle(),
  ]);
  return allowed && account.data ? { ...caller, schoolId: caller.schoolId } : null;
}

async function workQueues(caller: NonNullable<Awaited<ReturnType<typeof authorize>>>) {
  const [canIssue, membership] = await Promise.all([
    canIssueDocumentNumber(caller),
    supabaseAdmin
      .from('department_members')
      .select('department_id, department:departments!inner(school_id)')
      .eq('teacher_id', caller.sub)
      .eq('department.school_id', caller.schoolId),
  ]);
  if (membership.error) return null;
  const departmentIds = new Set((membership.data ?? []).map(({ department_id }) => department_id));
  const filter = [
    `assignee_id.eq.${caller.sub}`,
    ...(canIssue ? ['and(assignee_id.is.null,role_code.eq.WORKFLOW_NUMBER)'] : []),
    ...[...departmentIds].map(
      (departmentId) =>
        `and(assignee_id.is.null,role_code.in.(WORKFLOW_DELIVER,READY_FORWARD),target_department_id.eq.${departmentId})`
    ),
  ].join(',');
  return { filter, canIssue, departmentIds };
}

const WORK_FIELDS =
  'id, assignee_id, assignee_name, role_code, role_name, due_date, completed_at, result, note';
const DOCUMENT_FIELDS =
  'title, purpose, status, template_slug, updated_at, document_number, reference_number:content->>documentNumber, author:app_users!school_user_documents_created_by_fkey(first_name, last_name, avatar_url)';

const ACKNOWLEDGMENT_ONLY_ROLES = ['CONTACT_GROUP', 'ACKNOWLEDGER', 'WORKFLOW_NOTICE', 'READY_ACKNOWLEDGE'];

export async function GET(request: Request) {
  const caller = await authorize(request);
  if (!caller) return fail('ไม่มีสิทธิ์เข้าถึงงานเอกสาร', 403);

  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  if (id !== null) {
    if (!z.uuid().safeParse(id).success) return fail('รหัสงานไม่ถูกต้อง', 400);
    const workflowOnly = params.get('workflow') === '1';
    const workFields =
      'document_id, role_code, role_name, assignee_id, assignee_name, target_department_id, completed_at, result, note, source_work_id, forward_note';
    const findTask = (filter: string) => {
      const query = supabaseAdmin
        .from('school_document_work')
        .select(`${workFields}, document:school_user_documents!school_document_work_document_id_fkey(id, created_by, title, purpose, document_number, content, incoming_registration, outgoing_registration, status, created_at, submitted_at, updated_at, template_slug, archive_location, author:app_users!school_user_documents_created_by_fkey(first_name, last_name, avatar_url))`)
        .eq('school_id', caller.schoolId)
        .eq('document.school_id', caller.schoolId)
        .not('document.status', 'in', '(reserved,cancelled)')
        .eq('id', id)
        .or(filter);
      query.eq('document.author.school_id', caller.schoolId);
      return query.maybeSingle();
    };

    let taskResult = await findTask(`sender_id.eq.${caller.sub},assignee_id.eq.${caller.sub}`);
    if (taskResult.error) return fail('โหลดงานไม่สำเร็จ', 500);
    let queues: Awaited<ReturnType<typeof workQueues>> = null;
    if (!taskResult.data || (!workflowOnly && !taskResult.data.assignee_id && !taskResult.data.completed_at)) {
      queues = await workQueues(caller);
      if (!queues) return fail('โหลดคิวงานไม่สำเร็จ', 500);
      if (!taskResult.data) taskResult = await findTask(queues.filter);
    }
    const { data: task, error } = taskResult;
    if (error) return fail('โหลดงานไม่สำเร็จ', 500);
    if (!task) return fail('ไม่พบงาน', 404);

    const document = Array.isArray(task.document) ? task.document[0] : task.document;
    if (!document) return fail('ไม่พบเอกสาร', 404);
    if (workflowOnly) {
      const workflow = await readDocumentWorkflow(caller.schoolId, document.id);
      if (!workflow) return fail('โหลดประวัติงานเอกสารไม่สำเร็จ', 500);
      return NextResponse.json({ workflow }, { headers });
    }

    const parsedFiles = DocumentAttachmentSchema.array().safeParse(
      document.content?.attachmentFiles
    );
    const files = parsedFiles.data ?? [];
    const registration = document.incoming_registration;
    const original = registration?.documentFile;
    const attachment = params.get('attachment');
    if (attachment !== null) {
      const selected = files.find((file) => file.id === attachment);
      const file = attachment === 'original' ? original : selected;
      if (!file) return fail('ไม่พบไฟล์แนบ', 404);
      const path = selected
        ? documentAttachmentPath(caller.schoolId, document.created_by, document.id, selected.id)
        : incomingDocumentPath(caller.schoolId, document.created_by, document.id);
      const previewAttachment = params.get('preview') === '1';
      const stampOriginal = attachment === 'original' && Boolean(registration?.receiptStampSchoolName);
      if (previewAttachment || stampOriginal) {
        try {
          const stored = await supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET).download(path);
          if (stored.error) return fail('เปิดไฟล์แนบไม่สำเร็จ', 500);
          if (!stampOriginal) {
            if (!INCOMING_DOCUMENT_TYPES.some((type) => type === stored.data.type)) {
              return fail('ไฟล์นี้ไม่รองรับการแสดงตัวอย่าง', 415);
            }
            return new NextResponse(stored.data, {
              headers: {
                ...headers,
                'Content-Type': stored.data.type,
                'Content-Disposition': 'inline',
                'X-Content-Type-Options': 'nosniff',
              },
            });
          }
          const { stampedIncomingReceipt } = await import('src/lib/incoming-receipt-stamp-pdf');
          const stamped = await stampedIncomingReceipt(stored.data, registration);
          return new NextResponse(stamped, {
            headers: {
              ...headers,
              'Content-Type': 'application/pdf',
              'X-Content-Type-Options': 'nosniff',
              ...(!previewAttachment && {
                'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(incomingReceiptFilename(file.name))}`,
              }),
            },
          });
        } catch {
          return fail(stampOriginal ? 'สร้างไฟล์ประทับตรารับเข้าไม่สำเร็จ' : 'เปิดพรีวิวไฟล์แนบไม่สำเร็จ', 500);
        }
      }
      const { data: signed, error: storageError } = await supabaseAdmin.storage
        .from(INCOMING_DOCUMENT_BUCKET)
        .createSignedUrl(path, 60, { download: file.name });
      if (storageError) return fail('เปิดไฟล์แนบไม่สำเร็จ', 500);
      return NextResponse.redirect(signed.signedUrl, { headers });
    }
    const sourceWork = task.source_work_id
      ? await supabaseAdmin
          .from('school_document_work')
          .select('assignee_name, note, assignee:app_users!school_document_work_assignee_id_fkey(avatar_url)')
          .eq('assignee.school_id', caller.schoolId)
          .eq('id', task.source_work_id)
          .eq('school_id', caller.schoolId)
          .eq('document_id', document.id)
          .maybeSingle()
      : null;
    if (sourceWork?.error) return fail('โหลดข้อมูลการส่งต่อไม่สำเร็จ', 500);
    const sourceAssignee = sourceWork?.data?.assignee;
    const sourcePerson = Array.isArray(sourceAssignee) ? sourceAssignee[0] : sourceAssignee;
    const signatures = readDocumentElectronicSignatures(document.content?.electronicSignatures);
    const proposalApprovalSignatureSlot =
      !registration &&
      document.status === 'submitted' &&
      task.role_code === DOCUMENT_PROPOSAL_ACTIONS.approve.role &&
      task.assignee_id === caller.sub &&
      !task.completed_at
        ? getProposalApprovalSignatureSlot(document.content, caller.sub)
        : undefined;
    const signatureSlots =
      document.status === 'submitted' &&
      task.role_code === 'SIGNATORY' &&
      task.assignee_id === caller.sub &&
      !task.completed_at
        ? documentSignatureBlocks(document.content?.bodyHtml)
            .blocks.map(({ key, index }) => ({ key, index }))
            .filter(({ key }) => key.split(':')[1] === caller.sub && !signatures[key])
        : [];
    const documentTypeName = registration
      ? registration.documentTypeName?.trim() || EXTERNAL_DOCUMENT_TYPES.incoming
      : document.content?.documentTypeName?.trim() ||
        (document.outgoing_registration ? EXTERNAL_DOCUMENT_TYPES.outgoing : 'เอกสารภายใน');
    return NextResponse.json(
      {
        title: document.title,
        documentTypeName,
        isIncomingDocument: Boolean(registration),
        documentId: document.id,
        createdAt: document.created_at,
        submittedAt: document.submitted_at,
        author: document.author,
        forwardedFrom: sourceWork?.data
          ? {
              assignee_name: sourceWork.data.assignee_name,
              avatar_url: sourcePerson?.avatar_url ?? null,
              note: task.forward_note ?? sourceWork.data.note,
            }
          : null,
        canManageWork:
          task.assignee_id === caller.sub &&
          !task.completed_at &&
          !ACKNOWLEDGMENT_ONLY_ROLES.includes(task.role_code) &&
          document.status === 'submitted',

        task: {
          role_code: task.role_code,
          role_name: task.role_name,
          assignee_id: task.assignee_id,
          assignee_name: task.assignee_name,
          completed_at: task.completed_at,
          result: task.result,
          note: task.note,
        },
        canComplete:
          !task.completed_at &&
          task.role_code !== 'CONTACT_GROUP_NOTICE' &&
          (task.assignee_id === caller.sub ||
            (task.assignee_id === null &&
              ((task.role_code === 'WORKFLOW_NUMBER' && queues?.canIssue) ||
                ((task.role_code === 'WORKFLOW_DELIVER' || task.role_code === 'READY_FORWARD') &&
                  queues?.departmentIds.has(task.target_department_id))))),
        signatureSlots: proposalApprovalSignatureSlot ? [proposalApprovalSignatureSlot] : signatureSlots,
        proposalApprovalSignatureSlot,
        revision: document.updated_at,
        status: document.status,
        archiveLocation: document.archive_location,
        number: document.document_number || document.content?.documentNumber,
        issuedNumber: document.document_number,
        content: document.content,
        templateSlug: document.template_slug,
        purpose: document.purpose,
        forwardPurpose: ['READY_FORWARD', 'READY_ACKNOWLEDGE'].includes(task.role_code)
          ? task.forward_note
          : null,
        files: [
          ...(original
            ? [{
                id: 'original',
                name: registration?.receiptStampSchoolName
                  ? incomingReceiptFilename(original.name)
                  : original.name,
              }]
            : []),
          ...files.map(({ id: fileId, name }) => ({ id: fileId, name })),
        ],
      },
      { headers }
    );
  }

  const queues = await workQueues(caller);
  if (!queues) return fail('โหลดคิวงานไม่สำเร็จ', 500);

  const selectWork = (workTab: 'pending' | 'sent' | 'completed', countOnly = false) => {
    const query = supabaseAdmin
      .from('school_document_work')
      .select(
        countOnly
          ? 'id, document:school_user_documents!inner(id)'
          : `${WORK_FIELDS}, document:school_user_documents!inner(${DOCUMENT_FIELDS})`,
        { count: 'exact', head: countOnly }
      )
      .eq('school_id', caller.schoolId)
      .eq('document.school_id', caller.schoolId)
      .not('document.status', 'in', '(reserved,cancelled)');
    if (!countOnly) query.eq('document.author.school_id', caller.schoolId);
    if (workTab === 'completed') {
      query
        .or(`sender_id.eq.${caller.sub},assignee_id.eq.${caller.sub}`)
        .not('completed_at', 'is', null);
    } else {
      query.is('completed_at', null);
      if (workTab === 'pending') query.or(queues.filter);
      else query.eq('sender_id', caller.sub);
    }
    return query;
  };
  if (params.get('counts') === '1') {
    const [pending, sent, completed] = await Promise.all([
      selectWork('pending', true),
      selectWork('sent', true),
      selectWork('completed', true),
    ]);
    if (pending.error || sent.error || completed.error) return fail('โหลดจำนวนงานไม่สำเร็จ', 500);
    return NextResponse.json(
      {
        pending: pending.count ?? 0,
        sent: sent.count ?? 0,
        completed: completed.count ?? 0,
      },
      { headers }
    );
  }

  const tab = z.enum(['pending', 'sent', 'completed']).safeParse(params.get('tab') ?? 'pending');
  const page = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000)
    .safeParse(params.get('page') ?? '0');
  if (!tab.success || !page.success) return fail('ตัวกรองงานไม่ถูกต้อง', 400);

  const { data, count, error } = await selectWork(tab.data)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(page.data * 20, page.data * 20 + 19);
  if (error) return fail('โหลดงานเอกสารไม่สำเร็จ', 500);
  return NextResponse.json({ items: data ?? [], count: count ?? 0 }, { headers });
}

const AssignmentSchema = z.object({
  documentId: z.uuid(),
  assigneeId: z.uuid(),
  role: z.string().regex(/^[A-Z][A-Z0-9_]{0,39}$/),
  dueDate: z.iso.date().optional(),
  sourceWorkId: z.uuid().optional(),
});

const ReadyForwardSchema = z.discriminatedUnion('recipientType', [
  z.object({
    documentId: z.uuid(),
    recipientType: z.literal('person'),
    recipientId: z.uuid(),
    mode: z.enum(['forward', 'acknowledge']),
    purpose: z.string().trim().min(1).max(1000),
  }),
  z.object({
    documentId: z.uuid(),
    recipientType: z.literal('department'),
    recipientId: z.uuid(),
    mode: z.literal('forward'),
    purpose: z.string().trim().min(1).max(1000),
  }),
]);

async function forwardReadyDocument(
  caller: NonNullable<Awaited<ReturnType<typeof authorize>>>,
  body: unknown
) {
  const parsed = ReadyForwardSchema.safeParse(body);
  if (!parsed.success) return fail('กรุณาตรวจผู้รับและวัตถุประสงค์การส่งต่อ', 400);

  const { documentId, recipientType, recipientId, mode, purpose } = parsed.data;
  if (recipientType === 'person') {
    const { data: person, error } = await supabaseAdmin
      .from('app_users')
      .select('role')
      .eq('id', recipientId)
      .eq('school_id', caller.schoolId)
      .eq('is_active', true)
      .in('role', ['teacher', 'school_admin'])
      .maybeSingle();
    if (error) return fail('ตรวจสอบผู้รับหนังสือไม่สำเร็จ', 500);
    if (!person || !(await canViewViaPermission({ ...caller, sub: recipientId, role: person.role }, 'documents.access'))) {
      return fail('ผู้รับยังไม่มีสิทธิ์เข้าถึงงานเอกสาร', 400);
    }
  }

  const { data, error } = await supabaseAdmin.rpc('forward_ready_school_document', {
    target_school: caller.schoolId,
    target_document: documentId,
    sender: caller.sub,
    recipient: recipientType === 'person' ? recipientId : null,
    department: recipientType === 'department' ? recipientId : null,
    mode,
    instruction: purpose,
  });
  if (error?.code === 'PGRST202') return fail('ระบบส่งต่อหนังสือยังไม่พร้อม', 503);
  if (error?.code === '23514') return fail('หนังสือจัดเก็บแล้ว', 409);
  if (error) return fail('ส่งต่อหนังสือไม่สำเร็จ', 500);
  if (!data) return fail('เอกสารไม่พร้อมส่งต่อ ผู้รับไม่พร้อม หรือมีงานส่งต่อรอดำเนินการอยู่', 409);
  return NextResponse.json({ id: data }, { status: 201, headers });
}

export async function POST(request: Request) {
  const caller = await authorize(request);
  if (!caller) return fail('ไม่มีสิทธิ์มอบหมายงานเอกสาร', 403);
  const body = await request.json().catch(() => null);
  if (body?.action === 'archive-ready') {
    const parsed = z.object({
      documentId: z.uuid(),
      location: DocumentArchiveLocationSchema,
    }).safeParse(body);
    if (!parsed.success) return fail('กรุณาตรวจข้อมูลสถานที่จัดเก็บ', 400);
    const { data, error } = await supabaseAdmin.rpc('archive_forwarded_school_document', {
      target_school: caller.schoolId,
      target_document: parsed.data.documentId,
      owner_id: caller.sub,
      location: parsed.data.location,
    });
    if (error) return fail('จัดเก็บหนังสือไม่สำเร็จ', 500);
    if (!data) return fail('หนังสือจัดเก็บแล้ว หรือยังมีงานส่งต่อที่ดำเนินการไม่เสร็จ', 409);
    return NextResponse.json({ location: data }, { headers });
  }
  if (body?.action === 'forward-ready') return forwardReadyDocument(caller, body);
  const input = AssignmentSchema.safeParse(body);
  if (!input.success) return fail('กรุณาตรวจข้อมูลมอบหมายงาน', 400);
  const { documentId, assigneeId, role, dueDate, sourceWorkId } = input.data;
  if (sourceWorkId) {
    const { data: source, error: sourceError } = await supabaseAdmin
      .from('school_document_work')
      .select('role_code')
      .eq('school_id', caller.schoolId)
      .eq('id', sourceWorkId)
      .eq('document_id', documentId)
      .eq('assignee_id', caller.sub)
      .is('completed_at', null)
      .maybeSingle();
    if (sourceError) return fail('ตรวจสอบงานต้นทางไม่สำเร็จ', 500);
    if (!source) return fail('ไม่พบงานที่คุณสามารถส่งต่อได้', 404);
    if (getDocumentProposalAction(source.role_code)) {
      return fail('กรุณาบันทึกผลตามประเภทการเสนอหนังสือ', 403);
    }
    if (ACKNOWLEDGMENT_ONLY_ROLES.includes(source.role_code)) {
      return fail('งานนี้มีสิทธิ์รับทราบเท่านั้น', 403);
    }
  }

  const documentQuery = supabaseAdmin
    .from('school_user_documents')
    .select('id, status, content')
    .eq('id', documentId)
    .eq('school_id', caller.schoolId)
    .not('status', 'in', '(reserved,cancelled)');
  if (sourceWorkId) documentQuery.eq('status', 'submitted');
  else documentQuery.eq('created_by', caller.sub);
  const [document, person, duty] = await Promise.all([
    documentQuery.maybeSingle(),
    supabaseAdmin
      .from('app_users')
      .select('name_prefix, first_name, last_name, role')
      .eq('id', assigneeId)
      .eq('school_id', caller.schoolId)
      .in('role', ['teacher', 'school_admin'])
      .eq('is_active', true)
      .maybeSingle(),
    supabaseAdmin
      .from('school_document_signature_roles')
      .select('name')
      .eq('school_id', caller.schoolId)
      .eq('code', role)
      .eq('is_active', true)
      .maybeSingle(),
  ]);
  if (document.error || person.error || duty.error)
    return fail('ตรวจสอบข้อมูลมอบหมายไม่สำเร็จ', 500);
  if (!document.data || !person.data || !duty.data)
    return fail('ไม่พบเอกสาร ผู้รับ หรือหน้าที่ที่ระบุ', 404);

  if (role.startsWith('WORKFLOW_')) return fail('หน้าที่นี้จัดสรรโดยระบบ', 400);
  if (role === 'APPROVER' && document.data.status !== 'submitted') {
    return fail('กรุณาส่งเอกสารดำเนินการก่อนมอบหมายให้อนุมัติ', 409);
  }
  if (role === 'SIGNATORY') {
    if (document.data.status !== 'submitted') {
      return fail('กรุณาส่งเอกสารดำเนินการก่อนมอบหมายให้ลงนาม', 409);
    }
    const signatures = readDocumentElectronicSignatures(
      document.data.content?.electronicSignatures
    );
    const hasSlot = documentSignatureBlocks(document.data.content?.bodyHtml).blocks.some(
      ({ key }) => key.split(':')[1] === assigneeId && !signatures[key]
    );
    if (!hasSlot) return fail('ไม่พบบล็อกที่รอลงนามของผู้รับคนนี้', 400);
  }

  if (
    !(await canViewViaPermission(
      { ...caller, role: person.data.role, sub: assigneeId },
      'documents.access'
    ))
  ) {
    return fail('ผู้รับยังไม่มีสิทธิ์เข้าถึงงานเอกสาร', 400);
  }
  const { name_prefix, first_name, last_name } = person.data;
  const assigneeName = [name_prefix, first_name, last_name].filter(Boolean).join(' ') || assigneeId;
  const assignment = sourceWorkId
    ? await supabaseAdmin.rpc('forward_document_work', {
        target_school: caller.schoolId,
        source_work: sourceWorkId,
        sender: caller.sub,
        recipient: assigneeId,
        recipient_name: assigneeName,
        target_role: role,
        target_role_name: duty.data.name,
        target_due_date: dueDate ?? null,
      })
    : await supabaseAdmin.from('school_document_work').insert({
        school_id: caller.schoolId,
        document_id: documentId,
        sender_id: caller.sub,
        assignee_id: assigneeId,
        assignee_name: assigneeName,
        role_code: role,
        role_name: duty.data.name,
        due_date: dueDate,
      });
  const { error } = assignment;
  if (sourceWorkId && !error && assignment.data !== true)
    return fail('งานต้นทางเปลี่ยนสถานะแล้ว', 409);
  if (error?.code === '23505') return fail('งานนี้ยังรอดำเนินการอยู่', 409);
  if (error?.code === '23514') {
    if (error.message === 'Document has finished signing') {
      return fail('เอกสารลงนามครบและเข้าสู่ขั้นตอนออกเลขแล้ว', 409);
    }
    return fail(
      error.message === 'Document is waiting for numbering'
        ? 'เอกสารรอออกเลขหนังสือก่อนมอบหมายงานลงนามหรืออนุมัติ'
        : 'เอกสารเข้าสู่ขั้นตอนหลังอนุมัติแล้ว',
      409
    );
  }
  if (error) return fail('มอบหมายงานไม่สำเร็จ', 500);
  return NextResponse.json({ success: true }, { status: 201, headers });
}

const DirectiveLineFormatSchema = z.object({
  alignment: z.enum(DIRECTIVE_ALIGNMENTS).optional(),
  fontSize: z.number().refine(isDirectiveFontSize).optional(),
  formatting: z.object({
    fontFamily: z.enum(DOCUMENT_FONT_FAMILIES).optional(),
    fontWeight: z.number().refine((weight) => Object.hasOwn(DOCUMENT_FONT_WEIGHTS, weight)).optional(),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    underline: z.boolean().optional(),
    strike: z.boolean().optional(),
    color: z.string().refine(isDirectiveColor).nullish(),
    backgroundColor: z.string().refine(isDirectiveColor).nullish(),
    transform: z.enum(DIRECTIVE_TEXT_TRANSFORMS).optional(),
    link: z.string().trim().refine(isDocumentLink).optional(),
  }).optional(),
});

const DirectiveStepSchema = z.object({
  id: z.uuid(),
  directiveTypeId: z.uuid(),
  assigneeIds: z.array(z.uuid()).min(1).max(100).refine((ids) => new Set(ids).size === ids.length),
  addressee: z.string().trim().max(MAX_DOCUMENT_DIRECTIVE_ADDRESSEE_LENGTH),
  details: z.string().trim().max(MAX_DOCUMENT_DIRECTIVE_DETAILS_LENGTH),
  signatureImage: z.string().max(DOCUMENT_SIGNATURE_MAX_DATA_LENGTH)
    .refine((image) => Boolean(readElectronicSignatureImage(image) && readDocumentImageSource(image))).optional(),
  signatureDate: z.iso.date().optional(),
  blockDate: z.iso.date().optional(),
  blockTextHtml: DirectiveBlockTextSchema.optional(),
  signatureCaptionHtml: DirectiveBlockTextSchema.optional(),
  ...DirectiveLineFormatSchema.shape,
  lineFormats: z.record(z.string().refine(readDirectiveLine), DirectiveLineFormatSchema).optional(),
  lineText: z
    .record(z.string().refine(readDirectiveLine), z.string().trim().min(1).max(2000).regex(/^[^\r\n]+$/))
    .refine((lines) => Object.values(lines).reduce((length, value) => length + value.length, 0) <= DOCUMENT_BODY_HTML_LIMIT)
    .optional(),
  position: z.string().refine((value) => Boolean(readDocumentSignaturePosition(value))).optional(),
}).refine(({ signatureImage, signatureDate }) => Boolean(signatureImage) === Boolean(signatureDate));

const CompletionSchema = z.object({
  id: z.uuid(),
  result: z.enum(['done', 'approved', 'rejected', 'returned']),
  note: z.string().trim().max(2000),
  directives: z.object({
    revision: z.iso.datetime({ offset: true }),
    steps: z.array(DirectiveStepSchema).min(1).max(MAX_DOCUMENT_DIRECTIVE_STEPS)
      .refine((steps) => new Set(steps.map(({ id }) => id)).size === steps.length),
  }).optional(),
  signature: z
    .object({
      slot: z.string().max(80),
      revision: z.iso.datetime({ offset: true }),
      image: z.string().max(DOCUMENT_SIGNATURE_MAX_DATA_LENGTH),
    })
    .optional(),
});

async function confirmDirectives(
  caller: NonNullable<Awaited<ReturnType<typeof authorize>>>,
  { id, directives, result, note, signature }: z.infer<typeof CompletionSchema>,
  document: { content: { bodyHtml?: string; body: string }; incoming_registration: unknown },
  senderName: string
) {
  if (!directives) return fail('ไม่พบการเกษียนที่แทรกในหนังสือ', 400);
  const { steps, revision } = directives;
  if (steps.some((step) => (step.blockTextHtml !== undefined || step.signatureCaptionHtml !== undefined) && (!step.position || !document.incoming_registration))) {
    return fail('แก้ข้อความบน PDF ได้เฉพาะบล็อกเกษียนของหนังสือรับที่จัดวางแล้ว', 400);
  }
  const personIds = [...new Set(steps.flatMap(({ assigneeIds }) => assigneeIds))];
  if (personIds.length > 100) return fail('เลือกผู้รับได้สูงสุด 100 คนต่อการยืนยัน', 400);
  const typeIds = [...new Set(steps.map(({ directiveTypeId }) => directiveTypeId))];
  const [types, people] = await Promise.all([
    supabaseAdmin.from('school_document_directive_types').select('id, name')
      .eq('school_id', caller.schoolId).in('id', typeIds).eq('is_active', true),
    supabaseAdmin.from('app_users').select('id, name_prefix, first_name, last_name, role')
      .eq('school_id', caller.schoolId).in('id', personIds)
      .in('role', ['teacher', 'school_admin']).eq('is_active', true),
  ]);
  if (types.error || people.error) return fail('ตรวจสอบข้อมูลการเกษียนไม่สำเร็จ', 500);
  if (types.data.length !== typeIds.length || people.data.length !== personIds.length) {
    return fail('ประเภทการเกษียนหรือผู้รับบางคนไม่พร้อมใช้งาน', 400);
  }
  const permissions = await Promise.all(people.data.map(({ id: sub, role }) =>
    canViewViaPermission({ ...caller, sub, role }, 'documents.access')
  ));
  if (permissions.some((allowed) => !allowed)) {
    return fail('ผู้รับบางคนยังไม่มีสิทธิ์เข้าถึงงานเอกสาร', 400);
  }
  const names = new Map(people.data.map(({ id: personId, name_prefix, first_name, last_name }) =>
    [personId, [name_prefix, first_name, last_name].filter(Boolean).join(' ') || personId]
  ));
  const typesById = new Map(types.data.map(({ id: typeId, name }) => [typeId, name]));
  const blocks: string[] = [];
  const groups = steps.map((step) => {
    const name = typesById.get(step.directiveTypeId)!;
    const recipients = step.assigneeIds.map((personId) => ({ id: personId, name: names.get(personId)! }));
    const block = {
      ...step,
      name,
      assignee: recipients.map((person) => person.name).join(', '),
      signedByName: step.signatureImage ? senderName.trim().slice(0, 200) : undefined,
      blockTextIncludesAssignee: Boolean(step.blockTextHtml),
    };
    blocks.push(
      step.blockTextHtml || step.signatureCaptionHtml !== undefined
        ? positionedIncomingDirectiveHtml(block)
        : documentDirectiveBlockHtml(block)
    );
    return {
      code: `DIRECTIVE_${step.directiveTypeId}`,
      name,
      recipients,
      annotation: [name, step.addressee && `เรียน ${step.addressee}`, step.details].filter(Boolean).join('\n'),
    };
  });
  const renderedBody = appendDocumentDirectiveBlocks(document.content, blocks);
  if (renderedBody.length > DOCUMENT_BODY_HTML_LIMIT) {
    return fail('เนื้อหาและลายเซ็นเกินขนาดที่เอกสารรองรับ', 400);
  }
  const { data, error } = await supabaseAdmin.rpc('confirm_document_work_directives', {
    target_school: caller.schoolId,
    target_work: id,
    sender: caller.sub,
    expected_revision: revision,
    rendered_body: renderedBody,
    directives: groups,
    work_result: signature ? 'done' : result,
    work_note: signature ? '' : note,
    signature_slot: signature?.slot ?? null,
    signature_image: signature?.image ?? null,
  });
  if (error?.code === '23505') return fail('ผู้รับบางคนมีงานประเภทนี้ที่ยังดำเนินการอยู่', 409);
  if (error?.code === '23514' || (!error && !data)) return fail('สถานะเอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
  if (error) return fail('บันทึกการเกษียนและส่งงานไม่สำเร็จ', 500);
  return NextResponse.json({ success: true, completed: true }, { headers });
}

export async function PATCH(request: Request) {
  const caller = await authorize(request);
  if (!caller) return fail('ไม่มีสิทธิ์บันทึกผลงาน', 403);
  const body = await request.json().catch(() => null);
  if (body?.action === 'annotate') {
    const input = z
      .object({ id: z.uuid(), note: z.string().trim().min(1).max(2000) })
      .safeParse(body);
    if (!input.success) return fail('กรุณาระบุข้อความเกษียนไม่เกิน 2,000 ตัวอักษร', 400);
    const { data: task, error: taskError } = await supabaseAdmin
      .from('school_document_work')
      .select('role_code')
      .eq('id', input.data.id)
      .eq('school_id', caller.schoolId)
      .eq('assignee_id', caller.sub)
      .maybeSingle();
    if (taskError) return fail('ตรวจสอบสิทธิ์เกษียนไม่สำเร็จ', 500);
    if (!task || ACKNOWLEDGMENT_ONLY_ROLES.includes(task.role_code)) {
      return fail('ไม่มีสิทธิ์เกษียนงานนี้', 403);
    }
    const action = getDocumentProposalAction(task.role_code);
    if (action && action !== DOCUMENT_PROPOSAL_ACTIONS.instruct && action !== DOCUMENT_PROPOSAL_ACTIONS.approve) {
      return fail('งานนี้ไม่มีสิทธิ์เกษียนหนังสือ', 403);
    }
    const { data, error } = await supabaseAdmin.rpc('annotate_document_work', {
      target_school: caller.schoolId,
      target_work: input.data.id,
      author: caller.sub,
      annotation: input.data.note,
    });
    if (error) return fail('บันทึกการเกษียนไม่สำเร็จ', 500);
    if (!data) return fail('สถานะงานเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
    return NextResponse.json({ success: true }, { headers });
  }
  const input = CompletionSchema.safeParse(body);
  if (!input.success) return fail('กรุณาตรวจข้อมูลผลดำเนินการ', 400);
  const { id, result, note, signature, directives } = input.data;
  const queues = await workQueues(caller);
  if (!queues) return fail('ตรวจสอบคิวงานไม่สำเร็จ', 500);
  const { data: task, error: taskError } = await supabaseAdmin
    .from('school_document_work')
    .select('role_code, assignee_id, assignee_name, sender_id, document_id, completed_at, document:school_user_documents!inner(id)')
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .or(queues.filter)
    .eq('document.school_id', caller.schoolId)
    .not('document.status', 'in', '(reserved,cancelled)')
    .maybeSingle();
  if (taskError) return fail('ตรวจสอบงานไม่สำเร็จ', 500);
  if (!task) return fail('ไม่พบงานที่รอดำเนินการ', 404);
  if (task.role_code === 'CONTACT_GROUP_NOTICE' && !directives) {
    return fail('หนังสือนี้แจ้งเพื่อทราบและไม่ต้องยืนยันรับทราบ', 400);
  }
  if (task.completed_at) return fail('งานนี้ดำเนินการแล้ว', 409);
  if (directives && ACKNOWLEDGMENT_ONLY_ROLES.includes(task.role_code)) {
    return fail('งานนี้มีสิทธิ์รับทราบเท่านั้น', 403);
  }
  const proposalAction = getDocumentProposalAction(task.role_code);
  const supportsReturn =
    task.role_code === 'INCOMING_REVIEW' ||
    proposalAction === DOCUMENT_PROPOSAL_ACTIONS.verify ||
    proposalAction === DOCUMENT_PROPOSAL_ACTIONS.instruct;
  if (proposalAction) {
    const isApproval = proposalAction === DOCUMENT_PROPOSAL_ACTIONS.approve;
    const validResult =
      (isApproval && (result === 'approved' || result === 'rejected')) ||
      (!isApproval && (result === 'done' || (result === 'returned' && supportsReturn)));
    const canSubmitDirectives =
      proposalAction === DOCUMENT_PROPOSAL_ACTIONS.instruct || (isApproval && result === 'approved');
    if (!validResult || (directives && !canSubmitDirectives)) {
      return fail('ผลดำเนินการไม่ตรงกับประเภทการเสนอหนังสือ', 400);
    }
    if (
      !note &&
      (result === 'rejected' ||
        proposalAction === DOCUMENT_PROPOSAL_ACTIONS.comment ||
        (result === 'done' && proposalAction === DOCUMENT_PROPOSAL_ACTIONS.instruct && !directives))
    ) {
      return fail('กรุณาระบุข้อความก่อนบันทึกผลการเสนอหนังสือ', 400);
    }
  }
  if (proposalAction === DOCUMENT_PROPOSAL_ACTIONS.approve && result === 'approved') {
    if (task.assignee_id !== caller.sub) return fail('ไม่มีสิทธิ์อนุมัติหนังสือฉบับนี้', 403);
    const { data: document, error } = await supabaseAdmin
      .from('school_user_documents')
      .select('content, updated_at, incoming_registration')
      .eq('school_id', caller.schoolId)
      .eq('id', task.document_id)
      .eq('status', 'submitted')
      .maybeSingle();
    if (error) return fail('โหลดเอกสารไม่สำเร็จ', 500);
    if (!document?.content) return fail('เอกสารนี้ไม่อยู่ระหว่างเสนออนุมัติ', 409);

    const slot = document.incoming_registration ? undefined : getProposalApprovalSignatureSlot(document.content, caller.sub);
    if (slot) {
      if (!signature || signature.slot !== slot.key) {
        return fail('กรุณาลงชื่อในบล็อกเสนอหนังสือก่อนอนุมัติ', 400);
      }
      if (signature.revision !== document.updated_at || (directives && directives.revision !== signature.revision)) {
        return fail('เอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนลงชื่อและอนุมัติ', 409);
      }
      const image = readDrawnDocumentSignature(signature.image);
      const renderedBody = image && insertProposalApprovalSignature(document.content.bodyHtml, slot.index, image);
      if (!renderedBody) return fail('ลายเซ็นหรือช่องลงชื่อไม่ถูกต้อง', 400);
      if (renderedBody.length > DOCUMENT_BODY_HTML_LIMIT) {
        return fail('เนื้อหาและลายเซ็นเกินขนาดที่เอกสารรองรับ', 400);
      }
      if (directives) {
        return confirmDirectives(
          caller,
          { ...input.data, signature: undefined },
          { ...document, content: { ...document.content, bodyHtml: renderedBody } },
          task.assignee_name
        );
      }
      const { data: completed, error: completeError } = await supabaseAdmin.rpc(
        'confirm_document_work_directives',
        {
          target_school: caller.schoolId,
          target_work: id,
          sender: caller.sub,
          expected_revision: signature.revision,
          rendered_body: renderedBody,
          directives: [],
          work_result: 'approved',
          work_note: note,
          signature_slot: null,
          signature_image: null,
        }
      );
      if (completeError?.code === '23514' || (!completeError && !completed)) {
        return fail('เอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนอนุมัติ', 409);
      }
      if (completeError) return fail('บันทึกลายเซ็นและผลอนุมัติไม่สำเร็จ', 500);
      return NextResponse.json({ success: true, completed: true }, { headers });
    }
  }
  if (task.role_code === 'SIGNATORY' && result === 'rejected') {
    if (task.assignee_id !== caller.sub) return fail('ไม่มีสิทธิ์ปฏิเสธลงนามงานนี้', 403);
    if (!note || signature || directives) return fail('กรุณาระบุเหตุผลที่ปฏิเสธลงนาม', 400);

    const { data, error } = await supabaseAdmin.rpc('reject_document_signature_work', {
      target_school: caller.schoolId,
      target_work: id,
      signer: caller.sub,
      rejection_reason: note,
    });
    if (error?.code === 'PGRST202') return fail('ระบบบันทึกผลปฏิเสธลงนามยังไม่พร้อม', 503);
    if (error) return fail('บันทึกผลปฏิเสธลงนามไม่สำเร็จ', 500);
    if (!data) return fail('สถานะงานเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
    return NextResponse.json({ success: true }, { headers });
  }
  if (task.role_code === 'SIGNATORY') {
    if (!signature) return fail('กรุณาลงลายเซ็นก่อนยืนยัน', 400);
    const image = readDrawnDocumentSignature(signature.image);
    if (!image) return fail('รูปแบบลายเซ็นไม่ถูกต้อง', 400);

    const { data: document, error: documentError } = await supabaseAdmin
      .from('school_user_documents')
      .select('content, updated_at, status, incoming_registration')
      .eq('id', task.document_id)
      .eq('school_id', caller.schoolId)
      .maybeSingle();
    if (documentError) return fail('โหลดเอกสารไม่สำเร็จ', 500);
    if (
      !document ||
      document.status !== 'submitted' ||
      document.updated_at !== signature.revision
    ) {
      return fail('เอกสารเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่ก่อนลงนาม', 409);
    }
    const signatures = readDocumentElectronicSignatures(document.content?.electronicSignatures);
    const slots = documentSignatureBlocks(document.content?.bodyHtml).blocks.filter(
      ({ key }) => key.split(':')[1] === caller.sub && !signatures[key]
    );
    if (slots.filter(({ key }) => key === signature.slot).length !== 1) {
      return fail('ไม่พบบล็อกที่รอลงนามของคุณ', 403);
    }
    if (directives) {
      if (slots.length !== 1 || directives.revision !== signature.revision || !document.content) {
        return fail('กรุณาแทรกการเกษียนและตรวจเอกสารก่อนยืนยันลายเซ็นสุดท้าย', 409);
      }
      return confirmDirectives(caller, input.data, document, task.assignee_name);
    }
    const { data: signed, error: signError } = await supabaseAdmin.rpc('sign_document_work_slot', {
      target_school: caller.schoolId,
      target_work: id,
      signer: caller.sub,
      expected_updated_at: signature.revision,
      slot_key: signature.slot,
      signature_image: image,
      completes_work: slots.length === 1,
    });
    if (signError) return fail('บันทึกลายเซ็นไม่สำเร็จ', 500);
    if (!signed) return fail('สถานะงานเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
    return NextResponse.json({ success: true, completed: slots.length === 1 }, { headers });
  }
  if (signature) return fail('งานนี้ไม่มีสิทธิ์ลงลายเซ็น', 403);
  if (supportsReturn && result === 'returned') {
    if (task.assignee_id !== caller.sub) return fail('ไม่มีสิทธิ์ส่งคืนงานนี้', 403);
    if (!note || directives) return fail('กรุณาระบุเหตุผลที่ไม่รับพิจารณา', 400);
    if (!task.sender_id) return fail('ไม่พบผู้ส่งหนังสือสำหรับส่งคืน', 409);

    const [document, sender] = await Promise.all([
      supabaseAdmin
        .from('school_user_documents')
        .select('content, updated_at, incoming_registration')
        .eq('id', task.document_id)
        .eq('school_id', caller.schoolId)
        .eq('status', 'submitted')
        .maybeSingle(),
      supabaseAdmin
        .from('app_users')
        .select('id, name_prefix, first_name, last_name, role')
        .eq('id', task.sender_id)
        .eq('school_id', caller.schoolId)
        .eq('is_active', true)
        .in('role', ['teacher', 'school_admin'])
        .maybeSingle(),
    ]);
    if (document.error || sender.error) return fail('ตรวจสอบข้อมูลส่งคืนไม่สำเร็จ', 500);
    if (
      !document.data?.content ||
      (!document.data.incoming_registration && document.data.content.selfSignBeforeSubmit !== true && !proposalAction)
    ) {
      return fail('หนังสือฉบับนี้ส่งคืนไม่ได้แล้ว', 409);
    }
    if (
      !sender.data ||
      !(await canViewViaPermission(
        { ...caller, sub: sender.data.id, role: sender.data.role },
        'documents.access'
      ))
    ) {
      return fail('ผู้ส่งหนังสือไม่พร้อมรับงานคืน', 409);
    }

    const recipientName =
      [sender.data.name_prefix, sender.data.first_name, sender.data.last_name]
        .filter(Boolean)
        .join(' ') || 'ผู้ส่งหนังสือ';
    const { data, error } = await supabaseAdmin.rpc('confirm_document_work_directives', {
      target_school: caller.schoolId,
      target_work: id,
      sender: caller.sub,
      expected_revision: document.data.updated_at,
      rendered_body: appendDocumentDirectiveBlocks(document.data.content, []),
      directives: [{
        code: `INCOMING_REVIEW_RETURN_${id}`,
        name: 'ส่งคืนจากการพิจารณา',
        recipients: [{ id: sender.data.id, name: recipientName }],
        annotation: note,
      }],
      work_result: 'returned',
      work_note: note,
      signature_slot: null,
      signature_image: null,
    });
    if (['23505', '23514'].includes(error?.code ?? '') || (!error && !data)) {
      return fail('สถานะงานเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
    }
    if (error) return fail('ส่งหนังสือคืนไม่สำเร็จ', 500);
    return NextResponse.json({ success: true }, { headers });
  }
  if (!proposalAction && (task.role_code === 'APPROVER') === (result === 'done')) {
    return fail('ผลดำเนินการไม่ตรงกับหน้าที่', 400);
  }
  if (directives) {
    if (task.assignee_id !== caller.sub) return fail('ไม่มีสิทธิ์เกษียนหนังสือฉบับนี้', 403);
    const { data: document, error } = await supabaseAdmin
      .from('school_user_documents')
      .select('content, updated_at, incoming_registration')
      .eq('id', task.document_id)
      .eq('school_id', caller.schoolId)
      .eq('status', 'submitted')
      .maybeSingle();
    if (error) return fail('โหลดเอกสารไม่สำเร็จ', 500);
    if (!document?.content || document.updated_at !== directives.revision) {
      return fail('เอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนยืนยัน', 409);
    }
    return confirmDirectives(caller, input.data, document, task.assignee_name);
  }
  let claim: { assignee_id: string; assignee_name: string } | undefined;
  if (task.assignee_id === null) {
    const { data: person } = await supabaseAdmin
      .from('app_users')
      .select('first_name, last_name')
      .eq('id', caller.sub)
      .eq('school_id', caller.schoolId)
      .maybeSingle();
    if (!person) return fail('ไม่พบผู้ดำเนินการ', 403);
    claim = {
      assignee_id: caller.sub,
      assignee_name: [person.first_name, person.last_name].filter(Boolean).join(' ') || caller.sub,
    };
  }
  const { data, error } = await supabaseAdmin
    .from('school_document_work')
    .update({ ...claim, result, ...(note && { note }), completed_at: new Date().toISOString() })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .or(queues.filter)
    .is('completed_at', null)
    .select('id')
    .maybeSingle();
  if (error?.code === '23503') return fail('ไม่พบหน่วยงานเจ้าของเรื่องสำหรับออกเลข', 409);
  if (error?.code === '23514') return fail('สถานะเอกสารเปลี่ยนแล้ว กรุณาโหลดใหม่', 409);
  if (error) return fail('บันทึกผลงานไม่สำเร็จ', 500);
  if (!data) return fail('งานนี้ดำเนินการแล้ว', 409);
  return NextResponse.json({ success: true }, { headers });
}
