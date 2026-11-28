import type { DocumentFontFamily } from './document-text-format';

import { escapeHtml } from './escape-html';
import { formatElectronicSignatureDate } from './document-electronic-signatures';
import { readDocumentImageSource, DIRECTIVE_SIGNATURE_IMAGE_ALT } from './document-image';
import { DOCUMENT_FONT_FACES, DOCUMENT_FONT_SIZES, DOCUMENT_FONT_FAMILIES, DEFAULT_DOCUMENT_FONT_FAMILY } from './document-text-format';
import {
  readDocumentSignatureDate,
  readDocumentDirectiveBlock,
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_DATE_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from './document-signature-slot';

export const DIRECTIVE_ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;
export type DirectiveAlignment = (typeof DIRECTIVE_ALIGNMENTS)[number];

export const DIRECTIVE_TEXT_TRANSFORMS = ['uppercase', 'lowercase', 'capitalize'] as const;

export type DirectiveTextFormatting = {
  fontFamily?: DocumentFontFamily;
  fontWeight?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string | null;
  backgroundColor?: string | null;
  transform?: (typeof DIRECTIVE_TEXT_TRANSFORMS)[number];
  link?: string;
};

export const DIRECTIVE_LINE_ATTRIBUTE = 'data-document-directive-line';
export const DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE = 'data-document-directive-line-alignment';

export type DirectiveLineFormat = {
  alignment?: DirectiveAlignment;
  fontSize?: number;
  formatting?: DirectiveTextFormatting;
};

export function readDirectiveLine(value?: string | null) {
  return value && /^(?:addressee|title|detail-\d{1,4}|assignee|signed-name|signature-date|block-date)$/.test(value) ? value : undefined;
}

export function readDirectiveLineAlignment(value?: string | null) {
  return DIRECTIVE_ALIGNMENTS.find((alignment) => alignment === value);
}

export function isDirectiveColor(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export function isDocumentLink(value: string) {
  if (value.length > 2048) return false;
  const url = URL.parse(value);
  return Boolean(url && ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol));
}

export function isDirectiveFontSize(size: number) {
  return Number.isFinite(size) && size >= DOCUMENT_FONT_SIZES[0] && size <= DOCUMENT_FONT_SIZES.at(-1)!;
}

export function documentDirectiveBlockHtml({
  id,
  name,
  assignee,
  details,
  addressee,
  signatureImage,
  signatureDate,
  signedByName,
  position,
  blockDate,
  alignment = 'center',
  fontSize,
  formatting,
  lineFormats,
}: {
  id: string;
  name: string;
  assignee: string;
  details?: string;
  addressee?: string;
  signatureImage?: string;
  signatureDate?: string;
  signedByName?: string;
  position?: string;
  blockDate?: string;
  alignment?: DirectiveAlignment;
  fontSize?: number;
  formatting?: DirectiveTextFormatting;
  lineFormats?: Record<string, DirectiveLineFormat>;
}) {
  if (!readDocumentDirectiveBlock(id)) return '';
  const lines = [
    ...(addressee ? [{ id: 'addressee', value: `เรียน ${addressee}` }] : []),
    { id: 'title', value: name },
    ...(details?.split(/\r?\n/).map((value, index) => ({ id: `detail-${index}`, value })) ?? []),
    { id: 'assignee', value: `ผู้รับผิดชอบ ${assignee}` },
  ];
  const image = readDocumentImageSource(signatureImage);
  const date = readDocumentSignatureDate(blockDate);
  const positionAttribute = readDocumentSignaturePosition(position)
    ? ` ${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}="${position}"`
    : '';
  const dateAttribute = date ? ` ${DOCUMENT_SIGNATURE_DATE_ATTRIBUTE}="${date}"` : '';
  const textAlign = DIRECTIVE_ALIGNMENTS.includes(alignment) ? alignment : 'center';
  function renderLine({ id: lineId, value }: { id: string; value: string }) {
    if (!value) return '';
    const line = lineFormats?.[lineId];
    const { bold, italic, underline, strike, color, backgroundColor, transform, link, fontFamily, fontWeight } =
      line ? line.formatting ?? {} : formatting ?? {};
    const lineSize = line ? line.fontSize : fontSize;
    const lineAlign = readDirectiveLineAlignment(line?.alignment);
    const family = DOCUMENT_FONT_FAMILIES.find((option) => option === fontFamily);
    const weight = DOCUMENT_FONT_FACES[family ?? DEFAULT_DOCUMENT_FONT_FAMILY].weights
      .find((option) => option === fontWeight);
    const styles = [
      lineSize && isDirectiveFontSize(lineSize) && `font-size:${lineSize}px`,
      family && `font-family:${family}`,
      !bold && weight && `font-weight:${weight}`,
      color && isDirectiveColor(color) && `color:${color}`,
      backgroundColor && isDirectiveColor(backgroundColor) && `background-color:${backgroundColor}`,
    ].filter(Boolean).join(';');
    const href = link && isDocumentLink(link) ? escapeHtml(link) : undefined;
    if (transform === 'uppercase') value = value.toUpperCase();
    if (transform === 'lowercase') value = value.toLowerCase();
    if (transform === 'capitalize') {
      value = value.replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, prefix, letter) =>
        prefix + letter.toUpperCase()
      );
    }

    let html = escapeHtml(value);
    if (styles) html = `<span style="${styles}">${html}</span>`;
    if (bold) html = `<strong>${html}</strong>`;
    if (italic) html = `<em>${html}</em>`;
    if (underline) html = `<u>${html}</u>`;
    if (strike) html = `<s>${html}</s>`;
    if (href) html = `<a href="${href}">${html}</a>`;
    const alignmentAttr = lineAlign ? ` ${DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE}="${lineAlign}"` : '';
    return `<span ${DIRECTIVE_LINE_ATTRIBUTE}="${lineId}"${alignmentAttr}>${html}</span>`;
  }

  const content = [
    ...lines.map(renderLine),
    ...(image
      ? [`<img src="${escapeHtml(image)}" alt="${DIRECTIVE_SIGNATURE_IMAGE_ALT}" width="150" height="39">`]
      : []),
    ...(signedByName ? [renderLine({ id: 'signed-name', value: `ลงชื่อ ${signedByName}` })] : []),
    ...(signatureDate
      ? [renderLine({ id: 'signature-date', value: formatElectronicSignatureDate(signatureDate) })]
      : []),
    ...(date && date !== signatureDate
      ? [renderLine({ id: 'block-date', value: formatElectronicSignatureDate(date) })]
      : []),
  ];
  return `<p ${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}="${id}"${positionAttribute}${dateAttribute} style="text-align:${textAlign}">${content.join('<br>')}</p>`;
}

export function appendDocumentDirectiveBlocks(
  content: { bodyHtml?: string; body?: string },
  blocks: string[]
) {
  const original =
    content.bodyHtml ??
    (content.body ?? '')
      .split(/\r?\n/)
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join('');
  return original + blocks.join('');
}
