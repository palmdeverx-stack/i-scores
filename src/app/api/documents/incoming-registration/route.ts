import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

import { templateDocumentContent } from 'src/sections/documents/document-content';
import { getSchoolDocumentTemplate } from 'src/sections/documents/document-catalog';
import {
  incomingDocumentPath,
  INCOMING_DOCUMENT_BUCKET,
  IncomingRegistrationSchema,
  INCOMING_DOCUMENT_MAX_BYTES,
} from 'src/sections/documents/incoming-registration-schema';

import { resolveDocumentType } from '../resolve-document-type';

async function authorize(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) return null;
  return { ...caller, schoolId: caller.schoolId };
}

function invalid(message: string, status = 400) {
  return NextResponse.json({ message }, { status });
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
  const parsed = IncomingRegistrationSchema.safeParse(body);
  const id = z.uuid().safeParse(form?.get('id'));
  if (!parsed.success || !id.success) return invalid('กรุณาตรวจข้อมูลลงทะเบียนหนังสือรับ');

  const existing = await supabaseAdmin
    .from('school_user_documents')
    .select('id, incoming_registration')
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('id', id.data)
    .maybeSingle();
  if (existing.error) return invalid('ตรวจสอบทะเบียนรับไม่สำเร็จ', 500);
  if (existing.data) {
    return existing.data.incoming_registration?.registrationNumber ===
      parsed.data.registrationNumber
      ? NextResponse.json({ id: existing.data.id })
      : invalid('คำขอลงทะเบียนนี้ถูกใช้แล้ว', 409);
  }

  const file = form?.get('documentFile');
  let bytes: Buffer | undefined;
  if (file !== null && file !== undefined) {
    if (!(file instanceof File) || !file.size || file.size > INCOMING_DOCUMENT_MAX_BYTES) {
      return invalid('ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 4 MB');
    }
    bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesFileType(bytes, file.type)) return invalid('รองรับไฟล์ต้นฉบับ PDF, JPG หรือ PNG');
  }

  const registration = parsed.data;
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
    body: registration.description,
    sections: [],
  };
  const invalidReference = await resolveDocumentType(content, caller.schoolId);
  if (invalidReference) return invalidReference;

  const storage = supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET);
  const path = incomingDocumentPath(caller.schoolId, caller.sub, id.data);
  if (bytes && file instanceof File) {
    const { error } = await storage.upload(path, bytes, { contentType: file.type, upsert: false });
    if (error) return invalid('อัปโหลดไฟล์ต้นฉบับไม่สำเร็จ', 500);
  }

  const { error } = await supabaseAdmin.from('school_user_documents').insert({
    id: id.data,
    school_id: caller.schoolId,
    created_by: caller.sub,
    template_slug: template.slug,
    title: registration.subject,
    purpose: registration.description.slice(0, 1000) || null,
    content,
    status: 'draft',
    incoming_registration: {
      ...registration,
      senderOrganizationName: content.externalOrganizationName,
      documentTypeName: content.documentTypeName,
      registeredBy: caller.sub,
      registeredByName,
      ...(file instanceof File && { documentFile: { name: file.name, size: file.size } }),
    },
  });

  if (error) {
    if (bytes) await storage.remove([path]);
    return error.code === '23505'
      ? invalid('เลขทะเบียนรับนี้ถูกใช้แล้ว', 409)
      : invalid('บันทึกหนังสือรับไม่สำเร็จ', 500);
  }

  return NextResponse.json({ id: id.data }, { status: 201 });
}

export async function GET(request: Request) {
  const caller = await authorize(request);
  if (!caller) return invalid('ไม่มีสิทธิ์ดูไฟล์ต้นฉบับ', 403);
  const params = new URL(request.url).searchParams;
  const rawId = params.get('id');
  if (rawId === null) {
    const { data, error } = await supabaseAdmin
      .from('school_user_documents')
      .select(
        'id, school_id, created_by, template_slug, title, purpose, content, incoming_registration, outgoing_registration, document_number, document_sequence, planned_date, reserved_at, status, submitted_at, completed_at, created_at, updated_at'
      )
      .eq('school_id', caller.schoolId)
      .eq('created_by', caller.sub)
      .order('updated_at', { ascending: false });
    if (error) return invalid('โหลดรายการหนังสือไม่สำเร็จ', 500);
    return NextResponse.json(
      { documents: data ?? [] },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return invalid('รหัสเอกสารไม่ถูกต้อง');
  const { data, error } = await supabaseAdmin
    .from('school_user_documents')
    .select('incoming_registration')
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('id', id.data)
    .maybeSingle();
  if (error) return invalid('อ่านข้อมูลหนังสือรับไม่สำเร็จ', 500);
  if (!data?.incoming_registration) return invalid('ไม่พบทะเบียนหนังสือรับ', 404);
  if (params.get('download') !== '1') {
    return NextResponse.json(
      { registration: data.incoming_registration },
      {
        headers: { 'Cache-Control': 'private, no-store' },
      }
    );
  }

  const fileName = data?.incoming_registration?.documentFile?.name;
  if (!fileName) return invalid('ไม่พบไฟล์ต้นฉบับ', 404);
  const signed = await supabaseAdmin.storage
    .from(INCOMING_DOCUMENT_BUCKET)
    .createSignedUrl(incomingDocumentPath(caller.schoolId, caller.sub, id.data), 60, {
      download: fileName,
    });
  if (signed.error) return invalid('เปิดไฟล์ต้นฉบับไม่สำเร็จ', 500);
  return NextResponse.redirect(signed.data.signedUrl, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
