import { z } from 'zod';

export const DOCUMENT_SOURCE_RULES = ['none', 'any', 'internal', 'external'] as const;
export type DocumentSourceRule = (typeof DOCUMENT_SOURCE_RULES)[number];

export const DOCUMENT_SOURCE_RULE_LABELS: Record<DocumentSourceRule, string> = {
  none: 'ไม่กำหนด',
  any: 'เลือกได้',
  internal: 'ภายในโรงเรียน',
  external: 'หน่วยงานภายนอก',
};

export const DOCUMENT_TYPE_FIELDS =
  'id, code, name, name_en, description, source_rule, sort_order, is_active, is_system';

export const CreateDocumentTypeSchema = z.object({
  nameTh: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200),
  description: z.string().trim().max(1000).optional(),
  sourceRule: z.enum(DOCUMENT_SOURCE_RULES).optional(),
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
