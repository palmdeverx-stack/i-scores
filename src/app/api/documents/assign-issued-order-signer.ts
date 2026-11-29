import type { AppTokenPayload } from 'src/lib/auth-token';

import { z } from 'zod';
import { NextResponse } from 'next/server';
import { parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { DOCUMENT_BODY_HTML_LIMIT } from 'src/lib/document-image';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import { DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER } from 'src/lib/document-signature-slot';

import { documentSignatureSlotHtml } from 'src/sections/documents/document-content';
import { schoolDocumentPersonName } from 'src/sections/documents/school-document-list';

const inputSchema = z.object({
  personId: z.uuid(),
  role: z.string().regex(/^[A-Z][A-Z0-9_]{0,39}$/),
});

function insertSignerBlock(body: string, block: string) {
  const fragment = parseFragment(body, { sourceCodeLocationInfo: true });
  for (const table of fragment.childNodes) {
    if (!tree.isElementNode(table) || table.tagName !== 'table' || !table.sourceCodeLocation) continue;
    const { startOffset, endOffset } = table.sourceCodeLocation;
    const html = body.slice(startOffset, endOffset);
    if (!html.includes(DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER)) continue;

    const placeholder = /<p(?:\s[^>]*)?>[^<]*(?:<span[^>]*>)?\[ยศและลายมือชื่อ\](?:<\/span>)?<\/p>(?:\s*<p(?:\s[^>]*)?>.*?<\/p>){2}/;
    const next = html.replace(placeholder, () => block);
    if (next !== html) return body.slice(0, startOffset) + next + body.slice(endOffset);
  }
  return `${body}<p></p>${block}`;
}

export async function assignIssuedOrderSigner(
  caller: AppTokenPayload & { schoolId: string },
  id: string,
  input: unknown
) {
  const failure = (message: string, status: number) => NextResponse.json({ message }, { status });
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success || !z.uuid().safeParse(id).success) {
    return failure('กรุณาตรวจข้อมูลผู้ลงนาม', 400);
  }
  const { personId, role } = parsed.data;
  const [document, person, duty] = await Promise.all([
    supabaseAdmin.from('school_user_documents')
      .select('updated_at,content')
      .eq('id', id).eq('school_id', caller.schoolId).eq('created_by', caller.sub)
      .eq('status', 'submitted').not('document_number', 'is', null)
      .eq('pre_approval_numbering_route->>numberingTiming', 'after_proposal')
      .is('approval_route_snapshot', null).maybeSingle(),
    supabaseAdmin.from('app_users')
      .select('name_prefix,first_name,last_name,position_title,role')
      .eq('id', personId).eq('school_id', caller.schoolId).eq('is_active', true)
      .in('role', ['school_admin', 'teacher']).maybeSingle(),
    supabaseAdmin.from('school_document_signature_roles')
      .select('code').eq('school_id', caller.schoolId).eq('code', role)
      .eq('is_active', true).maybeSingle(),
  ]);
  if (document.error || person.error || duty.error) return failure('ตรวจข้อมูลผู้ลงนามไม่สำเร็จ', 500);
  if (!document.data?.content) return failure('เอกสารยังไม่อยู่ในขั้นเพิ่มผู้ลงนาม', 409);
  if (!person.data || !duty.data || !(await canViewViaPermission(
    { ...caller, sub: personId, role: person.data.role }, 'documents.access'
  ))) return failure('ผู้ลงนามหรือหน้าที่ที่เลือกไม่พร้อมใช้งาน', 400);

  const signer = {
    personId,
    role,
    name: schoolDocumentPersonName(person.data) ?? personId,
    position: person.data.position_title?.trim() ?? '',
  };
  const block = documentSignatureSlotHtml(signer, crypto.randomUUID());
  const bodyHtml = insertSignerBlock(document.data.content.bodyHtml ?? '', block);
  if (bodyHtml.length > DOCUMENT_BODY_HTML_LIMIT) return failure('เนื้อหาเอกสารยาวเกินกำหนด', 400);
  const { data, error } = await supabaseAdmin.rpc('assign_issued_order_signatory', {
    target_school: caller.schoolId,
    target_document: id,
    owner_id: caller.sub,
    expected_revision: document.data.updated_at,
    recipient: personId,
    signer,
    rendered_body: bodyHtml,
  });
  if (error && !['23505', '23514'].includes(error.code)) return failure('เพิ่มผู้ลงนามไม่สำเร็จ', 500);
  if (!data) return failure('เพิ่มผู้ลงนามไม่ได้ รายการอาจถูกมอบหมายแล้วหรือสถานะเปลี่ยนไป', 409);
  return NextResponse.json({ signer, bodyHtml });
}
