import { Mark, Extension } from '@tiptap/react';

import { readDocumentTextStyles, DOCUMENT_PARAGRAPH_FLAGS } from 'src/lib/document-text-format';
import {
  readDocumentListGap,
  readDocumentNumbering,
  readDocumentListIndent,
  DOCUMENT_LIST_GAP_ATTRIBUTE,
  DOCUMENT_NUMBERING_ATTRIBUTE,
  DOCUMENT_LIST_INDENT_ATTRIBUTE,
} from 'src/lib/document-numbering';

export const DocumentTextFormat = Mark.create({
  name: 'documentTextFormat',
  addAttributes() {
    return {
      fontSize: { default: null, rendered: false },
      color: { default: null, rendered: false },
      backgroundColor: { default: null, rendered: false },
      fontFamily: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'span[style]',
        getAttrs: (element) => {
          const { fontSize, color, backgroundColor, fontFamily } = readDocumentTextStyles(
            element.getAttribute('style') ?? ''
          );
          return fontSize || color || backgroundColor || fontFamily
            ? { fontSize, color, backgroundColor, fontFamily }
            : false;
        },
      },
    ];
  },
  renderHTML({ mark }) {
    const { fontSize, color, backgroundColor, fontFamily } = mark.attrs;
    const style = [
      fontSize && `font-size:${fontSize}px`,
      color && `color:${color}`,
      backgroundColor && `background-color:${backgroundColor}`,
      fontFamily && `font-family:${fontFamily}`,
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
      { types: ['paragraph', 'heading'], attributes: { ...spacingAttributes, ...flagAttributes } },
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
