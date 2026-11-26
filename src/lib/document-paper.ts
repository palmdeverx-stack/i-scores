export const DOCUMENT_MARGIN_OPTIONS = ['template', 'narrow', 'normal', 'wide'] as const;

export type DocumentMargin = (typeof DOCUMENT_MARGIN_OPTIONS)[number];

export const DOCUMENT_MARGINS_CM = { narrow: 1.27, normal: 2.54, wide: 3.18 };

export const CM_TO_POINTS = 72 / 2.54;
export const A4_PORTRAIT_WIDTH_CM = 21;
export const A4_PORTRAIT_HEIGHT_CM = 29.7;

export const DOCUMENT_PAPER_SIZES = {
  A4: { width: A4_PORTRAIT_WIDTH_CM, height: A4_PORTRAIT_HEIGHT_CM },
  A5: { width: 14.8, height: 21 },
  LETTER: { width: 21.59, height: 27.94 },
  LEGAL: { width: 21.59, height: 35.56 },
} as const;

export const DOCUMENT_PAPER_SIZE_OPTIONS = ['A4', 'A5', 'LETTER', 'LEGAL'] as const;
export const DOCUMENT_PAPER_ORIENTATIONS = ['portrait', 'landscape'] as const;

export type DocumentPaperSize = (typeof DOCUMENT_PAPER_SIZE_OPTIONS)[number];
export type DocumentPaperOrientation = (typeof DOCUMENT_PAPER_ORIENTATIONS)[number];

export const DOCUMENT_HEADER_MIN_HEIGHT_CM = 1.5;
export const DOCUMENT_HEADER_LINE_HEIGHT = 1.25;
export const DOCUMENT_HEADER_MAX_LINES = 20;
export const DOCUMENT_HEADER_DEFAULT_TOP_CM = 2;
export const DOCUMENT_PAGE_DEFAULT_TOP_CM = 2;
export const DOCUMENT_HEADER_BOTTOM_PX = 8;
export const DOCUMENT_HEADER_TEXT_LIMIT = 240;

export const DOCUMENT_HEADER_ALIGNMENTS = ['left', 'center', 'right'] as const;

export const DOCUMENT_PAGE_NUMBER_ATTRIBUTE = 'data-document-page-number';
export const DOCUMENT_PAGE_NUMBER_FIELD_HTML = `<span ${DOCUMENT_PAGE_NUMBER_ATTRIBUTE}="true"></span>`;
export const DOCUMENT_PAGE_NUMBER_POSITIONS = ['header', 'footer'] as const;
export const DOCUMENT_FOOTER_EDIT_AREA_PX = 48;
export const DOCUMENT_FOOTER_NUMBER_SPACE_PX = 32;

export type DocumentPageNumber = {
  position: (typeof DOCUMENT_PAGE_NUMBER_POSITIONS)[number];
  showFirstPage: boolean;
  start: number;
  inline?: boolean;
};

export const DEFAULT_DOCUMENT_PAGE_NUMBER: DocumentPageNumber = {
  position: 'header',
  showFirstPage: true,
  start: 1,
};

export type DocumentPageHeader = {
  text: string;
  differentFirstPage: boolean;
  firstPageText: string;
  html?: string;
  firstPageHtml?: string;
  alignment?: (typeof DOCUMENT_HEADER_ALIGNMENTS)[number];
  showPageNumber?: boolean;
  pageNumber?: DocumentPageNumber;
  topMarginCm?: number;
  bottomMarginCm?: number;
  horizontalMargins?: DocumentHorizontalMargins;
};

export const EMPTY_DOCUMENT_PAGE_HEADER: DocumentPageHeader = {
  text: '',
  differentFirstPage: false,
  firstPageText: '',
};

export function getDocumentHeaderText(header: DocumentPageHeader, page: number) {
  return page === 1 && header.differentFirstPage ? header.firstPageText : header.text;
}

export function getDocumentPageNumber(
  header: DocumentPageHeader,
  page: number,
  position: DocumentPageNumber['position']
) {
  const settings = header.pageNumber ?? DEFAULT_DOCUMENT_PAGE_NUMBER;
  return header.showPageNumber &&
    settings.position === position &&
    (page !== 1 || settings.showFirstPage)
    ? String(settings.start + page - 1)
    : null;
}

export function getLegacyHeaderPageNumber(
  header: DocumentPageHeader,
  page: number,
  position: DocumentPageNumber['position'] = 'header'
) {
  return header.pageNumber?.inline ? null : getDocumentPageNumber(header, page, position);
}

export function resolveDocumentHeaderPageNumbers(
  html: string,
  header: DocumentPageHeader,
  page: number,
  position: DocumentPageNumber['position'] = 'header'
) {
  return html.replaceAll(
    DOCUMENT_PAGE_NUMBER_FIELD_HTML,
    getDocumentPageNumber(header, page, position) ?? ''
  );
}

export function getDocumentHeaderDisplayText(
  header: DocumentPageHeader,
  page: number,
  position: DocumentPageNumber['position'] = 'header'
) {
  const text = getDocumentHeaderText(header, page);
  return [text, getLegacyHeaderPageNumber(header, page, position)].filter(Boolean).join('\n');
}

export function getDocumentHeaderHtml(header: DocumentPageHeader, page: number) {
  return page === 1 && header.differentFirstPage ? header.firstPageHtml : header.html;
}

export function hasDocumentHeader(
  header?: DocumentPageHeader,
  position: DocumentPageNumber['position'] = 'header'
) {
  return Boolean(
    header &&
    (getDocumentPageNumber(header, 2, position) !== null ||
      header.html ||
      header.text.trim() ||
      (header.differentFirstPage && (header.firstPageHtml || header.firstPageText.trim())))
  );
}
export const MAX_DOCUMENT_HORIZONTAL_MARGIN_CM = 6;
export const TEMPLATE_HORIZONTAL_MARGINS_CM = {
  left: 60 / CM_TO_POINTS,
  right: 45 / CM_TO_POINTS,
};

export type DocumentVerticalMargins = { top: number; bottom: number };

export const MAX_DOCUMENT_VERTICAL_MARGIN_CM = 6;

export type DocumentHorizontalMargins = { left: number; right: number };

export function resolveDocumentHorizontalMargins(
  preset: DocumentMargin,
  custom?: DocumentHorizontalMargins
): DocumentHorizontalMargins {
  if (custom) return custom;
  if (preset === 'template') return TEMPLATE_HORIZONTAL_MARGINS_CM;
  const margin = DOCUMENT_MARGINS_CM[preset];
  return { left: margin, right: margin };
}

export function resolveDocumentVerticalMargins(
  preset: DocumentMargin,
  custom?: DocumentVerticalMargins
): DocumentVerticalMargins {
  if (custom) return custom;
  if (preset === 'template') return { top: DOCUMENT_PAGE_DEFAULT_TOP_CM, bottom: (24 * 2.54) / 96 };
  const margin = DOCUMENT_MARGINS_CM[preset];
  return { top: margin, bottom: margin };
}
