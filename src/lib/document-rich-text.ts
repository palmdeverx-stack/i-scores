import type { DefaultTreeAdapterTypes } from 'parse5';
import type { DocumentTableCellFormat } from 'src/lib/document-table';

import { parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { escapeHtml } from 'src/lib/escape-html';
import { readDocumentImageSource, readDocumentImageDimension } from 'src/lib/document-image';
import { readDocumentBulletStyle, DOCUMENT_BULLET_ATTRIBUTE } from 'src/lib/document-bullets';
import {
  DOCUMENT_PAGE_NUMBER_ATTRIBUTE,
  DOCUMENT_PAGE_NUMBER_FIELD_HTML,
} from 'src/lib/document-paper';
import {
  readDocumentSectionOrientation,
  DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE,
} from 'src/lib/document-page-sections';
import {
  readDirectiveLine,
  DIRECTIVE_LINE_ATTRIBUTE,
  readDirectiveLineAlignment,
  DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE,
} from 'src/lib/document-directive-block';
import {
  readTableEdge,
  readTableSpan,
  readPp5TableKey,
  readTableRowHeight,
  PP5_TABLE_ATTRIBUTE,
  readTableCellFormat,
  readTableColumnWidths,
  DOCUMENT_TABLE_EDGE_ATTRIBUTES,
  DOCUMENT_TABLE_CELL_ATTRIBUTES,
  DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE,
} from 'src/lib/document-table';
import {
  readDocumentSignatureSlot,
  readDocumentSignatureDate,
  readDocumentDirectiveBlock,
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_DATE_ATTRIBUTE,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';

import {
  DOCUMENT_TAB_ATTRIBUTE,
  readDocumentTextStyles,
  DOCUMENT_PARAGRAPH_FLAGS,
} from './document-text-format';
import {
  readDocumentListGap,
  readDocumentNumbering,
  readDocumentListIndent,
  DOCUMENT_LIST_GAP_ATTRIBUTE,
  DOCUMENT_NUMBERING_ATTRIBUTE,
  DOCUMENT_LIST_INDENT_ATTRIBUTE,
} from './document-numbering';
import {
  readDocumentField,
  isMultiDocumentField,
  DOCUMENT_FIELD_ATTRIBUTE,
  readDocumentFieldDateValue,
  readDocumentFieldSelections,
  DOCUMENT_FIELD_KIND_ATTRIBUTE,
  DOCUMENT_FIELD_LABEL_ATTRIBUTE,
  DOCUMENT_FIELD_PROMPT_ATTRIBUTE,
  DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE,
  DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE,
  DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE,
  DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE,
  DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE,
} from './document-fields';

const allowedTags = new Set([
  'p',
  'br',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ol',
  'ul',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'code',
  'pre',
  'hr',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
]);
const blockedTags = new Set(['script', 'style', 'template', 'iframe', 'object', 'embed']);
const textBlocks = /^(p|h[1-6]|pre)$/;

function escapeSpacedText(text: string, leading: boolean, trailing: boolean): string {
  let spaced = text.replaceAll('\t', '\u00a0'.repeat(4));
  spaced = spaced.replace(/ {2,}/g, (run) => `${'\u00a0'.repeat(run.length - 1)} `);
  if (leading) spaced = spaced.replace(/^ /, '\u00a0');
  if (trailing) spaced = spaced.replace(/ $/, '\u00a0');
  return escapeHtml(spaced).replaceAll('\u00a0', '&nbsp;');
}

export function sanitizeDocumentRichText(html: string, preserveSpacing = false): string {
  let hasText = false;

  function render(
    node: DefaultTreeAdapterTypes.ChildNode,
    depth: number,
    inTextBlock = false,
    leading = false,
    trailing = false
  ): string {
    if (depth > 64) return '';
    if (tree.isTextNode(node)) {
      const text = tree.getTextNodeContent(node);
      if (text.trim()) hasText = true;
      return preserveSpacing && inTextBlock
        ? escapeSpacedText(text, leading, trailing)
        : escapeHtml(text);
    }
    if (!tree.isElementNode(node) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml')
      return '';

    const tag = tree.getTagName(node);
    if (blockedTags.has(tag)) return '';
    if (
      preserveSpacing &&
      inTextBlock &&
      tag === 'span' &&
      tree
        .getAttrList(node)
        .some(({ name, value }) => name === DOCUMENT_TAB_ATTRIBUTE && value === 'true')
    ) {
      hasText = true;
      return `<span ${DOCUMENT_TAB_ATTRIBUTE}="true"></span>`;
    }
    if (
      preserveSpacing &&
      inTextBlock &&
      tag === 'span' &&
      tree
        .getAttrList(node)
        .some(({ name, value }) => name === DOCUMENT_PAGE_NUMBER_ATTRIBUTE && value === 'true')
    ) {
      hasText = true;
      return DOCUMENT_PAGE_NUMBER_FIELD_HTML;
    }
    if (tag === 'img') {
      const attributes = tree.getAttrList(node);
      const attribute = (name: string) => attributes.find((item) => item.name === name)?.value;
      const src = readDocumentImageSource(attribute('src'));
      const width = readDocumentImageDimension(attribute('width'));
      const height = readDocumentImageDimension(attribute('height'));
      if (!src || !width || !height) return '';
      hasText = true;
      return `<img src="${src}" width="${width}" height="${height}" alt="${escapeHtml((attribute('alt') ?? '').slice(0, 200))}">`;
    }
    if (tag === 'br' || tag === 'hr') return `<${tag}>`;
    if (tag === 'td' || tag === 'th') hasText = true;

    const children = tree.getChildNodes(node);
    const startsTextBlock = textBlocks.test(tag);
    const content = children
      .map((child, index) =>
        render(
          child,
          depth + 1,
          inTextBlock || startsTextBlock,
          (leading || startsTextBlock) && index === 0,
          (trailing || startsTextBlock) && index === children.length - 1
        )
      )
      .join('');
    if (tag === 'div') {
      const attributes = tree.getAttrList(node);
      const id = readDocumentDirectiveBlock(
        attributes.find(({ name }) => name === DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE)?.value
      );
      const position = attributes.find(({ name }) => name === DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE)?.value;
      if (id && position && readDocumentSignaturePosition(position)) {
        return `<div ${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}="${id}" ${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}="${position}">${content}</div>`;
      }
    }
    if (!allowedTags.has(tag)) return content;

    const attributes = tree.getAttrList(node);
    const style = attributes.find((attribute) => attribute.name === 'style')?.value;
    const {
      textAlign,
      lineHeight,
      fontSize,
      color,
      backgroundColor,
      fontFamily,
      fontWeight,
      marginBefore,
      marginAfter,
    } = readDocumentTextStyles(style);
    const formatting = (
      tag === 'span'
        ? [
            fontSize && `font-size:${fontSize}px`,
            color && `color:${color}`,
            backgroundColor && `background-color:${backgroundColor}`,
            fontFamily && `font-family:${fontFamily}`,
            fontWeight && `font-weight:${fontWeight}`,
          ]
        : [
            textAlign && `text-align:${textAlign}`,
            lineHeight && `line-height:${lineHeight}`,
            marginBefore !== undefined && `margin-top:${marginBefore}px`,
            marginAfter !== undefined && `margin-bottom:${marginAfter}px`,
          ]
    )
      .filter(Boolean)
      .join(';');
    const field = tag === 'span' ? readDocumentField(
      attributes.find(({ name }) => name === DOCUMENT_FIELD_ATTRIBUTE)?.value,
      attributes.find(({ name }) => name === DOCUMENT_FIELD_LABEL_ATTRIBUTE)?.value,
      attributes.find(({ name }) => name === DOCUMENT_FIELD_KIND_ATTRIBUTE)?.value,
      attributes.find(({ name }) => name === DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE)?.value,
      attributes.find(({ name }) => name === DOCUMENT_FIELD_PROMPT_ATTRIBUTE)?.value,
      attributes.find(({ name }) => name === DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE)?.value,
      attributes.find(({ name }) => name === DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE)?.value
    ) : undefined;
    if (tag === 'span' && !formatting && !field) return content;
    const fieldDateValue = field?.kind === 'date'
      ? readDocumentFieldDateValue(attributes.find(({ name }) => name === DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE)?.value)
      : undefined;
    const fieldSelections = field && isMultiDocumentField(field.kind)
      ? readDocumentFieldSelections(attributes.find(({ name }) => name === DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE)?.value)
      : [];
    const fieldAttrs = field
      ? ` ${DOCUMENT_FIELD_ATTRIBUTE}="${field.key}" ${DOCUMENT_FIELD_KIND_ATTRIBUTE}="${field.kind}" ${DOCUMENT_FIELD_LABEL_ATTRIBUTE}="${escapeHtml(field.label)}"${field.presentation ? ` ${DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE}="${field.presentation}"` : ''}${field.prompt ? ` ${DOCUMENT_FIELD_PROMPT_ATTRIBUTE}="${escapeHtml(field.prompt)}"` : ''}${field.dateDisplay ? ` ${DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE}="${field.dateDisplay}"` : ''}${fieldDateValue ? ` ${DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE}="${fieldDateValue}"` : ''}${field.optionSource ? ` ${DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE}="${field.optionSource}"` : ''}${fieldSelections.length ? ` ${DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE}="${escapeHtml(JSON.stringify(fieldSelections))}"` : ''}`
      : '';
    const attrs = formatting ? ` style="${formatting}"` : '';
    const start =
      tag === 'ol'
        ? tree.getAttrList(node).find((attribute) => attribute.name === 'start')?.value
        : undefined;
    const orderedListStart = start && /^\d{1,6}$/.test(start) ? ` start="${start}"` : '';
    const numbering =
      tag === 'ol'
        ? readDocumentNumbering(
            attributes.find((attribute) => attribute.name === DOCUMENT_NUMBERING_ATTRIBUTE)?.value
          )
        : undefined;
    const orderedListFormat = numbering ? ` ${DOCUMENT_NUMBERING_ATTRIBUTE}="${numbering}"` : '';
    const listIndent =
      tag === 'ol'
        ? readDocumentListIndent(
            attributes.find((attribute) => attribute.name === DOCUMENT_LIST_INDENT_ATTRIBUTE)?.value
          )
        : undefined;
    const orderedListIndent = listIndent
      ? ` ${DOCUMENT_LIST_INDENT_ATTRIBUTE}="${listIndent}"`
      : '';
    const listGap =
      tag === 'ol'
        ? readDocumentListGap(
            attributes.find((attribute) => attribute.name === DOCUMENT_LIST_GAP_ATTRIBUTE)?.value
          )
        : undefined;
    const orderedListGap = listGap ? ` ${DOCUMENT_LIST_GAP_ATTRIBUTE}="${listGap}"` : '';
    const attribute = (name: string) => attributes.find((item) => item.name === name)?.value;
    let tableAttributes = '';
    if (tag === 'td' || tag === 'th') {
      const columnSpan = readTableSpan(attribute('colspan'));
      const rowSpan = readTableSpan(attribute('rowspan'));
      const widths = readTableColumnWidths(attribute('colwidth'));
      if (columnSpan > 1) tableAttributes += ` colspan="${columnSpan}"`;
      if (rowSpan > 1) tableAttributes += ` rowspan="${rowSpan}"`;
      if (widths.length === columnSpan) tableAttributes += ` colwidth="${widths.join(',')}"`;
      for (const [name, attr] of Object.entries(DOCUMENT_TABLE_CELL_ATTRIBUTES)) {
        const value = readTableCellFormat(name as DocumentTableCellFormat, attribute(attr));
        if (value !== undefined) tableAttributes += ` ${attr}="${value}"`;
      }
    } else if (tag === 'tr') {
      const height = readTableRowHeight(attribute(DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE));
      if (height) tableAttributes += ` ${DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE}="${height}"`;
    } else if (tag === 'table') {
      const pp5TableKey = readPp5TableKey(attribute(PP5_TABLE_ATTRIBUTE));
      if (pp5TableKey) tableAttributes += ` ${PP5_TABLE_ATTRIBUTE}="${pp5TableKey}"`;
      for (const name of Object.values(DOCUMENT_TABLE_EDGE_ATTRIBUTES)) {
        const edge = readTableEdge(attribute(name));
        if (edge) tableAttributes += ` ${name}="${edge}"`;
      }
    }
    const paragraphFlags = /^(p|h[1-6])$/.test(tag)
      ? Object.values(DOCUMENT_PARAGRAPH_FLAGS)
          .filter((name) => attributes.some((attr) => attr.name === name && attr.value === 'true'))
          .map((name) => ` ${name}="true"`)
          .join('')
      : '';
    const slot =
      tag === 'p'
        ? readDocumentSignatureSlot(attribute(DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE))
        : undefined;
    const bulletStyle =
      tag === 'ul' ? readDocumentBulletStyle(attribute(DOCUMENT_BULLET_ATTRIBUTE)) : undefined;
    const bulletAttribute = bulletStyle
      ? ` ${DOCUMENT_BULLET_ATTRIBUTE}="${bulletStyle.value}"`
      : '';
    const directiveBlock =
      tag === 'p' && !slot
        ? readDocumentDirectiveBlock(attribute(DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE))
        : undefined;
    const directiveAttribute = directiveBlock
      ? ` ${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}="${directiveBlock}"`
      : '';
    const signatureDate =
      slot || directiveBlock
        ? readDocumentSignatureDate(attribute(DOCUMENT_SIGNATURE_DATE_ATTRIBUTE))
        : undefined;
    const dateAttribute = signatureDate
      ? ` ${DOCUMENT_SIGNATURE_DATE_ATTRIBUTE}="${signatureDate}"`
      : '';
    const signaturePosition =
      slot || directiveBlock ? attribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE) : undefined;
    const positionAttribute = readDocumentSignaturePosition(signaturePosition)
      ? ` ${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}="${signaturePosition}"`
      : '';
    const directiveLine = tag === 'span' ? readDirectiveLine(attribute(DIRECTIVE_LINE_ATTRIBUTE)) : undefined;
    const directiveLineAlignment = directiveLine
      ? readDirectiveLineAlignment(attribute(DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE))
      : undefined;
    const directiveLineAttrs = directiveLine
      ? ` ${DIRECTIVE_LINE_ATTRIBUTE}="${directiveLine}"${directiveLineAlignment ? ` ${DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE}="${directiveLineAlignment}"` : ''}`
      : '';
    const sectionOrientation = depth === 0 && /^(p|h[1-6])$/.test(tag)
      ? readDocumentSectionOrientation(attribute(DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE))
      : undefined;
    const sectionAttribute = sectionOrientation
      ? ` ${DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE}="${sectionOrientation}"`
      : '';
    const signatureAttribute = slot ? ` ${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}="${slot}"` : '';
    return `<${tag}${attrs}${fieldAttrs}${signatureAttribute}${directiveAttribute}${directiveLineAttrs}${dateAttribute}${positionAttribute}${bulletAttribute}${orderedListStart}${orderedListFormat}${orderedListIndent}${orderedListGap}${paragraphFlags}${sectionAttribute}${tableAttributes}>${content}</${tag}>`;
  }

  const result = tree
    .getChildNodes(parseFragment(html))
    .map((node) => render(node, 0))
    .join('');
  return hasText ? result : '';
}

export function documentEditorText(
  value: string,
  format?: 'html',
  preserveSpacing = false
): string {
  if (!value) return '';
  if (format === 'html') return sanitizeDocumentRichText(value, preserveSpacing);
  return value
    .split(/\r\n?|\n/)
    .map(
      (line) =>
        `<p>${
          preserveSpacing
            ? escapeSpacedText(line, true, true)
            : escapeHtml(line).replace(/^ +/, (spaces) => '&nbsp;'.repeat(spaces.length))
        }</p>`
    )
    .join('');
}
