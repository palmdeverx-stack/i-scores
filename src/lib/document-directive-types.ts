import { z } from 'zod';

export const DocumentDirectiveTypeInputSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{0,39}$/),
  nameTh: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional(),
  sortOrder: z.number().int().min(0).max(2147483647),
  isActive: z.boolean(),
});

export type DocumentDirectiveType = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
};

export const DOCUMENT_DIRECTIVE_TYPE_FIELDS = 'id, code, name, description, sort_order, is_active';
export const DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY = 'document-directive-types';
