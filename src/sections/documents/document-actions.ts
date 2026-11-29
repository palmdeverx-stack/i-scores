'use client';

import type { DocumentContent } from './document-content';
import type { DocumentTypeItem } from 'src/lib/document-types';
import type { ArchivedDocumentLocation } from './document-archive-schema';
import type { OutgoingRegistration } from './outgoing-registration-schema';
import type { IncomingRegistration } from './incoming-registration-schema';
import type { DocumentReservationValues } from './document-reservation-schema';

export type UserDocumentStatus = 'reserved' | 'draft' | 'submitted' | 'ready' | 'cancelled';

export type UserDocument = {
  planned_date: string | null;
  reserved_at: string | null;
  content: DocumentContent | null;
  incoming_registration?: IncomingRegistration | null;
  outgoing_registration?: OutgoingRegistration | null;
  document_number: string | null;
  document_sequence: number | null;
  id: string;
  school_id: string;
  created_by: string;
  workflow_rejected?: boolean;
  forwarding_status?: 'pending' | 'completed' | null;
  archive_location?: ArchivedDocumentLocation | null;
  canAddIssuedOrderSigner?: boolean;
  returned_reviews?: { id: string }[];
  current_work?: { assignee_name: string; role_name: string }[];
  workflow?:
    | {
        id: string;
        assignee_id: string | null;
        assignee_name: string;
        role_code: string;
        role_name: string;
        created_at: string;
        due_date: string | null;
        note: string | null;
        forward_note?: string | null;
        source_work_id?: string | null;
        directive_author_name?: string | null;
        directive_author_avatar_url?: string | null;
        assignee_avatar_url?: string | null;
        return_recipient_name?: string | null;
        return_recipient_avatar_url?: string | null;
        completed_at: string | null;
        result: 'done' | 'approved' | 'rejected' | 'returned' | null;
      }[]
    | null;
  template_slug: string;
  title: string;
  purpose: string | null;
  status: UserDocumentStatus;
  submitted_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DocumentSigner = {
  id: string;
  name: string;
  fullName?: string;
  position: string;
  avatarUrl: string | null;
};

export async function listDocumentSigners(
  signal?: AbortSignal,
  options?: { forWork: boolean }
): Promise<DocumentSigner[]> {
  const url = options?.forWork ? '/api/documents/signers?for=work' : '/api/documents/signers';
  const response = await fetch(url, { cache: 'no-store', signal });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'ไม่สามารถโหลดรายชื่อบุคลากรได้');
  }
  return body.items;
}

export async function listDocumentTypeOptions(): Promise<
  Pick<DocumentTypeItem, 'id' | 'name' | 'description' | 'source_rule'>[]
> {
  const response = await fetch('/api/documents/type-options', { cache: 'no-store' });
  if (!response.ok) throw new Error('โหลดประเภทเอกสารไม่สำเร็จ');
  const { items } = await response.json();
  return items;
}

export async function listExternalOrganizationOptions(): Promise<{ id: string; name: string }[]> {
  const response = await fetch('/api/documents/external-organizations', { cache: 'no-store' });
  if (!response.ok) throw new Error('โหลดหน่วยงานภายนอกไม่สำเร็จ');
  const { items } = await response.json();
  return items;
}

export async function assignDocumentWork(input: {
  documentId: string;
  assigneeId: string;
  role: string;
  dueDate?: string;
  sourceWorkId?: string;
}) {
  const response = await fetch('/api/documents/work', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? 'มอบหมายงานไม่สำเร็จ');
  }
}

export async function listMyDocuments(): Promise<UserDocument[]> {
  return listUserDocuments('/api/documents');
}

export async function listMyInternalDocuments(): Promise<UserDocument[]> {
  return listUserDocuments('/api/documents?scope=internal');
}

export async function listMyExternalCorrespondence(): Promise<UserDocument[]> {
  return listUserDocuments('/api/documents/incoming-registration');
}

async function listUserDocuments(endpoint: string): Promise<UserDocument[]> {
  const response = await fetch(endpoint);
  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.message ?? 'ไม่สามารถโหลดเอกสารได้');
  }

  return json.documents;
}

export async function createMyDocument(
  params: {
    templateSlug: string;
    issueNumber?: boolean;
    issueDepartmentId?: string;
    title: string;
    purpose?: string;
    content?: DocumentContent;
    draftSignature?: { slot: string; image: string } | null;
  },
  files: File[] = []
): Promise<UserDocument> {
  const payload = JSON.stringify(params);
  let body: string | FormData = payload;
  if (files.length) {
    const form = new FormData();
    form.set('document', payload);
    files.forEach((file) => form.append('attachments', file));
    body = form;
  }

  const response = await fetch('/api/documents', {
    method: 'POST',
    headers: typeof body === 'string' ? { 'Content-Type': 'application/json' } : undefined,
    body,
  });
  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.message ?? 'ไม่สามารถสร้างเอกสารได้');
  }

  return json.document;
}

export async function updateMyDocumentStatus(
  id: string,
  action: 'submit' | 'cancel',
  selfSignature?: { image: string; revision: string }
): Promise<UserDocument> {
  const response = await fetch(`/api/documents/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, selfSignature }),
  });
  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.message ?? 'ไม่สามารถอัปเดตสถานะเอกสารได้');
  }

  return json.document;
}

export async function updateMyDocument(
  id: string,
  params: {
    templateSlug: string;
    title: string;
    purpose?: string;
    content?: DocumentContent;
    draftSignature?: { slot: string; image: string } | null;
    issueNumber?: boolean;
    issueDepartmentId?: string;
    removeAttachmentIds?: string[];
  },
  files: File[] = []
): Promise<UserDocument> {
  const payload = JSON.stringify({ action: 'update', ...params });
  let body: string | FormData = payload;
  if (files.length) {
    const form = new FormData();
    form.set('document', payload);
    files.forEach((file) => form.append('attachments', file));
    body = form;
  }
  const response = await fetch(`/api/documents/${id}`, {
    method: 'PATCH',
    headers: typeof body === 'string' ? { 'Content-Type': 'application/json' } : undefined,
    body,
  });
  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.message ?? 'ไม่สามารถแก้ไขเอกสารได้');
  }

  return json.document;
}

export async function addMyDocumentAttachment(id: string, file: File): Promise<void> {
  const body = new FormData();
  body.set('document', JSON.stringify({ action: 'add-attachment' }));
  body.set('attachments', file);
  const response = await fetch(`/api/documents/${id}`, { method: 'PATCH', body });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? 'เพิ่มไฟล์แนบไม่สำเร็จ');
  }
}

export async function assignIssuedOrderSigner(
  id: string,
  personId: string,
  role: string
): Promise<{ signer: NonNullable<DocumentContent['signers']>[number]; bodyHtml: string }> {
  const response = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'assign-issued-order-signer', personId, role }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'เพิ่มผู้ลงนามไม่สำเร็จ');
  return result;
}

export async function deleteMyDocument(id: string): Promise<void> {
  const response = await fetch(`/api/documents/${id}`, { method: 'DELETE' });
  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.message ?? 'ไม่สามารถลบเอกสารได้');
  }
}

export async function getMyDocument(id: string, signal?: AbortSignal): Promise<UserDocument> {
  const response = await fetch(`/api/documents/${encodeURIComponent(id)}`, { cache: 'no-store', signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? 'โหลดเอกสารไม่สำเร็จ');
  return data.document;
}

export async function applyReservedDocumentNumber(
  documentId: string,
  reservationId: string
): Promise<UserDocument> {
  const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'use-reserved-number', reservationId }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'ใช้เลขที่จองไม่สำเร็จ');
  return result.document;
}

export async function reserveDocumentNumber(
  input: DocumentReservationValues & { id: string }
): Promise<UserDocument> {
  const response = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, action: 'reserve' }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? 'จองเลขเอกสารไม่สำเร็จ');
  return data.document;
}

export async function listDocumentDirectiveTypes(
  signal?: AbortSignal
): Promise<{ id: string; code: string; name: string }[]> {
  const response = await fetch('/api/documents/directive-types', { cache: 'no-store', signal });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message ?? 'โหลดประเภทการเกษียนไม่สำเร็จ');
  }
  return body.items;
}
