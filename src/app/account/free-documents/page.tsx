import { after } from 'next/server';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { FREE_DOCUMENTS_PATH, marketplaceSsoOrigin } from 'src/lib/marketplace-sso-crypto';
import { MARKETPLACE_DOCUMENT_COOKIE, verifyMarketplaceDocumentToken } from 'src/lib/auth-token';
import {
  getFreeDocument,
  freeDocumentIdSchema,
  readFreeDocumentOwner,
  freeDocumentTemplateSchema,
  recordMarketplaceTemplateView,
  getMarketplaceDocumentTemplate,
} from 'src/lib/marketplace-free-documents';

import { DocumentTemplatePageLayoutSchema } from 'src/sections/documents/document-template-schema';
import { MarketplaceFreeDocumentEditor } from 'src/sections/documents/components/marketplace-free-document-editor';

export const metadata = { title: 'เอกสารส่วนตัว | E-KRU', robots: { index: false, follow: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; template?: string; ssoAttempt?: string }>;
}) {
  const query = await searchParams;
  const id = query.id === undefined ? undefined : freeDocumentIdSchema.safeParse(query.id);
  const returnHref = `${marketplaceSsoOrigin()}/dashboard/documents`;
  if (query.id === undefined && query.template === undefined) redirect(returnHref);
  const requestedTemplate = freeDocumentTemplateSchema.safeParse(query.template);
  if (id?.success === false || (!id && !requestedTemplate.success)) notFound();

  const token = (await cookies()).get(MARKETPLACE_DOCUMENT_COOKIE)?.value;
  const owner = await readFreeDocumentOwner(token ? verifyMarketplaceDocumentToken(token) : null);
  if (!owner) {
    const params = id?.success
      ? new URLSearchParams({ id: id.data })
      : new URLSearchParams({ template: requestedTemplate.data! });
    params.set('ssoAttempt', '1');
    const returnTo = `${FREE_DOCUMENTS_PATH}?${params}`;
    const restartHref = `/auth/marketplace/start?returnTo=${encodeURIComponent(returnTo)}`;
    if (query.ssoAttempt === '1') {
      return (
        <main style={{ maxWidth: 480, margin: '4rem auto', padding: '0 1rem' }}>
          <h1>เปิดเอกสารส่วนตัวไม่สำเร็จ</h1>
          <p>ไม่พบเซสชัน E-KRU หลังเชื่อมต่อ Marketplace กรุณาเชื่อมต่อใหม่</p>
          <a href={restartHref}>เชื่อมต่อ Marketplace ใหม่</a>
        </main>
      );
    }
    redirect(restartHref);
  }

  const document = id?.success ? await getFreeDocument(owner, id.data) : null;
  if (id && !document) notFound();
  if (document) {
    const layout = DocumentTemplatePageLayoutSchema.safeParse(document.page_layout);
    return (
      <MarketplaceFreeDocumentEditor
        key={document.id}
        initial={{
          id: document.id,
          revision: document.revision,
          title: document.title,
          html: document.body_html,
          layout: layout.data ?? {},
        }}
        template={document.template_slug}
        templateName={document.template_name ?? 'เอกสารส่วนตัว'}
        returnHref={returnHref}
      />
    );
  }
  if (!requestedTemplate.success) notFound();
  const template = await getMarketplaceDocumentTemplate(requestedTemplate.data, owner);
  if (!template) notFound();
  after(async () => {
    try {
      await recordMarketplaceTemplateView(requestedTemplate.data);
    } catch {
      console.warn('Unable to record Marketplace template view');
    }
  });
  return (
    <MarketplaceFreeDocumentEditor
      key={requestedTemplate.data}
      initial={{ title: template.name, html: template.html, layout: template.layout }}
      template={requestedTemplate.data}
      templateName={template.name}
      returnHref={returnHref}
    />
  );
}
