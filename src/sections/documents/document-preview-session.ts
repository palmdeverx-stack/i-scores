import { z } from 'zod';

import { DocumentContentSchema } from './document-content';

export const DOCUMENT_PREVIEW_STORAGE_KEY = 'document-editor-preview';

export const DocumentPreviewSchema = z.object({
  title: z.string(),
  templateSlug: z.string(),
  content: DocumentContentSchema,
});
