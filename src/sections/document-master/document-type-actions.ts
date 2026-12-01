'use client';

import type {
  DocumentTypeItem,
  CreateDocumentTypeInput,
  UpdateDocumentTypeInput,
} from 'src/lib/document-types';

const ENDPOINT = '/api/admin/document-types';

function endpoint(id?: string, schoolId?: string) {
  const path = id ? `${ENDPOINT}/${encodeURIComponent(id)}` : ENDPOINT;
  return schoolId ? `${path}?${new URLSearchParams({ schoolId })}` : path;
}

async function readResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'ไม่สามารถดำเนินการได้');
  }
  return body;
}

export async function listDocumentTypes(schoolId?: string) {
  const response = await fetch(endpoint(undefined, schoolId), { cache: 'no-store' });
  const { items } = await readResponse<{ items: DocumentTypeItem[] }>(response);
  return items;
}

export async function createDocumentType(input: CreateDocumentTypeInput, schoolId: string) {
  const response = await fetch(endpoint(undefined, schoolId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const { item } = await readResponse<{ item: DocumentTypeItem }>(response);
  return item;
}

export async function updateDocumentType(id: string, input: UpdateDocumentTypeInput, schoolId?: string) {
  const response = await fetch(endpoint(id, schoolId), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const { item } = await readResponse<{ item: DocumentTypeItem }>(response);
  if (input.sourceRule !== undefined && item.source_rule !== input.sourceRule) {
    throw new Error('กติกาหน่วยงานยังไม่ถูกบันทึก กรุณาลองบันทึกอีกครั้ง');
  }
  return item;
}

export async function deleteDocumentType(id: string, schoolId: string) {
  const response = await fetch(endpoint(id, schoolId), { method: 'DELETE' });
  await readResponse(response);
}
