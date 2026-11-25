import type { DocumentDirectiveType } from 'src/lib/document-directive-types';

const ENDPOINT = '/api/admin/document-directive-types';

type DirectiveTypeInput = {
  nameTh: string;
  code?: string;
  sortOrder: number;
  description?: string;
  isActive?: boolean;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'ไม่สามารถดำเนินการได้');
  }
  return body;
}

export async function listDocumentDirectiveTypes() {
  return (await request<{ items: DocumentDirectiveType[] }>(ENDPOINT)).items;
}

export async function createDocumentDirectiveType(input: DirectiveTypeInput) {
  const { item } = await request<{ item: DocumentDirectiveType }>(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return item;
}

export async function updateDocumentDirectiveType(id: string, input: DirectiveTypeInput) {
  const { item } = await request<{ item: DocumentDirectiveType }>(`${ENDPOINT}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return item;
}

export async function deleteDocumentDirectiveType(id: string) {
  await request(`${ENDPOINT}/${id}`, { method: 'DELETE' });
}
