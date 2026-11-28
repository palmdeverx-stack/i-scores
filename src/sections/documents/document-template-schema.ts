import { z } from 'zod';

import { DocumentContentSchema } from './document-content';
import {
  DocumentAttachmentSchema,
  DOCUMENT_ATTACHMENT_LIMIT,
} from './incoming-registration-schema';

export const DocumentTemplateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  purpose: z.string().trim().max(1000),
  content: DocumentContentSchema.pick({
    bodyHtml: true,
    pageMargin: true,
    pageOrientation: true,
    pageSize: true,
    pageColor: true,
    pageHeader: true,
    pageFooter: true,
    pageVerticalMargins: true,
    pageHorizontalMargins: true,
  }),
});

export const SystemDocumentTemplateSchema = DocumentTemplateSchema.extend({
  content: DocumentTemplateSchema.shape.content.extend({
    ...DocumentContentSchema.pick({
      dueDate: true,
      requireAcknowledgement: true,
      references: true,
      remark: true,
      attachments: true,
    }).shape,
    attachmentFiles: z
      .array(DocumentAttachmentSchema.extend({ size: z.number().int().positive().optional() }))
      .max(DOCUMENT_ATTACHMENT_LIMIT)
      .optional(),
  }),
});

export const SchoolDocumentTemplateSchema = SystemDocumentTemplateSchema.extend({
  content: SystemDocumentTemplateSchema.shape.content.extend({
    ...DocumentContentSchema.pick({ signers: true, directivePlan: true }).shape,
  }),
});

export type DocumentTemplate = z.infer<typeof SchoolDocumentTemplateSchema>;

export const DocumentTemplateSlugSchema = z
  .string()
  .trim()
  .min(1, 'กรุณาระบุ slug')
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ใช้ตัวอักษร a–z ตัวเลข และขีดกลาง')
  .refine((slug) => slug !== 'new', 'กรุณาใช้ slug อื่น');
