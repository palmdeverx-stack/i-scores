import { z } from 'zod';
import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import { sameSsoOrigin, matchesSsoRequestUrl } from 'src/lib/marketplace-sso-crypto';
import { getMarketplaceDocumentToken, verifyMarketplaceDocumentToken } from 'src/lib/auth-token';
import {
  getFreeDocument,
  freeDocumentIdSchema,
  FREE_DOCUMENT_FIELDS,
  readFreeDocumentOwner,
  PRIVATE_NO_STORE_HEADERS,
  freeDocumentTemplateSchema,
  getMarketplaceDocumentTemplate,
} from 'src/lib/marketplace-free-documents';

import { DocumentTemplatePageLayoutSchema } from 'src/sections/documents/document-template-schema';

const UpdateSchema = z.object({
  id: freeDocumentIdSchema,
  title: z.string().trim().min(1).max(200),
  bodyHtml: z.string().max(120000),
  layout: DocumentTemplatePageLayoutSchema.optional(),
});
const CreateSchema = UpdateSchema.extend({ template: freeDocumentTemplateSchema });
const RevisionSchema = UpdateSchema.extend({ revision: z.number().int().min(1).max(2147483646) });

async function save(request: Request, create: boolean) {
  const respond = (data: object, status = 200) =>
    NextResponse.json(data, { status, headers: PRIVATE_NO_STORE_HEADERS });
  const origin = request.headers.get('origin') ?? '';
  if (!matchesSsoRequestUrl(request, origin) || !sameSsoOrigin(request, origin)) {
    return respond({ message: 'คำขอบันทึกไม่ถูกต้อง' }, 403);
  }
  try {
    const token = getMarketplaceDocumentToken(request);
    const owner = await readFreeDocumentOwner(token ? verifyMarketplaceDocumentToken(token) : null);
    if (!owner) return respond({ message: 'กรุณาเปิดเอกสารผ่าน EKRU Marketplace อีกครั้ง' }, 401);

    const payload = await request.json().catch(() => null);
    const input = (create ? CreateSchema : RevisionSchema).safeParse(payload);
    if (!input.success)
      return respond({ message: 'กรุณาระบุชื่อเอกสารและตรวจสอบความยาวของเนื้อหา' }, 400);

    const { id, title, bodyHtml, layout } = input.data;
    const body_html = sanitizeDocumentRichText(bodyHtml, true) || '<p></p>';
    if (body_html.length > 120000) return respond({ message: 'เนื้อหาเอกสารยาวเกินกำหนด' }, 400);
    if ('template' in input.data) {
      const template = await getMarketplaceDocumentTemplate(input.data.template, owner);
      if (!template) return respond({ message: 'แม่แบบนี้ไม่เปิดให้สร้างเอกสารแล้ว' }, 404);
      const { data, error } = await supabaseAdmin
        .from('marketplace_free_documents')
        .insert({
          id,
          title,
          body_html,
          owner_identity_id: owner,
          template_slug: input.data.template,
          template_name: template.name,
          page_layout: layout ?? template.layout,
        })
        .select(FREE_DOCUMENT_FIELDS)
        .single();
      if (error?.code === '23505') {
        const saved = await getFreeDocument(owner, id);
        if (saved) {
          return saved.title === title && saved.body_html === body_html
            ? respond({ document: saved })
            : respond({ message: 'เอกสารนี้ถูกบันทึกไปแล้ว กรุณาเปิดจากรายการเอกสารของฉัน' }, 409);
        }
        return respond({ message: 'รหัสเอกสารซ้ำ กรุณาเปิดหน้าใหม่' }, 409);
      }
      if (error) throw error;
      return respond({ document: data }, 201);
    }

    const { revision } = input.data;
    const { data, error } = await supabaseAdmin
      .from('marketplace_free_documents')
      .update({
        title,
        body_html,
        ...(layout && { page_layout: layout }),
        revision: revision + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('owner_identity_id', owner)
      .eq('revision', revision)
      .select(FREE_DOCUMENT_FIELDS)
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return respond({ message: 'เอกสารถูกเปลี่ยนแปลงหรือไม่พบเอกสาร กรุณาเปิดเอกสารใหม่' }, 409);
    return respond({ document: data });
  } catch {
    return respond({ message: 'บันทึกเอกสารไม่สำเร็จ' }, 503);
  }
}

export const POST = (request: Request) => save(request, true);
export const PATCH = (request: Request) => save(request, false);
