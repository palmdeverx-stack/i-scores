import type { UserDocumentStatus } from './document-actions';

export const DOCUMENT_ISSUE_STATUSES = {
  UNASSIGNED: 'ยังไม่ได้ออกเลข',
  PENDING: 'รอออกเลข',
  RESERVED: 'จองเลขแล้ว',
  ISSUED: 'ออกเลขแล้ว',
  CANCELLED: 'ยกเลิกเลข',
};

export function getDocumentIssueStatus(
  number: string | null | undefined,
  status?: UserDocumentStatus,
  issueNumber = false
): keyof typeof DOCUMENT_ISSUE_STATUSES {
  if (!number) return issueNumber ? 'PENDING' : 'UNASSIGNED';
  if (status === 'cancelled') return 'CANCELLED';
  if (status === 'reserved') return 'RESERVED';
  return 'ISSUED';
}
