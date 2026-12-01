import { Mark, Extension } from '@tiptap/react';

import { readDocumentBulletStyle, DOCUMENT_BULLET_ATTRIBUTE } from 'src/lib/document-bullets';
import { readDocumentTextStyles, DOCUMENT_PARAGRAPH_FLAGS } from 'src/lib/document-text-format';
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
  readDocumentListGap,
  readDocumentNumbering,
  readDocumentListIndent,
  DOCUMENT_LIST_GAP_ATTRIBUTE,
  DOCUMENT_NUMBERING_ATTRIBUTE,
  DOCUMENT_LIST_INDENT_ATTRIBUTE,
} from 'src/lib/document-numbering';
import {
  readDocumentBlockKey,
  readDocumentSignatureSlot,
  readDocumentSignatureDate,
  readDocumentDirectiveBlock,
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_DATE_ATTRIBUTE,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';

export const DocumentDirectiveLine = Mark.create({
  name: 'documentDirectiveLine',
  priority: 110,
  addAttributes() {
    return {
      line: { default: null, rendered: false },
      alignment: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [{
      tag: `span[${DIRECTIVE_LINE_ATTRIBUTE}]`,
      getAttrs: (element) => {
        const line = readDirectiveLine(element.getAttribute(DIRECTIVE_LINE_ATTRIBUTE));
        if (!line) return false;
        return {
          line,
          alignment: readDirectiveLineAlignment(element.getAttribute(DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE)),
        };
      },
    }];
  },
  renderHTML({ mark }) {
    const alignment = readDirectiveLineAlignment(mark.attrs.alignment);
    return ['span', {
      [DIRECTIVE_LINE_ATTRIBUTE]: mark.attrs.line,
      ...(alignment && { [DIRECTIVE_LINE_ALIGNMENT_ATTRIBUTE]: alignment, style: `text-align:${alignment}` }),
    }, 0];
  },
});

export const DocumentTextFormat = Mark.create({
  name: 'documentTextFormat',
  priority: 101,
  addAttributes() {
    return {
      fontSize: { default: null, rendered: false },
      color: { default: null, rendered: false },
      backgroundColor: { default: null, rendered: false },
      fontFamily: { default: null, rendered: false },
      fontWeight: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'span[style]',
        getAttrs: (element) => {
          const { fontSize, color, backgroundColor, fontFamily, fontWeight } = readDocumentTextStyles(
            element.getAttribute('style') ?? ''
          );
          return fontSize || color || backgroundColor || fontFamily || fontWeight
            ? { fontSize, color, backgroundColor, fontFamily, fontWeight }
            : false;
        },
      },
    ];
  },
  renderHTML({ mark }) {
    const { fontSize, color, backgroundColor, fontFamily, fontWeight } = mark.attrs;
    const style = [
      fontSize && `font-size:${fontSize}px`,
      color && `color:${color}`,
      backgroundColor && `background-color:${backgroundColor}`,
      fontFamily && `font-family:${fontFamily}`,
      fontWeight && `font-weight:${fontWeight}`,
    ]
      .filter(Boolean)
      .join(';');
    return ['span', { style }, 0];
  },
});

export const DocumentParagraphFormat = Extension.create({
  name: 'documentParagraphFormat',
  addGlobalAttributes() {
    const spacingAttributes = Object.fromEntries(
      (
        [
          ['lineHeight', 'line-height', ''],
          ['marginBefore', 'margin-top', 'px'],
          ['marginAfter', 'margin-bottom', 'px'],
        ] as const
      ).map(([name, property, unit]) => [
        name,
        {
          default: null,
          parseHTML: (element: HTMLElement) =>
            readDocumentTextStyles(element.getAttribute('style') ?? '')[name] ?? null,
          renderHTML: (attrs: Record<string, unknown>) =>
            attrs[name] == null ? {} : { style: `${property}:${attrs[name]}${unit}` },
        },
      ])
    );
    const flagAttributes = Object.fromEntries(
      Object.entries(DOCUMENT_PARAGRAPH_FLAGS).map(([name, attribute]) => [
        name,
        {
          default: false,
          parseHTML: (element: HTMLElement) => element.getAttribute(attribute) === 'true',
          renderHTML: (attrs: Record<string, unknown>) =>
            attrs[name] === true ? { [attribute]: 'true' } : {},
        },
      ])
    );

    return [
      {
        types: ['paragraph'],
        attributes: {
          directiveBlock: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) =>
              readDocumentDirectiveBlock(
                element.getAttribute(DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE)
              ) ?? null,
            renderHTML: ({ directiveBlock, signatureSlot }) => {
              const key =
                !readDocumentSignatureSlot(signatureSlot) &&
                readDocumentDirectiveBlock(directiveBlock);
              return key ? { [DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE]: key } : {};
            },
          },
          signatureDate: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) =>
              readDocumentSignatureDate(element.getAttribute(DOCUMENT_SIGNATURE_DATE_ATTRIBUTE)) ??
              null,
            renderHTML: ({ signatureDate, signatureSlot, directiveBlock }) => {
              const date =
                readDocumentBlockKey({ signatureSlot, directiveBlock }) &&
                readDocumentSignatureDate(signatureDate);
              return date ? { [DOCUMENT_SIGNATURE_DATE_ATTRIBUTE]: date } : {};
            },
          },
          signaturePosition: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) => {
              const value = element.getAttribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE);
              return readDocumentSignaturePosition(value) ? value : null;
            },
            renderHTML: ({ signaturePosition, signatureSlot, directiveBlock }) => {
              const position = readDocumentBlockKey({ signatureSlot, directiveBlock })
                ? readDocumentSignaturePosition(signaturePosition)
                : undefined;
              if (!position) return {};
              return {
                [DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE]: signaturePosition,
                style: `--signature-page:${position.page};--signature-x:${position.x}cm;--signature-y:${position.y}cm${position.width ? `;--signature-width:${position.width}cm` : ''}`,
              };
            },
          },
          signatureSlot: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) =>
              readDocumentSignatureSlot(element.getAttribute(DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)),
            renderHTML: ({ signatureSlot }) => {
              const slot = readDocumentSignatureSlot(signatureSlot);
              return slot ? { [DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE]: slot } : {};
            },
          },
        },
      },
      {
        types: ['paragraph', 'heading'],
        attributes: {
          ...spacingAttributes,
          ...flagAttributes,
          sectionOrientation: {
            default: null,
            keepOnSplit: false,
            parseHTML: (element: HTMLElement) =>
              readDocumentSectionOrientation(element.getAttribute(DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE)),
            renderHTML: ({ sectionOrientation }) => {
              const orientation = readDocumentSectionOrientation(sectionOrientation);
              return orientation ? { [DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE]: orientation } : {};
            },
          },
        },
      },
      {
        types: ['bulletList'],
        attributes: {
          bulletStyle: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              readDocumentBulletStyle(element.getAttribute(DOCUMENT_BULLET_ATTRIBUTE))?.value ??
              null,
            renderHTML: ({ bulletStyle }) => {
              const style = readDocumentBulletStyle(bulletStyle);
              return style ? { [DOCUMENT_BULLET_ATTRIBUTE]: style.value } : {};
            },
          },
        },
      },
      {
        types: ['orderedList'],
        attributes: {
          listGap: {
            default: 0,
            parseHTML: (element) =>
              readDocumentListGap(element.getAttribute(DOCUMENT_LIST_GAP_ATTRIBUTE)) ?? 0,
            renderHTML: ({ listGap }) =>
              listGap
                ? {
                    [DOCUMENT_LIST_GAP_ATTRIBUTE]: listGap,
                    style: `--document-list-gap:${listGap}cm`,
                  }
                : {},
          },
          listIndent: {
            default: 0,
            parseHTML: (element) =>
              readDocumentListIndent(element.getAttribute(DOCUMENT_LIST_INDENT_ATTRIBUTE)) ?? 0,
            renderHTML: ({ listIndent }) =>
              listIndent
                ? {
                    [DOCUMENT_LIST_INDENT_ATTRIBUTE]: listIndent,
                    style: `margin-inline-start:${listIndent}cm`,
                  }
                : {},
          },
          numbering: {
            default: 'decimal',
            parseHTML: (element) =>
              readDocumentNumbering(element.getAttribute(DOCUMENT_NUMBERING_ATTRIBUTE)) ??
              'decimal',
            renderHTML: ({ numbering }) => ({ [DOCUMENT_NUMBERING_ATTRIBUTE]: numbering }),
          },
        },
      },
    ];
  },
});
