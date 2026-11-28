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

export const IncomingRegistrationCreateSchema = IncomingRegistrationSchema.omit({
  registrationNumber: true,
});

export type IncomingRegistrationInput = z.infer<typeof IncomingRegistrationSchema>;
export type IncomingRegistration = IncomingRegistrationInput & {
  senderOrganizationName: string;
  documentTypeName: string;
  registeredBy: string;
  registeredByName: string;
  returnedToOriginAt?: string;
  receiptStampSchoolName?: string;
  receiptStampColor?: string;
  receiptStampPosition?: IncomingReceiptStampPosition;
  documentFile?: { name: string; size: number };
};

export const MAX_INCOMING_REVIEWERS = 100;
export const MAX_INCOMING_PROPOSAL_SUBJECT_LENGTH = 250;
export const IncomingProposalSubjectSchema = z.string().trim().max(MAX_INCOMING_PROPOSAL_SUBJECT_LENGTH);

export const IncomingReviewerIdsSchema = z
  .array(z.uuid())
  .max(MAX_INCOMING_REVIEWERS)
  .refine((ids) => new Set(ids).size === ids.length);

export const IncomingReceiptStampPositionSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export type IncomingReceiptStampPosition = z.infer<typeof IncomingReceiptStampPositionSchema>;
export const DEFAULT_RECEIPT_STAMP_POSITION = { x: 0.96, y: 0.02 };
export const RECEIPT_STAMP_WIDTH = 180;
export const RECEIPT_STAMP_HEIGHT = 83;
export const IncomingReceiptStampColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);
export const RECEIPT_STAMP_COLOR = '#1452d8';
export const RECEIPT_STAMP_WIDTH_FRACTION = 0.32;
export const RECEIPT_STAMP_HEIGHT_FRACTION = 0.35;

const receiptDateFormat = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

export function formatIncomingReceiptDate(date: string) {
  return receiptDateFormat.format(new Date(`${date}T00:00:00Z`));
}

export function incomingReceiptFilename(name: string) {
  return `${name.replace(/\.(pdf|jpe?g|png)$/i, '')} - ประทับตรารับเข้า.pdf`;
}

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
