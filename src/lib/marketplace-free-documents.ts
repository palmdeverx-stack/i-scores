import 'server-only';

import type { AppTokenPayload } from './auth-token';

import { z } from 'zod';
import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  DocumentTemplateSlugSchema,
  SystemDocumentTemplateSchema,
  DocumentTemplatePageLayoutSchema,
} from 'src/sections/documents/document-template-schema';

import { supabaseAdmin } from './supabase-admin';
import { getSessionStatus } from './session-security';
import { SSO_ISSUER } from './marketplace-sso-crypto';
import { loadSsoProfile, loadSsoIdentity } from './marketplace-sso';

export const freeDocumentTemplateSchema = DocumentTemplateSlugSchema;
export const freeDocumentIdSchema = z.uuid();

export const FREE_DOCUMENT_FIELDS =
  'id,template_slug,template_name,title,body_html,page_layout,revision,updated_at';
const catalogFields = 'id,template_slug,template_name,title,updated_at';
export const PRIVATE_NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function listMarketplaceDocumentTemplates(slugs?: string[]) {
  const query = supabaseAdmin
    .from('system_document_templates')
    .select('slug, name:data->>title, description:data->>purpose, thumbnail_id:data->>marketplaceThumbnailId')
    .eq('version', 'published')
    .eq('data->content->>marketplaceFree', 'true')
    .order('slug');
  const { data, error } = await (slugs ? query.in('slug', slugs) : query);
  if (error) throw new Error('โหลดรายการแม่แบบไม่สำเร็จ');
  return data;
}

export async function getMarketplaceDocumentTemplate(slug: string, owner: string) {
  const [template, product] = await Promise.all([
    supabaseAdmin
      .from('system_document_templates')
      .select('data')
      .eq('version', 'published')
      .eq('slug', slug)
      .maybeSingle(),
    supabaseAdmin
      .from('marketplace_products')
      .select('id')
      .eq('document_template_slug', slug)
      .not('document_template_paid_at', 'is', null)
      .maybeSingle(),
  ]);
  if (template.error) throw new Error('โหลดแม่แบบไม่สำเร็จ');
  // Databases without the sales migration cannot contain any paid template mappings.
  if (product.error && !['42703', 'PGRST204'].includes(product.error.code ?? ''))
    throw new Error('ตรวจสอบสิทธิ์แม่แบบไม่สำเร็จ');

  const parsed = SystemDocumentTemplateSchema.safeParse(template.data?.data);
  if (!parsed.success) return null;
  if (product.data) {
    const identity = await loadSsoIdentity({ id: owner });
    const buyerSubject = /^(marketplace_users|app_users):([0-9a-f-]{36})$/i.exec(identity.subject);
    if (!buyerSubject || buyerSubject[2] !== identity.remote_user_id) return null;
    const access = await supabaseAdmin.rpc('marketplace_paid_document_access', {
      buyer: identity.remote_user_id,
      product_ids: [product.data.id],
    });
    if (access.error) throw new Error('ตรวจสอบสิทธิ์แม่แบบไม่สำเร็จ');
    if (!access.data?.length) return null;
  } else if (parsed.data.content.marketplaceFree !== true) {
    return null;
  }

  return {
    name: parsed.data.title,
    html: parsed.data.content.bodyHtml || '<p></p>',
    layout: DocumentTemplatePageLayoutSchema.parse(parsed.data.content),
  };
}

export async function readFreeDocumentOwner(caller: AppTokenPayload | null) {
  if (
    !caller?.marketplaceIdentityId ||
    caller.impersonatedBy ||
    caller.authProvider !== 'marketplace'
  )
    return null;
  const status = await getSessionStatus(caller);
  if (status === 'error') throw new Error('ไม่สามารถตรวจสอบบัญชีได้');
  return status === 'active' ? caller.marketplaceIdentityId : null;
}

export async function getFreeDocument(owner: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from('marketplace_free_documents')
    .select(FREE_DOCUMENT_FIELDS)
    .eq('owner_identity_id', owner)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('โหลดเอกสารไม่สำเร็จ');
  return data;
}

export function verifyMarketplaceDocumentsRequest(
  body: string,
  timestamp: string,
  signature: string
) {
  const secret = process.env.MARKETPLACE_SSO_SECRET;
  if (
    !secret ||
    secret.trim().length < 32 ||
    !/^\d{10}$/.test(timestamp) ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 60
  )
    return false;
  const expected = createHmac('sha256', secret)
    .update(`marketplace-documents:v1\n${timestamp}\n${body}`)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export async function listMarketplaceFreeDocuments(subject: string, page: number) {
  const identity = await loadSsoIdentity({ issuer: SSO_ISSUER, subject });
  const profile = await loadSsoProfile(identity, true);
  if (!profile) return { items: [], hasMore: false };
  const limit = 24;
  const from = (page - 1) * limit;
  const { data, error } = await supabaseAdmin
    .from('marketplace_free_documents')
    .select(catalogFields)
    .eq('owner_identity_id', identity.id)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + limit);
  if (error) throw new Error('โหลดรายการเอกสารไม่สำเร็จ');
  return { items: data.slice(0, limit), hasMore: data.length > limit };
}

export async function readMarketplaceDocumentMetrics() {
  const { data, error } = await supabaseAdmin.rpc('read_marketplace_document_metrics');
  if (error) throw new Error('โหลดสถิติแม่แบบไม่สำเร็จ');
  return data;
}

export async function recordMarketplaceTemplateView(slug: string) {
  const { error } = await supabaseAdmin.rpc('record_marketplace_template_view', {
    template: slug,
  });
  if (error) throw new Error('บันทึกการเปิดแม่แบบไม่สำเร็จ');
}
