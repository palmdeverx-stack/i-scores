import type { DocumentContactGroup, DocumentContactPerson } from 'src/lib/document-contact-groups';

const ENDPOINT = '/api/admin/document-contact-groups';

type GroupInput = { nameTh: string; people?: DocumentContactPerson[]; isActive?: boolean };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'ไม่สามารถดำเนินการได้');
  }
  return body;
}

export async function listDocumentContactGroups() {
  return (await request<{ items: DocumentContactGroup[] }>(ENDPOINT)).items;
}

export async function listDocumentContactGroupOptions(signal?: AbortSignal) {
  type Option = Pick<DocumentContactGroup, 'id' | 'name' | 'people'>;
  return (await request<{ items: Option[] }>('/api/documents/contact-groups', { signal })).items;
}

export async function createDocumentContactGroup(input: GroupInput) {
  const { item } = await request<{ item: DocumentContactGroup }>(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, people: input.people ?? [] }),
  });
  return item;
}

export async function updateDocumentContactGroup(id: string, input: GroupInput) {
  const { item } = await request<{ item: DocumentContactGroup }>(`${ENDPOINT}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, people: input.people ?? [] }),
  });
  return item;
}

export async function deleteDocumentContactGroup(id: string) {
  await request(`${ENDPOINT}/${id}`, { method: 'DELETE' });
}
