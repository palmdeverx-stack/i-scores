import { z } from 'zod';

import { DocumentContentSchema } from './document-content';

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

export type DocumentTemplate = z.infer<typeof DocumentTemplateSchema>;

export const DocumentTemplateSlugSchema = z
  .string()
  .trim()
  .min(1, 'กรุณาระบุ slug')
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ใช้ตัวอักษร a–z ตัวเลข และขีดกลาง')
  .refine((slug) => slug !== 'new', 'กรุณาใช้ slug อื่น');
