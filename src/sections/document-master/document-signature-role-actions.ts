import type { DocumentSignatureRole } from 'src/lib/document-signature-roles';

const ENDPOINT = '/api/admin/document-signature-roles';

type RoleInput = { nameTh: string; code?: string; description?: string; isActive?: boolean };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'ไม่สามารถดำเนินการได้');
  }
  return body;
}

export async function listDocumentSignatureRoles() {
  return (await request<{ items: DocumentSignatureRole[] }>(ENDPOINT)).items;
}

export async function listDocumentSignatureRoleOptions(signal?: AbortSignal) {
  type Option = Pick<DocumentSignatureRole, 'id' | 'name' | 'code' | 'description'>;
  return (await request<{ items: Option[] }>('/api/documents/signature-roles', { signal })).items;
}

export async function createDocumentSignatureRole(input: RoleInput) {
  const { item } = await request<{ item: DocumentSignatureRole }>(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return item;
}

export async function updateDocumentSignatureRole(id: string, input: RoleInput) {
  const { item } = await request<{ item: DocumentSignatureRole }>(`${ENDPOINT}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return item;
}

export async function deleteDocumentSignatureRole(id: string) {
  await request(`${ENDPOINT}/${id}`, { method: 'DELETE' });
}
