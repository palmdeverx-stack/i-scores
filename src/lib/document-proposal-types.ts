import { z } from 'zod';

import { DocumentDirectiveTypeInputSchema } from './document-directive-types';

export const DocumentProposalActionSchema = z.enum(['acknowledge', 'comment', 'verify', 'instruct', 'approve']);
export type DocumentProposalAction = z.infer<typeof DocumentProposalActionSchema>;

export const DOCUMENT_PROPOSAL_ACTIONS = {
  acknowledge: { label: 'รับทราบ', button: 'รับทราบหนังสือ', done: 'รับทราบแล้ว', role: 'PROPOSAL_ACKNOWLEDGE' },
  comment: { label: 'ให้ความเห็น', button: 'บันทึกความเห็น', done: 'ให้ความเห็นแล้ว', role: 'PROPOSAL_COMMENT' },
  verify: { label: 'ตรวจสอบ', button: 'ยืนยันการตรวจสอบ', done: 'ตรวจสอบแล้ว', role: 'PROPOSAL_VERIFY', decline: 'ส่งกลับให้แก้ไข' },
  instruct: { label: 'สั่งการ', button: 'บันทึกคำสั่งการ', done: 'สั่งการแล้ว', role: 'PROPOSAL_INSTRUCT', decline: 'ไม่รับพิจารณา' },
  approve: { label: 'อนุมัติ', button: 'อนุมัติ', done: 'อนุมัติแล้ว', role: 'PROPOSAL_APPROVE', decline: 'ไม่อนุมัติ' },
} as const;

export function getDocumentProposalAction(role: string | undefined) {
  return Object.values(DOCUMENT_PROPOSAL_ACTIONS).find((action) => action.role === role);
}

export const DocumentProposalTypeInputSchema = DocumentDirectiveTypeInputSchema.extend({
  action: DocumentProposalActionSchema,
});

export type DocumentProposalType = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  action: DocumentProposalAction;
};

export const DOCUMENT_PROPOSAL_TYPE_FIELDS = 'id, code, name, description, sort_order, is_active, action';
export const DOCUMENT_PROPOSAL_TYPES_QUERY_KEY = 'document-proposal-types';
