import type { DocumentTemplate } from './document-template-schema';

const ENDPOINT = '/api/documents/templates';

export const DOCUMENT_TEMPLATES_QUERY_KEY = 'school-document-templates';
export const SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY = 'system-document-templates';

async function request<T>(path = '', init?: RequestInit, system = false): Promise<T> {
  const response = await fetch((system ? '/api/documents/system-templates' : ENDPOINT) + path, {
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
  system = false
) {
  return request<{ template: DocumentTemplate }>(
    '',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, create, mode, template }),
    },
    system
  );
}
