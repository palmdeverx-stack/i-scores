import type { DocumentTemplate } from './document-template-schema';

import { DOCUMENT_ATTACHMENT_TYPES } from './incoming-registration-schema';

const ENDPOINT = '/api/documents/templates';
const SYSTEM_ENDPOINT = '/api/documents/system-templates';

export const PP5_REGISTRAR_TEMPLATE_SLUG = 'registrar-pp5';
export const DOCUMENT_TEMPLATES_QUERY_KEY = 'school-document-templates';
export const SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY = 'system-document-templates';

async function request<T>(path = '', init?: RequestInit, system = false): Promise<T> {
  const response = await fetch((system ? SYSTEM_ENDPOINT : ENDPOINT) + path, {
    cache: 'no-store',
    ...init,
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message ?? 'จัดการแม่แบบไม่สำเร็จ');
  return body;
}

export async function listSavedDocumentTemplates(signal?: AbortSignal, system = false) {
  const { items } = await request<{
    items: {
      slug: string;
      title: string;
      purpose: string;
      published: boolean;
      publishedTitle?: string;
      publishedPurpose?: string;
    }[];
  }>('', { signal }, system);
  return items;
}

export function getSavedDocumentTemplate(slug: string, signal?: AbortSignal, system = false) {
  return request<{ draft: DocumentTemplate | null; published: DocumentTemplate | null }>(
    `?slug=${encodeURIComponent(slug)}`,
    { signal },
    system
  );
}

export function saveDocumentTemplate(
  slug: string,
  create: boolean,
  mode: 'draft' | 'publish',
  template: DocumentTemplate,
  system = false,
  files: File[] = [],
  thumbnail?: File | null
) {
  return request<{ template: DocumentTemplate }>(
    '',
    {
      method: 'PUT',
      ...templateSaveBody(
        { slug, create, mode, template, removeMarketplaceThumbnail: thumbnail === null },
        files,
        thumbnail
      ),
    },
    system
  );
}

function templateSaveBody(payload: object, files: File[], thumbnail?: File | null): RequestInit {
  if (!files.length && !thumbnail) {
    return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
  }
  const body = new FormData();
  body.set('template', JSON.stringify(payload));
  files.forEach((file) => body.append('attachments', file));
  if (thumbnail) body.set('marketplaceThumbnail', thumbnail);
  return { body };
}

export function templateAttachmentUrl(
  slug: string,
  id: string,
  version: 'draft' | 'published' = 'draft',
  system = false
) {
  return `${system ? SYSTEM_ENDPOINT : ENDPOINT}?${new URLSearchParams({ slug, attachment: id, version })}`;
}

export function copyTemplateAttachments(
  slug: string,
  files: NonNullable<DocumentTemplate['content']['attachmentFiles']>,
  version: 'draft' | 'published',
  signal?: AbortSignal,
  system = false
) {
  return Promise.all(
    files.map(async ({ id, name }) => {
      const response = await fetch(templateAttachmentUrl(slug, id, version, system), {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) throw new Error(`คัดลอกไฟล์แนบ ${name} ไม่สำเร็จ`);
      const blob = await response.blob();
      const type =
        Object.entries(DOCUMENT_ATTACHMENT_TYPES).find(([, extensions]) =>
          extensions.some((extension) => name.toLowerCase().endsWith(extension))
        )?.[0] ?? blob.type;
      return new File([blob], name, { type });
    })
  );
}

export function deleteDocumentTemplate(slug: string, system = false) {
  return request<{ deleted: true }>(
    `?slug=${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
    system
  );
}
