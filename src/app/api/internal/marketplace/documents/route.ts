import { z } from 'zod';
import { NextResponse } from 'next/server';

import { MarketplaceSsoError } from 'src/lib/marketplace-sso-crypto';
import { readPublishedMarketplaceThumbnail } from 'src/lib/marketplace-template-thumbnails';
import {
  PRIVATE_NO_STORE_HEADERS,
  freeDocumentTemplateSchema,
  listMarketplaceFreeDocuments,
  readMarketplaceDocumentMetrics,
  listMarketplaceDocumentTemplates,
  verifyMarketplaceDocumentsRequest,
} from 'src/lib/marketplace-free-documents';

const RequestSchema = z.object({
  subject: z.string().regex(/^(marketplace_users|app_users):[0-9a-f-]{36}$/i),
  page: z.number().int().min(1).max(1000),
  documentsOnly: z.boolean().optional(),
});

export async function POST(request: Request) {
  const body = await request.text();
  const respond = (data: object, status = 200) =>
    NextResponse.json(data, { status, headers: PRIVATE_NO_STORE_HEADERS });
  if (
    body.length > 1024 ||
    !verifyMarketplaceDocumentsRequest(
      body,
      request.headers.get('x-ekru-timestamp') ?? '',
      request.headers.get('x-ekru-signature') ?? ''
    )
  )
    return respond({ message: 'Unauthorized client' }, 401);

  try {
    const payload = JSON.parse(body);
    if (payload?.operation === 'template-thumbnail') {
      const slug = freeDocumentTemplateSchema.safeParse(payload.slug);
      const id = z.uuid().safeParse(payload.id);
      if (!slug.success || !id.success) return respond({ message: 'Invalid thumbnail' }, 400);
      const image = await readPublishedMarketplaceThumbnail(slug.data, id.data);
      if (!image) return respond({ message: 'Thumbnail not found' }, 404);
      return new Response(image, {
        headers: { ...PRIVATE_NO_STORE_HEADERS, 'Content-Type': 'image/webp' },
      });
    }
    if (payload?.operation === 'template-metrics') {
      const [metrics, templates] = await Promise.all([
        readMarketplaceDocumentMetrics().catch(() => []),
        listMarketplaceDocumentTemplates().catch(() => []),
      ]);
      return respond({ metrics, templates });
    }
    const input = RequestSchema.safeParse(payload);
    if (!input.success) return respond({ message: 'Invalid request' }, 400);
    const documentsRequest = listMarketplaceFreeDocuments(input.data.subject, input.data.page).catch(
      (error: unknown) => {
        if (error instanceof MarketplaceSsoError && error.code === 'account_unavailable')
          return { items: [], hasMore: false };
        throw error;
      }
    );
    if (input.data.documentsOnly) {
      const documents = await documentsRequest;
      const missingNames = new Set(
        documents.items.filter(({ template_name }) => !template_name).map(({ template_slug }) => template_slug)
      );
      const templates = missingNames.size
        ? await listMarketplaceDocumentTemplates([...missingNames])
        : [];
      return respond({ templates, ...documents });
    }
    const [templates, documents] = await Promise.all([
      listMarketplaceDocumentTemplates(),
      documentsRequest,
    ]);
    return respond({ templates, ...documents });
  } catch (error) {
    return error instanceof SyntaxError
      ? respond({ message: 'Invalid request' }, 400)
      : respond({ message: 'โหลดรายการเอกสารไม่สำเร็จ' }, 503);
  }
}
