import { z } from 'zod';

import { INCOMING_URGENCY, INCOMING_CONFIDENTIALITY } from './incoming-registration-schema';

export const OutgoingRegistrationSchema = z.object({
  documentId: z.uuid({ error: 'กรุณาเลือกเอกสารที่อนุมัติครบแล้ว' }),
  organizationId: z.uuid({ error: 'กรุณาเลือกหน่วยงานปลายทาง' }),
  recipient: z.string().trim().min(1, 'กรุณาระบุผู้รับ').max(300),
  urgency: z.enum(Object.keys(INCOMING_URGENCY)),
  confidentiality: z.enum(Object.keys(INCOMING_CONFIDENTIALITY)),
  reference: z.string().trim().max(1000),
  attachments: z.string().trim().max(1000),
});

export type OutgoingRegistrationInput = z.infer<typeof OutgoingRegistrationSchema>;
export type OutgoingRegistration = OutgoingRegistrationInput & {
  organizationName: string;
  registeredAt: string;
  registeredBy: string;
};
export type OutgoingDocumentOption = {
  id: string;
  title: string;
  document_number: string | null;
  completed_at: string;
  content: {
    documentDate?: string;
    documentTypeName?: string;
    subject?: string;
    recipient?: string;
    department?: string;
    authorName?: string;
    signerNames?: string[];
  } | null;
};
