import { z } from 'zod';

export const INCOMING_URGENCY = {
  normal: 'ปกติ',
  urgent: 'ด่วน',
  veryUrgent: 'ด่วนมาก',
  mostUrgent: 'ด่วนที่สุด',
};

export const INCOMING_CONFIDENTIALITY = {
  normal: 'ปกติ',
  confidential: 'ลับ',
  secret: 'ลับมาก',
  topSecret: 'ลับที่สุด',
};

export const INCOMING_CHANNELS = {
  hand: 'รับด้วยตนเอง',
  mail: 'ไปรษณีย์',
  email: 'อีเมล',
  electronic: 'ระบบสารบรรณอิเล็กทรอนิกส์',
  other: 'อื่น ๆ',
};

const requiredText = (limit: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, { error: `กรุณาระบุ${label}` })
    .max(limit);
const text = (limit: number) => z.string().trim().max(limit);

export const IncomingRegistrationSchema = z.object({
  registrationNumber: requiredText(100, 'เลขทะเบียนรับ'),
  receivedDate: z.iso.date({ error: 'กรุณาระบุวันที่รับหนังสือ' }),
  receivedTime: z.iso.time({ precision: -1, error: 'กรุณาระบุเวลารับหนังสือ' }),
  documentNumber: text(130),
  documentDate: z.iso.date({ error: 'กรุณาระบุวันที่ลงหนังสือ' }),
  senderOrganizationId: z.uuid({ error: 'กรุณาเลือกหน่วยงานผู้ส่ง' }),
  recipient: requiredText(300, 'ผู้รับหนังสือ'),
  subject: requiredText(200, 'เรื่อง'),
  documentTypeId: z.uuid({ error: 'กรุณาเลือกประเภทหนังสือ' }),
  urgencyLevel: z.enum(['normal', 'urgent', 'veryUrgent', 'mostUrgent']),
  confidentialityLevel: z.enum(['normal', 'confidential', 'secret', 'topSecret']),
  receivedChannel: z.enum(['hand', 'mail', 'email', 'electronic', 'other']),
  description: text(4000),
  referenceDocuments: text(2000),
  attachments: text(2000),
  dueDate: z.union([z.iso.date({ error: 'กำหนดดำเนินการไม่ถูกต้อง' }), z.literal('')]),
  remark: text(2000),
});

export type IncomingRegistrationInput = z.infer<typeof IncomingRegistrationSchema>;
export type IncomingRegistration = IncomingRegistrationInput & {
  senderOrganizationName: string;
  documentTypeName: string;
  registeredBy: string;
  registeredByName: string;
  documentFile?: { name: string; size: number };
};

export const INCOMING_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const INCOMING_DOCUMENT_MAX_BYTES = 4 * 1024 * 1024;
export const INCOMING_DOCUMENT_BUCKET = 'school-incoming-originals';

export function incomingDocumentPath(schoolId: string, userId: string, id: string) {
  return `${schoolId}/${userId}/${id}/original`;
}

export const DOCUMENT_ATTACHMENT_TYPES = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
};

export const DOCUMENT_ATTACHMENT_LIMIT = 5;
export const DocumentAttachmentSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(255),
});

export function documentAttachmentPath(
  schoolId: string,
  userId: string,
  id: string,
  fileId: string
) {
  return `${schoolId}/${userId}/${id}/attachments/${fileId}`;
}
