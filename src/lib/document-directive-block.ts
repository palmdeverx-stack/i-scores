import type { DefaultTreeAdapterTypes } from 'parse5';
import type { DocumentFontFamily } from './document-text-format';

import { parseFragment, defaultTreeAdapter } from 'parse5';

import { escapeHtml } from './escape-html';
import { formatElectronicSignatureDate } from './document-electronic-signatures';
import { readDocumentImageSource, DIRECTIVE_SIGNATURE_IMAGE_ALT } from './document-image';
import {
  CSS_PX_TO_POINTS,
  DOCUMENT_FONT_FACES,
  DOCUMENT_FONT_SIZES,
  DOCUMENT_FONT_FAMILIES,
  readDocumentTextStyles,
  DEFAULT_DOCUMENT_FONT_FAMILY,
} from './document-text-format';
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

export function readDirectiveTextTransform(style?: string) {
  const value = style
    ?.match(/(?:^|;)\s*text-transform:\s*(uppercase|lowercase|capitalize)\s*(?:;|$)/i)?.[1]
    ?.toLowerCase();
  return DIRECTIVE_TEXT_TRANSFORMS.find((transform) => transform === value);
}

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
  return value &&
    /^(?:addressee|title|detail-\d{1,4}|assignee|signed-name|signature-date|block-date)$/.test(
      value
    )
    ? value
    : undefined;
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
  return (
    Number.isFinite(size) && size >= DOCUMENT_FONT_SIZES[0] && size <= DOCUMENT_FONT_SIZES.at(-1)!
  );
}

const legacyDirectiveBlockKeys: Record<string, string> = {
  departmentHead: '00000000-0000-4000-8000-000000000001',
  deputyDirector: '00000000-0000-4000-8000-000000000002',
  director: '00000000-0000-4000-8000-000000000003',
};

export function directiveBlockKey(id: string) {
  return legacyDirectiveBlockKeys[id] ?? id;
}

const directiveTextTags = new Set([
  'p',
  'br',
  'span',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'a',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
]);

export function cleanDirectiveBlockText(html: string) {
  function clean(node: DefaultTreeAdapterTypes.ChildNode): string {
    if (defaultTreeAdapter.isTextNode(node)) return escapeHtml(node.value);
    if (
      !defaultTreeAdapter.isElementNode(node) ||
      node.namespaceURI !== 'http://www.w3.org/1999/xhtml'
    )
      return '';
    const { tagName, attrs, childNodes } = node;
    if (tagName === 'script' || tagName === 'style') return '';
    const children = childNodes.map(clean).join('');
    if (!directiveTextTags.has(tagName)) return children;
    if (tagName === 'br') return '<br>';
    const rawStyle = attrs.find(({ name }) => name === 'style')?.value;
    const format = readDocumentTextStyles(rawStyle);
    const transform = readDirectiveTextTransform(rawStyle);
    const style = [
      transform && `text-transform:${transform}`,
      format.fontSize && `font-size:${format.fontSize}px`,
      format.fontFamily && `font-family:${format.fontFamily}`,
      format.fontWeight && `font-weight:${format.fontWeight}`,
      format.color && `color:${format.color}`,
      format.backgroundColor && `background-color:${format.backgroundColor}`,
      format.textAlign && `text-align:${format.textAlign}`,
      format.lineHeight && `line-height:${format.lineHeight}`,
      format.marginBefore !== undefined && `margin-top:${format.marginBefore}px`,
      format.marginAfter !== undefined && `margin-bottom:${format.marginAfter}px`,
    ]
      .filter(Boolean)
      .join(';');
    const href = tagName === 'a' ? attrs.find(({ name }) => name === 'href')?.value : undefined;
    return `<${tagName}${style ? ` style="${escapeHtml(style)}"` : ''}${href && isDocumentLink(href) ? ` href="${escapeHtml(href)}"` : ''}>${children}</${tagName}>`;
  }

  return parseFragment(html).childNodes.map(clean).join('');
}

export const INCOMING_DIRECTIVE_FONT_FAMILY = 'TH Sarabun New';
export const INCOMING_DIRECTIVE_FONT_SIZE = Number((16 / CSS_PX_TO_POINTS).toFixed(2));

export const INCOMING_DIRECTIVE_BLOCK_WIDTH_PT = 280;
export const INCOMING_DIRECTIVE_BLOCK_PADDING_PT = 15;
export const INCOMING_DIRECTIVE_BLOCK_TOP_PT = 33;
export const INCOMING_DIRECTIVE_BLOCK_BOTTOM_PT = 8;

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
  blockTextHtml,
  blockTextIncludesAssignee,
  signatureCaptionHtml,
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
  blockTextHtml?: string;
  blockTextIncludesAssignee?: boolean;
  signatureCaptionHtml?: string;
  alignment?: DirectiveAlignment;
  fontSize?: number;
  formatting?: DirectiveTextFormatting;
  lineFormats?: Record<string, DirectiveLineFormat>;
}) {
  const blockId = readDocumentDirectiveBlock(directiveBlockKey(id));
  if (!blockId) return '';
  const lines = [
    ...(addressee ? [{ id: 'addressee', value: `เรียน ${addressee}` }] : []),
    ...(!blockTextHtml
      ? [
          { id: 'title', value: name },
          ...(details?.split(/\r?\n/).map((value, index) => ({ id: `detail-${index}`, value })) ??
            []),
        ]
      : []),
    ...(!blockTextHtml || !blockTextIncludesAssignee
      ? [{ id: 'assignee', value: `ผู้รับผิดชอบ ${assignee}` }]
      : []),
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
    const {
      bold,
      italic,
      underline,
      strike,
      color,
      backgroundColor,
      transform,
      link,
      fontFamily,
      fontWeight,
    } = line ? (line.formatting ?? {}) : (formatting ?? {});
    const lineSize = line ? line.fontSize : fontSize;
    const lineAlign = readDirectiveLineAlignment(line?.alignment);
    const family = DOCUMENT_FONT_FAMILIES.find((option) => option === fontFamily);
    const weight = DOCUMENT_FONT_FACES[family ?? DEFAULT_DOCUMENT_FONT_FAMILY].weights.find(
      (option) => option === fontWeight
    );
    const styles = [
      lineSize && isDirectiveFontSize(lineSize) && `font-size:${lineSize}px`,
      family && `font-family:${family}`,
      !bold && weight && `font-weight:${weight}`,
      color && isDirectiveColor(color) && `color:${color}`,
      backgroundColor && isDirectiveColor(backgroundColor) && `background-color:${backgroundColor}`,
    ]
      .filter(Boolean)
      .join(';');
    const href = link && isDocumentLink(link) ? escapeHtml(link) : undefined;
    if (transform === 'uppercase') value = value.toUpperCase();
    if (transform === 'lowercase') value = value.toLowerCase();
    if (transform === 'capitalize') {
      value = value.replace(
        /(^|[^\p{L}\p{N}])(\p{L})/gu,
        (_, prefix, letter) => prefix + letter.toUpperCase()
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
      ? [
          `<img src="${escapeHtml(image)}" alt="${DIRECTIVE_SIGNATURE_IMAGE_ALT}" width="150" height="39">`,
        ]
      : []),
    ...(signatureCaptionHtml === undefined && signedByName
      ? [renderLine({ id: 'signed-name', value: `ลงชื่อ ${signedByName}` })]
      : []),
    ...(signatureCaptionHtml === undefined && signatureDate
      ? [renderLine({ id: 'signature-date', value: formatElectronicSignatureDate(signatureDate) })]
      : []),
    ...(signatureCaptionHtml === undefined && date && date !== signatureDate
      ? [renderLine({ id: 'block-date', value: formatElectronicSignatureDate(date) })]
      : []),
  ];
  const prefix =
    blockTextHtml && addressee ? `<p style="text-align:${textAlign}">${content.shift()}</p>` : '';
  const body = blockTextHtml ? cleanDirectiveBlockText(blockTextHtml) : '';
  const suffix = content.length
    ? `<p ${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}="${blockId}"${positionAttribute}${dateAttribute} style="text-align:${textAlign}">${content.join('<br>')}</p>`
    : '';
  return prefix + body + suffix + cleanDirectiveBlockText(signatureCaptionHtml ?? '');
}

export function positionedIncomingDirectiveHtml(
  block: Parameters<typeof documentDirectiveBlockHtml>[0]
) {
  const id = readDocumentDirectiveBlock(directiveBlockKey(block.id));
  if (!id || !block.position || !readDocumentSignaturePosition(block.position)) return '';
  const html = documentDirectiveBlockHtml({ ...block, position: undefined });
  return `<div ${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}="${id}" ${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}="${block.position}">${html}</div>`;
}

export function incomingDirectiveBlockHtml(
  entry: Omit<Parameters<typeof documentDirectiveBlockHtml>[0], 'name' | 'assignee'> & {
    label: string;
    assignees: string[];
  },
  editableTextOnly = false
) {
  return documentDirectiveBlockHtml({
    ...entry,
    name: entry.label,
    assignee: entry.assignees.join(', '),
    ...(editableTextOnly && {
      addressee: undefined,
      signatureImage: undefined,
      signedByName: undefined,
      signatureDate: undefined,
      blockDate: undefined,
      signatureCaptionHtml: undefined,
    }),
    fontSize: INCOMING_DIRECTIVE_FONT_SIZE,
    formatting: { fontFamily: INCOMING_DIRECTIVE_FONT_FAMILY },
  });
}

export function incomingDirectiveSignatureCaption(entry: {
  signedByName?: string;
  signatureDate?: string;
  blockDate?: string;
  signatureCaptionHtml?: string;
}) {
  if (entry.signatureCaptionHtml !== undefined)
    return cleanDirectiveBlockText(entry.signatureCaptionHtml);
  const lines = [
    entry.signedByName && `ลงชื่อ ${entry.signedByName}`,
    entry.signatureDate && formatElectronicSignatureDate(entry.signatureDate),
    entry.blockDate &&
      entry.blockDate !== entry.signatureDate &&
      formatElectronicSignatureDate(entry.blockDate),
  ].filter((line): line is string => Boolean(line));
  return lines.length
    ? `<p style="text-align:center">${lines.map(escapeHtml).join('<br>')}</p>`
    : '';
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
