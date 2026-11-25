'use client';

import type {
  ExternalOrganizationItem,
  CreateExternalOrganizationInput,
  UpdateExternalOrganizationInput,
} from 'src/lib/external-organizations';

const ENDPOINT = '/api/admin/external-organizations';

async function readResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'ไม่สามารถดำเนินการได้');
  }
  return body;
}

export async function listExternalOrganizations() {
  const response = await fetch(ENDPOINT, { cache: 'no-store' });
  const { items } = await readResponse<{ items: ExternalOrganizationItem[] }>(response);
  return items;
}

export async function createExternalOrganization(input: CreateExternalOrganizationInput) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const { item } = await readResponse<{ item: ExternalOrganizationItem }>(response);
  return item;
}

export async function updateExternalOrganization(
  id: string,
  input: UpdateExternalOrganizationInput
) {
  const response = await fetch(`${ENDPOINT}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const { item } = await readResponse<{ item: ExternalOrganizationItem }>(response);
  return item;
}

export async function deleteExternalOrganization(id: string) {
  const response = await fetch(`${ENDPOINT}/${id}`, { method: 'DELETE' });
  await readResponse(response);
}
