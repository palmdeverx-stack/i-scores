import { z } from 'zod';

export const DocumentSignatureRoleInputSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{0,39}$/),
  nameTh: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional(),
  isActive: z.boolean().default(true),
});

export type DocumentSignatureRole = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_active: boolean;
};

export const DOCUMENT_SIGNATURE_ROLE_FIELDS = 'id, code, name, description, is_active';
export const DOCUMENT_SIGNATURE_ROLES_QUERY_KEY = 'document-signature-roles';
