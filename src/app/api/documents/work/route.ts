import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { decodeSignatureDataUrl } from 'src/lib/signature-image';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import {
  documentSignatureBlocks,
  readElectronicSignatureImage,
  readDocumentElectronicSignatures,
  DOCUMENT_SIGNATURE_MAX_DATA_LENGTH,
} from 'src/lib/document-electronic-signatures';

import {
  incomingDocumentPath,
  documentAttachmentPath,
  INCOMING_DOCUMENT_BUCKET,
  DocumentAttachmentSchema,
} from 'src/sections/documents/incoming-registration-schema';

const headers = { 'Cache-Control': 'private, no-store' };
const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status, headers });

async function authorize(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) return null;
  const { data } = await supabaseAdmin
    .from('app_users')
    .select('id')
    .eq('id', caller.sub)
    .eq('school_id', caller.schoolId)
    .eq('role', caller.role)
    .eq('is_active', true)
    .maybeSingle();
  return data ? { ...caller, schoolId: caller.schoolId } : null;
}

const WORK_FIELDS =
  'id, assignee_id, assignee_name, role_code, role_name, due_date, completed_at, result, note';
const DOCUMENT_FIELDS = 'title, document_number, reference_number:content->>documentNumber';

export async function GET(request: Request) {
  const caller = await authorize(request);
  if (!caller) return fail('ไม่มีสิทธิ์เข้าถึงงานเอกสาร', 403);

  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  if (id !== null) {
    if (!z.uuid().safeParse(id).success) return fail('รหัสงานไม่ถูกต้อง', 400);
    const { data: task, error } = await supabaseAdmin
      .from('school_document_work')
      .select('document_id, role_code, assignee_id, completed_at')
      .eq('school_id', caller.schoolId)
      .eq('id', id)
      .or(`sender_id.eq.${caller.sub},assignee_id.eq.${caller.sub}`)
      .maybeSingle();
    if (error) return fail('โหลดงานไม่สำเร็จ', 500);
    if (!task) return fail('ไม่พบงาน', 404);

    const { data: document, error: documentError } = await supabaseAdmin
      .from('school_user_documents')
      .select(
        'id, created_by, title, purpose, document_number, content, incoming_registration, status, updated_at'
      )
      .eq('school_id', caller.schoolId)
      .eq('id', task.document_id)
      .not('status', 'in', '(reserved,cancelled)')
      .maybeSingle();
    if (documentError) return fail('โหลดเอกสารไม่สำเร็จ', 500);
    if (!document) return fail('ไม่พบเอกสาร', 404);

    const parsedFiles = DocumentAttachmentSchema.array().safeParse(
      document.content?.attachmentFiles
    );
    const files = parsedFiles.data ?? [];
    const original = document.incoming_registration?.documentFile;
    const attachment = params.get('attachment');
    if (attachment !== null) {
      const selected = files.find((file) => file.id === attachment);
      const file = attachment === 'original' ? original : selected;
      if (!file) return fail('ไม่พบไฟล์แนบ', 404);
      const path = selected
        ? documentAttachmentPath(caller.schoolId, document.created_by, document.id, selected.id)
        : incomingDocumentPath(caller.schoolId, document.created_by, document.id);
      const { data: signed, error: storageError } = await supabaseAdmin.storage
        .from(INCOMING_DOCUMENT_BUCKET)
        .createSignedUrl(path, 60, { download: file.name });
      if (storageError) return fail('เปิดไฟล์แนบไม่สำเร็จ', 500);
      return NextResponse.redirect(signed.signedUrl, { headers });
    }
    const signatures = readDocumentElectronicSignatures(document.content?.electronicSignatures);
    const signatureSlots =
      document.status === 'submitted' &&
      task.role_code === 'SIGNATORY' &&
      task.assignee_id === caller.sub &&
      !task.completed_at
        ? documentSignatureBlocks(document.content?.bodyHtml)
            .blocks.map(({ key, index }) => ({ key, index }))
            .filter(({ key }) => key.split(':')[1] === caller.sub && !signatures[key])
        : [];
    return NextResponse.json(
      {
        title: document.title,
        signatures,
        signatureSlots,
        revision: document.updated_at,
        status: document.status,
        number: document.document_number || document.content?.documentNumber,
        body: document.content?.body || document.purpose,
        bodyHtml: document.content?.bodyHtml,
        files: [
          ...(original ? [{ id: 'original', name: original.name }] : []),
          ...files.map(({ id: fileId, name }) => ({ id: fileId, name })),
        ],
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

  const query = supabaseAdmin
    .from('school_document_work')
    .select(`${WORK_FIELDS}, document:school_user_documents!inner(${DOCUMENT_FIELDS})`, {
      count: 'exact',
    })
    .eq('school_id', caller.schoolId)
    .eq('document.school_id', caller.schoolId)
    .not('document.status', 'in', '(reserved,cancelled)');
  if (tab.data === 'completed') {
    query
      .or(`sender_id.eq.${caller.sub},assignee_id.eq.${caller.sub}`)
      .not('completed_at', 'is', null);
  } else {
    query
      .eq(tab.data === 'pending' ? 'assignee_id' : 'sender_id', caller.sub)
      .is('completed_at', null);
  }
  const { data, count, error } = await query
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
});

export async function POST(request: Request) {
  const caller = await authorize(request);
  if (!caller) return fail('ไม่มีสิทธิ์มอบหมายงานเอกสาร', 403);
  const input = AssignmentSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail('กรุณาตรวจข้อมูลมอบหมายงาน', 400);
  const { documentId, assigneeId, role, dueDate } = input.data;
  const [document, person, duty] = await Promise.all([
    supabaseAdmin
      .from('school_user_documents')
      .select('id, status, content')
      .eq('id', documentId)
      .eq('school_id', caller.schoolId)
      .eq('created_by', caller.sub)
      .not('status', 'in', '(reserved,cancelled)')
      .maybeSingle(),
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
  const { error } = await supabaseAdmin.from('school_document_work').insert({
    school_id: caller.schoolId,
    document_id: documentId,
    sender_id: caller.sub,
    assignee_id: assigneeId,
    assignee_name: [name_prefix, first_name, last_name].filter(Boolean).join(' ') || assigneeId,
    role_code: role,
    role_name: duty.data.name,
    due_date: dueDate,
  });
  if (error?.code === '23505') return fail('งานนี้ยังรอดำเนินการอยู่', 409);
  if (error) return fail('มอบหมายงานไม่สำเร็จ', 500);
  return NextResponse.json({ success: true }, { status: 201, headers });
}

const CompletionSchema = z.object({
  id: z.uuid(),
  result: z.enum(['done', 'approved', 'rejected', 'returned']),
  note: z.string().trim().max(2000),
  signature: z
    .object({
      slot: z.string().max(80),
      revision: z.iso.datetime({ offset: true }),
      image: z.string().max(DOCUMENT_SIGNATURE_MAX_DATA_LENGTH),
    })
    .optional(),
});

export async function PATCH(request: Request) {
  const caller = await authorize(request);
  if (!caller) return fail('ไม่มีสิทธิ์บันทึกผลงาน', 403);
  const input = CompletionSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail('กรุณาตรวจข้อมูลผลดำเนินการ', 400);
  const { id, result, note, signature } = input.data;
  const { data: task, error: taskError } = await supabaseAdmin
    .from('school_document_work')
    .select('role_code, document_id, document:school_user_documents!inner(id)')
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .eq('assignee_id', caller.sub)
    .eq('document.school_id', caller.schoolId)
    .not('document.status', 'in', '(reserved,cancelled)')
    .is('completed_at', null)
    .maybeSingle();
  if (taskError) return fail('ตรวจสอบงานไม่สำเร็จ', 500);
  if (!task) return fail('ไม่พบงานที่รอดำเนินการ', 404);
  if (task.role_code === 'SIGNATORY') {
    if (!signature) return fail('กรุณาลงลายเซ็นก่อนยืนยัน', 400);
    const image = readElectronicSignatureImage(signature.image);
    const bytes = image ? decodeSignatureDataUrl(image) : null;
    if (
      !image ||
      !bytes ||
      bytes.length < 24 ||
      bytes.toString('ascii', 12, 16) !== 'IHDR' ||
      bytes.readUInt32BE(16) !== 1000 ||
      bytes.readUInt32BE(20) !== 260
    ) {
      return fail('รูปแบบลายเซ็นไม่ถูกต้อง', 400);
    }

    const { data: document, error: documentError } = await supabaseAdmin
      .from('school_user_documents')
      .select('content, updated_at, status')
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
  if ((task.role_code === 'APPROVER') === (result === 'done')) {
    return fail('ผลดำเนินการไม่ตรงกับหน้าที่', 400);
  }
  const { data, error } = await supabaseAdmin
    .from('school_document_work')
    .update({ result, note: note || null, completed_at: new Date().toISOString() })
    .eq('school_id', caller.schoolId)
    .eq('id', id)
    .eq('assignee_id', caller.sub)
    .is('completed_at', null)
    .select('id')
    .maybeSingle();
  if (error) return fail('บันทึกผลงานไม่สำเร็จ', 500);
  if (!data) return fail('งานนี้ดำเนินการแล้ว', 409);
  return NextResponse.json({ success: true }, { headers });
}
