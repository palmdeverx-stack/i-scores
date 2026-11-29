import type { DocumentProposalType, DocumentProposalAction } from 'src/lib/document-proposal-types';

const ENDPOINT = '/api/admin/document-proposal-types';

type ProposalTypeInput = {
  nameTh: string;
  action?: DocumentProposalAction;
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

export async function listDocumentProposalTypes() {
  return (await request<{ items: DocumentProposalType[] }>(ENDPOINT)).items;
}

export async function createDocumentProposalType(input: ProposalTypeInput) {
  const { item } = await request<{ item: DocumentProposalType }>(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return item;
}

export async function updateDocumentProposalType(id: string, input: ProposalTypeInput) {
  const { item } = await request<{ item: DocumentProposalType }>(`${ENDPOINT}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return item;
}

export async function deleteDocumentProposalType(id: string) {
  await request(`${ENDPOINT}/${id}`, { method: 'DELETE' });
}
