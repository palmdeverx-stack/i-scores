import { z } from 'zod';

export const INTERNAL_FORM_DOCUMENT_TYPE_NAME = 'แบบฟอร์มภายใน';
export const SYSTEM_TEMPLATE_DEFAULT_TYPE_NAMES = [
  'หนังสือภายใน',
  INTERNAL_FORM_DOCUMENT_TYPE_NAME,
] as const;

export const DOCUMENT_SOURCE_RULES = ['none', 'any', 'internal', 'external'] as const;
export type DocumentSourceRule = (typeof DOCUMENT_SOURCE_RULES)[number];

export const DOCUMENT_SOURCE_RULE_LABELS: Record<DocumentSourceRule, string> = {
  none: 'ไม่กำหนด',
  any: 'เลือกได้',
  internal: 'ภายในโรงเรียน',
  external: 'หน่วยงานภายนอก',
};

export const DOCUMENT_NUMBERING_TIMING_LABELS = {
  before_signing: 'ก่อนส่งลงนาม',
  after_proposal: 'หลังเสนอพิจารณา',
  after_signing: 'หลังลงนาม',
  after_approval: 'หลังอนุมัติ',
} as const;

const optionalDestinationId = z.union([z.uuid(), z.literal('')]);

export const DocumentApprovalRouteSchema = z
  .object({
    numbering: z.enum(['issue', 'department', 'none']).optional(),
    numberingTiming: z.enum(['before_signing', 'after_proposal', 'after_signing', 'after_approval']).optional(),
    destination: z.enum(['manual', 'close', 'author', 'department', 'person']),
    departmentId: optionalDestinationId,
    personId: optionalDestinationId,
  })
  .refine(
    ({ destination, departmentId }) => destination !== 'department' || Boolean(departmentId),
    {
      path: ['departmentId'],
      message: 'กรุณาเลือกฝ่ายปลายทาง',
    }
  )
  .refine(({ destination, personId }) => destination !== 'person' || Boolean(personId), {
    path: ['personId'],
    message: 'กรุณาเลือกผู้รับผิดชอบ',
  });

export type DocumentApprovalRoute = z.infer<typeof DocumentApprovalRouteSchema>;

export const DEFAULT_DOCUMENT_APPROVAL_ROUTE: DocumentApprovalRoute = {
  numbering: 'none',
  numberingTiming: 'after_approval',
  destination: 'manual',
  departmentId: '',
  personId: '',
};

export const DOCUMENT_TYPE_FIELDS =
  'id, code, name, name_en, description, source_rule, sort_order, is_active, is_system';

export const DOCUMENT_TYPE_ADMIN_FIELDS = `${DOCUMENT_TYPE_FIELDS}, approval_route`;

export const CreateDocumentTypeSchema = z.object({
  nameTh: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200),
  description: z.string().trim().max(1000).optional(),
  sourceRule: z.enum(DOCUMENT_SOURCE_RULES).optional(),
  approvalRoute: DocumentApprovalRouteSchema.nullish(),
  sortOrder: z.int32().nonnegative(),
});

export const UpdateDocumentTypeSchema = CreateDocumentTypeSchema.extend({
  isActive: z.boolean(),
});

export type CreateDocumentTypeInput = z.infer<typeof CreateDocumentTypeSchema>;
export type UpdateDocumentTypeInput = z.infer<typeof UpdateDocumentTypeSchema>;

export type DocumentTypeItem = {
  id: string;
  code: string;
  name: string;
  name_en: string | null;
  description: string | null;
  source_rule: DocumentSourceRule;
  approval_route?: DocumentApprovalRoute | null;
  sort_order: number;
  is_active: boolean;
  is_system: boolean;
};

export function allowsExternalOrganizations(rule: string | undefined) {
  return rule === 'external' || rule === 'any';
}

export function documentSourceRuleFromSelection(
  internal: boolean,
  external: boolean
): DocumentSourceRule {
  if (internal && external) return 'any';
  if (internal) return 'internal';
  return external ? 'external' : 'none';
}

export function allowsInternalOrganizations(rule: DocumentSourceRule | undefined) {
  return rule === 'internal' || rule === 'any';
}
