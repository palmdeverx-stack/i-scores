import type { UserDocumentStatus } from './document-actions';

type Person = { name_prefix: string | null; first_name: string | null; last_name: string | null };

export function schoolDocumentPersonName(joined: Person | Person[] | null | undefined) {
  const person = Array.isArray(joined) ? joined[0] : joined;
  return [person?.name_prefix, person?.first_name, person?.last_name].filter(Boolean).join(' ').trim() || null;
}

export type SchoolDocumentListItem = {
  id: string;
  title: string;
  documentType: string;
  number: string | null;
  creator: string | null;
  createdAt: string;
  sender: string | null;
  sentAt: string | null;
  holders: { name: string; duty: string }[];
  status: UserDocumentStatus;
  archived: boolean;
  forwardingStatus: 'pending' | 'completed' | null;
  rejected: boolean;
  returnedToOrigin: boolean;
  returnedForReview: boolean;
};
