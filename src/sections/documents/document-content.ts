import type { DefaultTreeAdapterTypes } from 'parse5';
import type { SchoolDocumentTemplate } from './document-catalog';

import { z } from 'zod';
import { parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { escapeHtml } from 'src/lib/escape-html';
import { DocumentDirectivePlanSchema } from 'src/lib/document-directive-plan';
import { documentEditorText, sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import {
  DOCUMENT_MARGIN_OPTIONS,
  DOCUMENT_HEADER_ALIGNMENTS,
  DOCUMENT_HEADER_TEXT_LIMIT,
  DOCUMENT_PAGE_NUMBER_POSITIONS,
  MAX_DOCUMENT_VERTICAL_MARGIN_CM,
  MAX_DOCUMENT_HORIZONTAL_MARGIN_CM,
} from 'src/lib/document-paper';

import { OUTGOING_LETTER_TEMPLATE } from './document-catalog';
import {
  DocumentAttachmentSchema,
  DOCUMENT_ATTACHMENT_LIMIT,
  IncomingRegistrationSchema,
} from './incoming-registration-schema';

const text = (max: number) => z.string().max(max);
const horizontalMargins = z.object({
  left: z.number().min(0).max(MAX_DOCUMENT_HORIZONTAL_MARGIN_CM),
  right: z.number().min(0).max(MAX_DOCUMENT_HORIZONTAL_MARGIN_CM),
});

const SignatureRoleCode = z.string().regex(/^$|^[A-Z][A-Z0-9_]{0,39}$/);
export const MAX_DOCUMENT_SIGNERS = 20;

const DocumentSignerSchema = z.object({
  personId: z.uuid().optional(),
  name: text(200),
  position: text(200),
  role: SignatureRoleCode,
});

export const DocumentContentSchema = z.object({
  version: z.literal(1),
  schoolName: text(200),
  source: z.enum(['internal', 'external']).optional(),
  organizationLogoUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => !value || z.url({ protocol: /^https$/ }).safeParse(value).success, {
      message: 'กรุณาระบุ URL รูปภาพที่ขึ้นต้นด้วย https://',
    })
    .optional(),
  documentTypeId: z.union([z.uuid(), z.literal('')]).optional(),
  documentTypeName: text(200).optional(),
  externalOrganizationId: z.union([z.uuid(), z.literal('')]).optional(),
  externalOrganizationName: text(200).optional(),
  department: text(300),
  documentNumber: text(130),
  documentDate: z.union([z.iso.date({ error: 'วันที่เอกสารไม่ถูกต้อง' }), z.literal('')]),
  subject: text(200),
  recipient: text(300),
  urgencyLevel: IncomingRegistrationSchema.shape.urgencyLevel.optional(),
  confidentialityLevel: IncomingRegistrationSchema.shape.confidentialityLevel.optional(),
  references: text(2000).optional(),
  attachments: text(2000).optional(),
  attachmentFiles: z.array(DocumentAttachmentSchema).max(DOCUMENT_ATTACHMENT_LIMIT).optional(),
  dueDate: IncomingRegistrationSchema.shape.dueDate.optional(),
  directivePlan: DocumentDirectivePlanSchema.nullish(),
  requireAcknowledgement: z.boolean().optional(),
  remark: text(2000).optional(),
  body: text(20000),
  pageMargin: z.enum(DOCUMENT_MARGIN_OPTIONS).optional(),
  pageHeader: z
    .object({
      text: text(DOCUMENT_HEADER_TEXT_LIMIT),
      differentFirstPage: z.boolean(),
      firstPageText: text(DOCUMENT_HEADER_TEXT_LIMIT),
      html: text(120000)
        .transform((value) => sanitizeDocumentRichText(value, true))
        .optional(),
      firstPageHtml: text(120000)
        .transform((value) => sanitizeDocumentRichText(value, true))
        .optional(),
      alignment: z.enum(DOCUMENT_HEADER_ALIGNMENTS).optional(),
      topMarginCm: z.number().min(0).max(MAX_DOCUMENT_VERTICAL_MARGIN_CM).optional(),
      showPageNumber: z.boolean().optional(),
      pageNumber: z
        .object({
          position: z.enum(DOCUMENT_PAGE_NUMBER_POSITIONS),
          showFirstPage: z.boolean(),
          start: z.number().int().nonnegative(),
          inline: z.boolean().optional(),
        })
        .optional(),
      horizontalMargins: horizontalMargins.optional(),
    })
    .optional(),
  pageVerticalMargins: z
    .object({
      top: z.number().min(0).max(MAX_DOCUMENT_VERTICAL_MARGIN_CM),
      bottom: z.number().min(0).max(MAX_DOCUMENT_VERTICAL_MARGIN_CM),
    })
    .nullish(),
  pageHorizontalMargins: horizontalMargins.nullish(),
  bodyHtml: text(120000)
    .transform((value) => sanitizeDocumentRichText(value, true))
    .optional(),
  authorName: text(200),
  authorId: z.uuid().optional(),
  authorPosition: text(200),
  signatureRole: SignatureRoleCode.optional(),
  signers: z.array(DocumentSignerSchema).max(MAX_DOCUMENT_SIGNERS).optional(),
  reviewText: text(4000),
  approverName: text(200),
  approverPosition: text(200),
  sections: z.array(z.object({ title: text(200), text: text(6000) })).max(30),
});
export type DocumentContent = z.infer<typeof DocumentContentSchema>;
export function templateDocumentContent(
  template: SchoolDocumentTemplate | undefined,
  schoolName = '',
  documentPrefix = '',
  authorName = '',
  today = ''
): DocumentContent {
  const memo = template?.slug === 'memo';
  const outgoing = template?.slug === OUTGOING_LETTER_TEMPLATE;
  return {
    version: 1,
    schoolName,
    department: schoolName ? `${schoolName} งานวิชาการ` : 'งานวิชาการ',
    documentNumber: documentPrefix ? `${documentPrefix}/` : '',
    documentDate: today,
    subject: memo
      ? 'ขออนุมัติจัดกิจกรรมส่งเสริมการเรียนรู้'
      : outgoing
        ? ''
        : (template?.name ?? ''),
    recipient:
      !template || outgoing ? '' : schoolName ? `ผู้อำนวยการ${schoolName}` : 'ผู้อำนวยการโรงเรียน',
    body: memo
      ? 'ด้วยงานวิชาการมีความประสงค์จะจัดกิจกรรมส่งเสริมการเรียนรู้ เพื่อพัฒนาทักษะและประสบการณ์ของนักเรียนให้สอดคล้องกับแผนการจัดการเรียนรู้ของโรงเรียน\n\nในการนี้ ขออนุมัติจัดกิจกรรมดังกล่าว โดยมีครูผู้รับผิดชอบและนักเรียนเข้าร่วมตามรายละเอียดที่แนบมาพร้อมบันทึกข้อความนี้\n\nจึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ'
      : '',
    authorName,
    authorPosition: 'ครู',
    reviewText: '',
    approverName: '',
    approverPosition: 'ผู้อำนวยการโรงเรียน',
    sections:
      memo || !template
        ? []
        : template.sections.map((title) => ({
            title,
            text: 'ข้อมูลตัวอย่าง ........................................................................\nรายละเอียด ............................................................................',
          })),
  };
}

export function documentSignatureHtml(content: DocumentContent, memo: boolean) {
  const signature = (name: string, position: string) => {
    const lines = [name && `(${name})`, position].filter(Boolean);
    return `<p style="text-align:right">ลงชื่อ ................................................${lines.map((value) => `<br>${escapeHtml(value)}`).join('')}</p>`;
  };
  return [
    ...(content.signers
      ? content.signers
          .filter(({ name }) => name.trim())
          .map(({ name, position }) => signature(name, position))
      : [signature(content.authorName, content.authorPosition)]),
    ...(memo
      ? [
          '<hr>',
          '<p><strong>ความเห็น / ข้อสั่งการ</strong></p>',
          documentEditorText(
            content.reviewText ||
              '........................................................................................................',
            undefined,
            true
          ),
          signature(content.approverName, content.approverPosition),
        ]
      : []),
  ].join('');
}

export function getDocumentSigningError(content: Pick<DocumentContent, 'bodyHtml' | 'signers'>) {
  const selected = content.signers?.filter(({ name }) => name.trim()) ?? [];
  if (!selected.length) return undefined;

  const missingRoles = selected.filter(({ role }) => !role);
  if (missingRoles.length) {
    return `กรุณาเลือกหน้าที่ในการลงนามของ ${missingRoles.map(({ name }) => name).join(', ')}`;
  }

  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
  const signatures = new Map<string, number>();

  function textFrom(node: DefaultTreeAdapterTypes.ChildNode): string {
    if (tree.isTextNode(node)) return node.value;
    if (!tree.isElementNode(node)) return '';
    if (node.tagName === 'br') return ' ';
    return node.childNodes.map(textFrom).join('');
  }

  function collect(nodes: DefaultTreeAdapterTypes.ChildNode[]) {
    for (const node of nodes) {
      if (!tree.isElementNode(node)) continue;
      if (node.tagName !== 'p') {
        collect(node.childNodes);
        continue;
      }

      const signature = normalize(textFrom(node)).match(/^ลงชื่อ \.{3,} (.+)$/)?.[1];
      if (signature) signatures.set(signature, (signatures.get(signature) ?? 0) + 1);
    }
  }

  collect(parseFragment(content.bodyHtml ?? '').childNodes);
  const missing = selected.filter(({ name, position }) => {
    const key = normalize(`(${name}) ${position}`);
    const count = signatures.get(key) ?? 0;
    if (!count) return true;
    signatures.set(key, count - 1);
    return false;
  });
  return missing.length
    ? `กรุณาแทรกส่วนลงนามท้ายหนังสือของ ${missing.map(({ name }) => name).join(', ')}`
    : undefined;
}

export function templateDocumentHtml(template: SchoolDocumentTemplate, content: DocumentContent) {
  const line = (label: string, value: string) =>
    value ? `<p><strong>${label}</strong> ${escapeHtml(value)}</p>` : '';
  const date = content.documentDate
    ? new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'Asia/Bangkok' }).format(
        new Date(content.documentDate)
      )
    : '';
  const memo = template.slug === 'memo';
  return [
    `<h2 style="text-align:center">${escapeHtml(template.name)}</h2>`,
    memo ? line('ส่วนราชการ', content.department) : line('โรงเรียน', content.schoolName),
    line('ที่', content.documentNumber),
    line('วันที่', date),
    line('เรื่อง', content.subject),
    line('เรียน', content.recipient),
    documentEditorText(content.body, undefined, true),
    ...content.sections.flatMap(({ title, text: sectionText }) => [
      `<p><strong>${escapeHtml(title)}</strong></p>`,
      documentEditorText(sectionText, undefined, true),
    ]),
    documentSignatureHtml(content, memo),
  ].join('');
}
