import type { DocumentField } from 'src/lib/document-fields';

const endpoint = '/api/documents/fields';

export async function listDocumentFields(
  manage = false,
  signal?: AbortSignal
): Promise<DocumentField[]> {
  const response = await fetch(manage ? `${endpoint}?manage=1` : endpoint, {
    signal,
    cache: 'no-store',
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message);
  return body.items;
}

export async function saveDocumentField(field: DocumentField, editing: boolean) {
  const response = await fetch(endpoint, {
    method: editing ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(field),
  });
  if (!response.ok) throw new Error((await response.json()).message);
}

export async function deleteDocumentField(key: string) {
  const response = await fetch(`${endpoint}?${new URLSearchParams({ key })}`, { method: 'DELETE' });
  if (!response.ok) throw new Error((await response.json()).message);
}
