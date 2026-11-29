import { getDocumentProposalAction } from 'src/lib/document-proposal-types';

export const READY_FORWARD_ROLES = ['READY_FORWARD', 'READY_ACKNOWLEDGE'] as const;

export function getDocumentForwardingStatus(
  tasks: readonly { role_code: string; completed_at: string | null; result: string | null }[]
) {
  const forwards = tasks.filter(({ role_code }) => READY_FORWARD_ROLES.some((role) => role === role_code));
  if (forwards.some(({ completed_at }) => !completed_at)) return 'pending';
  if (forwards.length && forwards.every(({ result }) => result === 'done')) return 'completed';
  return null;
}

type DecisionTask = {
  assignee_id: string | null;
  role_code: string;
  result: string | null;
};

export function getLatestDocumentDecisions<T extends DecisionTask>(newestFirst: readonly T[]) {
  const decisions = new Map<string, T>();
  for (const task of newestFirst) {
    if (!task.assignee_id || (task.role_code !== 'SIGNATORY' && task.role_code !== 'APPROVER')) {
      continue;
    }
    const assignment = `${task.role_code}:${task.assignee_id}`;
    if (!decisions.has(assignment)) decisions.set(assignment, task);
  }
  return [...decisions.values()];
}

export const DOCUMENT_WORKFLOW_REJECTED_LABEL = 'ปฏิเสธ/ไม่อนุมัติ';

export type DocumentWorkResult = 'done' | 'approved' | 'rejected' | 'returned';

const completedDutyLabels: Readonly<Record<string, string>> = {
  SIGNATORY: 'ลงนามแล้ว',
  CONTACT_GROUP: 'รับทราบแล้ว',
  ACKNOWLEDGER: 'รับทราบแล้ว',
  READY_ACKNOWLEDGE: 'รับทราบแล้ว',
  WORKFLOW_NOTICE: 'รับทราบแล้ว',
  INCOMING_REVIEW: 'สั่งการแล้ว',
  WORKFLOW_NUMBER: 'ออกเลขแล้ว',
};

const completedDirectiveLabels: Readonly<Record<string, string>> = {
  รับทราบ: 'รับทราบแล้ว',
  ให้ความเห็น: 'ให้ความเห็นแล้ว',
  ตรวจสอบ: 'ตรวจสอบแล้ว',
  พิจารณา: 'พิจารณาแล้ว',
  พิจารณาสั่งการ: 'สั่งการแล้ว',
};

export function getDocumentWorkResultLabel({
  role_code: role,
  role_name: name,
  result,
}: {
  role_code: string;
  role_name: string;
  result: DocumentWorkResult | null;
}) {
  const proposalAction = getDocumentProposalAction(role);
  switch (result) {
    case 'done':
      if (proposalAction) return proposalAction.done;
      if (role.startsWith('INCOMING_REVIEW_RETURN_')) return 'ยุติการดำเนินการแล้ว';
      if (role.startsWith('DIRECTIVE_')) {
        return completedDirectiveLabels[name.trim()] ?? 'ดำเนินการแล้ว';
      }
      return completedDutyLabels[role] ?? 'ดำเนินการแล้ว';
    case 'approved':
      return 'อนุมัติแล้ว';
    case 'rejected':
      return role === 'SIGNATORY' ? 'ปฏิเสธการลงนาม' : 'ไม่อนุมัติ';
    case 'returned':
      if (proposalAction && 'decline' in proposalAction) return proposalAction.decline;
      return role === 'INCOMING_REVIEW' ? 'ไม่รับพิจารณา' : 'ส่งกลับให้แก้ไข';
    default:
      return undefined;
  }
}
