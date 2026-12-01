import type { DefaultTreeAdapterTypes } from 'parse5';
import type { SchoolDocumentTemplate } from './document-catalog';
import type { DocumentElectronicSignatures } from 'src/lib/document-electronic-signatures';

import { z } from 'zod';
import { serialize, parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { escapeHtml } from 'src/lib/escape-html';
import { toThaiDigits } from 'src/lib/document-numbering';
import { DOCUMENT_BODY_HTML_LIMIT } from 'src/lib/document-image';
import { documentEditorText, sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import {
  DocumentDirectivePlanSchema,
  MAX_DOCUMENT_DIRECTIVE_STEPS,
  DocumentDirectiveStepIdSchema,
} from 'src/lib/document-directive-plan';
import {
  readDocumentSignatureSlot,
  DOCUMENT_SIGNATURE_LINE_HEIGHT,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER,
} from 'src/lib/document-signature-slot';
import {
  DOCUMENT_MARGIN_OPTIONS,
  DOCUMENT_HEADER_ALIGNMENTS,
  DOCUMENT_HEADER_TEXT_LIMIT,
  DOCUMENT_PAPER_SIZE_OPTIONS,
  DOCUMENT_PAPER_ORIENTATIONS,
  DOCUMENT_PAGE_NUMBER_POSITIONS,
  MAX_DOCUMENT_VERTICAL_MARGIN_CM,
  MAX_DOCUMENT_HORIZONTAL_MARGIN_CM,
} from 'src/lib/document-paper';

import { OUTGOING_LETTER_TEMPLATE } from './document-catalog';
import {
  DocumentAttachmentSchema,
  DOCUMENT_ATTACHMENT_LIMIT,
  IncomingReviewerIdsSchema,
  IncomingRegistrationSchema,
  IncomingProposalSubjectSchema,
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

const PageRegionSchema = z.object({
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
});

export const DOCUMENT_TYPE_REQUIRED_MESSAGE = 'กรุณาเลือกประเภทเอกสาร';

export const DocumentContentSchema = z.object({
  version: z.literal(1),
  documentFieldValues: z
    .record(z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/), text(2000))
    .optional(),
  templateSourceKey: z.string().max(87).optional(),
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
  defaultDocumentTypeName: z.string().trim().max(200).optional(),
  marketplaceFree: z.boolean().optional(),
  externalOrganizationId: z.union([z.uuid(), z.literal('')]).optional(),
  externalOrganizationName: text(200).optional(),
  department: text(300),
  departmentId: z.union([z.uuid(), z.literal('')]).optional(),
  departmentPhone: text(100).optional(),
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
  selfSignBeforeSubmit: z.boolean().optional(),
  incomingProposalSubject: IncomingProposalSubjectSchema.optional(),
  incomingReviewerIds: IncomingReviewerIdsSchema.optional(),
  incomingSendToRecipientGroup: z.boolean().optional(),
  incomingRequireRecipientAcknowledgment: z.boolean().optional(),
  incomingPdfDirectiveIds: z
    .array(DocumentDirectiveStepIdSchema)
    .max(MAX_DOCUMENT_DIRECTIVE_STEPS)
    .optional(),
  incomingPdfDirectivePositions: z
    .array(
      z.object({
        id: DocumentDirectiveStepIdSchema,
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
      })
    )
    .max(MAX_DOCUMENT_DIRECTIVE_STEPS)
    .optional(),
  requireAcknowledgement: z.boolean().optional(),
  remark: text(2000).optional(),
  body: text(20000),
  pageMargin: z.enum(DOCUMENT_MARGIN_OPTIONS).optional(),
  pageOrientation: z.enum(DOCUMENT_PAPER_ORIENTATIONS).optional(),
  pageSize: z.enum(DOCUMENT_PAPER_SIZE_OPTIONS).optional(),
  pageColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  pageHeader: PageRegionSchema.optional(),
  pageFooter: PageRegionSchema.omit({ showPageNumber: true, pageNumber: true, topMarginCm: true })
    .extend({ bottomMarginCm: z.number().min(0).max(MAX_DOCUMENT_VERTICAL_MARGIN_CM).optional() })
    .optional(),
  pageVerticalMargins: z
    .object({
      top: z.number().min(0).max(MAX_DOCUMENT_VERTICAL_MARGIN_CM),
      bottom: z.number().min(0).max(MAX_DOCUMENT_VERTICAL_MARGIN_CM),
    })
    .nullish(),
  pageHorizontalMargins: horizontalMargins.nullish(),
  bodyHtml: text(DOCUMENT_BODY_HTML_LIMIT)
    .transform((value) => sanitizeDocumentRichText(value, true))
    .optional(),
  authorName: text(200),
  authorId: z.uuid().optional(),
  authorPosition: text(200),
  signatureRole: SignatureRoleCode.optional(),
  signers: z.array(DocumentSignerSchema).max(MAX_DOCUMENT_SIGNERS).optional(),
  sections: z.array(z.object({ title: text(200), text: text(6000) })).max(30),
});
export type DocumentContent = z.infer<typeof DocumentContentSchema> & {
  electronicSignatures?: DocumentElectronicSignatures;
};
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
    sections:
      memo || !template
        ? []
        : template.sections.map((title) => ({
            title,
            text: 'ข้อมูลตัวอย่าง ........................................................................\nรายละเอียด ............................................................................',
          })),
  };
}

export type DocumentSignatureTypography = { fontFamily?: string; fontSize?: number };

export function formatDocumentSignatureLine(
  line: string,
  typography?: DocumentSignatureTypography
) {
  const safeText = escapeHtml(line);
  const style = [
    typography?.fontFamily && `font-family:${typography.fontFamily}`,
    typography?.fontSize && `font-size:${typography.fontSize}px`,
  ]
    .filter(Boolean)
    .join(';');
  return style ? `<span style="${escapeHtml(style)}">${safeText}</span>` : safeText;
}

const documentSlotSignatureLine = `ลงชื่อ ${'.'.repeat(52)}`;

export function isDocumentSignatureLine(value: string) {
  const line = value.trim();
  return line === DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER || /^ลงชื่อ\s*(?:[.…]\s*)+$/.test(line);
}

export function formatMarketplaceSignatureBlocks(html: string) {
  const fragment = parseFragment(html);
  let changed = false;

  function readText(node: DefaultTreeAdapterTypes.ChildNode): string {
    if (tree.isTextNode(node)) return node.value;
    return tree.isElementNode(node) ? node.childNodes.map(readText).join('') : '';
  }

  function format(parent: DefaultTreeAdapterTypes.ParentNode) {
    const nodes = parent.childNodes.filter((node) => !tree.isTextNode(node) || node.value.trim());
    nodes.forEach((node, index) => {
      if (!tree.isElementNode(node) || node.parentNode !== parent) return;
      const name = nodes[index + 1];
      const position = nodes[index + 2];
      if (
        node.tagName !== 'p' ||
        node.childNodes.some((child) => tree.isElementNode(child) && child.tagName === 'br') ||
        !isDocumentSignatureLine(readText(node)) ||
        !name ||
        !tree.isElementNode(name) ||
        name.tagName !== 'p' ||
        !/^(?:\([^()]+\)|\[ชื่อ[–-]นามสกุลผู้ลงนาม\])$/.test(readText(name).trim()) ||
        !position ||
        !tree.isElementNode(position) ||
        position.tagName !== 'p'
      ) {
        format(node);
        return;
      }

      const style = node.attrs.find((attribute) => attribute.name === 'style');
      const signatureStyle = `text-align:center;line-height:${DOCUMENT_SIGNATURE_LINE_HEIGHT}`;
      if (style) style.value += `;${signatureStyle}`;
      else node.attrs.push({ name: 'style', value: signatureStyle });

      // Keep the original typography on each line, including saved signer details.
      const line = node.childNodes[0];
      const lineContainer = node.childNodes.length === 1 && line && tree.isElementNode(line)
        ? line
        : node;
      for (const child of [...lineContainer.childNodes]) tree.detachNode(child);
      tree.insertText(lineContainer, documentSlotSignatureLine);
      const addBreak = () => tree.appendChild(node, tree.createElement('br', node.namespaceURI, []));
      tree.insertBefore(node, tree.createElement('br', node.namespaceURI, []), node.childNodes[0]);
      tree.insertBefore(node, tree.createElement('br', node.namespaceURI, []), node.childNodes[0]);
      for (const paragraph of [name, position]) {
        addBreak();
        for (const child of [...paragraph.childNodes]) {
          tree.detachNode(child);
          tree.appendChild(node, child);
        }
        tree.detachNode(paragraph);
      }
      changed = true;
    });
  }

  format(fragment);
  return changed ? serialize(fragment) : html;
}

function signatureParagraph(
  name: string,
  position: string,
  slot?: string,
  directive?: string,
  typography: readonly DocumentSignatureTypography[] = []
) {
  const lines = [
    slot ? documentSlotSignatureLine : `ลงชื่อ ${'.'.repeat(48)}`,
    name && `(${name})`,
    position,
  ];
  const attribute = slot ? ` ${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}="${slot}"` : '';
  const space = directive ? `${escapeHtml(directive)}<br><br><br>` : slot ? '<br><br>' : '';
  const alignment = slot ? 'center' : 'right';
  const formattedLines = lines.flatMap((line, index) =>
    line ? [formatDocumentSignatureLine(line, typography[index] ?? typography[0])] : []
  );
  return `<p style="text-align:${alignment}"${attribute}>${space}${formattedLines.join('<br>')}</p>`;
}

export function documentSignatureSlotHtml(
  signer: Pick<z.infer<typeof DocumentSignerSchema>, 'name' | 'position' | 'personId'>,
  slotId: string,
  directive?: string,
  typography?: readonly DocumentSignatureTypography[]
) {
  const slot = readDocumentSignatureSlot(`${slotId}:${signer.personId ?? ''}`);
  return slot ? signatureParagraph(signer.name, signer.position, slot, directive, typography) : '';
}

function documentSignatureHtml(content: DocumentContent) {
  if (!content.signers) return signatureParagraph(content.authorName, content.authorPosition);
  return content.signers
    .filter(({ name }) => name.trim())
    .map(({ name, position }) => signatureParagraph(name, position))
    .join('');
}

export function getDocumentSigningError(content: Pick<DocumentContent, 'bodyHtml' | 'signers'>) {
  const selected = content.signers?.filter(({ name }) => name.trim()) ?? [];
  if (!selected.length) return undefined;

  const missingRoles = selected.filter(({ role }) => !role);
  if (missingRoles.length) {
    return `กรุณาเลือกหน้าที่ในการลงนามของ ${missingRoles.map(({ name }) => name).join(', ')}`;
  }

  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
  const legacySignatures = new Map<string, number>();
  const signaturesByPerson = new Map<string, number>();
  const usedSlots = new Set<string>();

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

      const textValue = normalize(textFrom(node));
      const slot = readDocumentSignatureSlot(
        tree.getAttrList(node).find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)?.value
      );
      if (slot) {
        if (!textValue || usedSlots.has(slot)) continue;
        usedSlots.add(slot);
        const personId = slot.split(':')[1];
        signaturesByPerson.set(personId, (signaturesByPerson.get(personId) ?? 0) + 1);
      } else {
        const signature = textValue.match(/^ลงชื่อ \.{3,} (.+)$/)?.[1];
        if (signature) legacySignatures.set(signature, (legacySignatures.get(signature) ?? 0) + 1);
      }
    }
  }

  collect(parseFragment(content.bodyHtml ?? '').childNodes);
  const missing = selected.filter(({ name, position, personId }) => {
    const accountCount = personId ? (signaturesByPerson.get(personId) ?? 0) : 0;
    if (personId && accountCount) {
      signaturesByPerson.set(personId, accountCount - 1);
      return false;
    }

    const signatureText = normalize(`(${name}) ${position}`);
    const legacyCount = legacySignatures.get(signatureText) ?? 0;
    if (!legacyCount) return true;
    legacySignatures.set(signatureText, legacyCount - 1);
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
    line('ที่', toThaiDigits(content.documentNumber)),
    line('วันที่', date),
    line('เรื่อง', content.subject),
    line('เรียน', content.recipient),
    documentEditorText(content.body, undefined, true),
    ...content.sections.flatMap(({ title, text: sectionText }) => [
      `<p><strong>${escapeHtml(title)}</strong></p>`,
      documentEditorText(sectionText, undefined, true),
    ]),
    documentSignatureHtml(content),
  ].join('');
}
