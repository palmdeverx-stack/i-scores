import { z } from 'zod';

import { DocumentContentSchema } from './document-content';

export const DOCUMENT_PREVIEW_STORAGE_KEY = 'document-editor-preview';

export function systemTemplatePreviewStorageKey(slug: string | null) {
  return `${DOCUMENT_PREVIEW_STORAGE_KEY}:system:${slug ?? 'new'}`;
}

export const DocumentPreviewSchema = z.object({
  title: z.string(),
  templateSlug: z.string(),
  content: DocumentContentSchema,
});
