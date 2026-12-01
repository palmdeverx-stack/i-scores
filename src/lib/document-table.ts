export const PP5_TABLE_ATTRIBUTE = 'data-pp5-table';
const PP5_TABLE_KEYS = [
  'grade-summary',
  'attributes-summary',
  'reading-summary',
  'assessment-summary',
  'activity-summary',
  'student-scores',
] as const;

export function readPp5TableKey(value: unknown) {
  return PP5_TABLE_KEYS.find((key) => key === value);
}

export const DOCUMENT_TABLE_EDGE_ATTRIBUTES = {
  left: 'data-table-left',
  right: 'data-table-right',
} as const;

export type DocumentTableEdge = keyof typeof DOCUMENT_TABLE_EDGE_ATTRIBUTES;
export const DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE = 'data-table-row-height';
export const MIN_DOCUMENT_TABLE_ROW_HEIGHT = 24;
export const MAX_DOCUMENT_TABLE_ROW_HEIGHT = 1100;
export const DOCUMENT_TABLE_BORDER_WIDTHS = [0, 1, 2, 3, 4];
export const DOCUMENT_TABLE_BORDER_STYLES = ['solid', 'dashed', 'dotted'] as const;
export const DOCUMENT_TABLE_VERTICAL_ALIGNMENTS = ['top', 'middle', 'bottom'] as const;
export const DOCUMENT_TABLE_CELL_ATTRIBUTES = {
  cellFill: 'data-cell-fill',
  cellBorderColor: 'data-cell-border-color',
  cellBorderWidth: 'data-cell-border-width',
  cellBorderStyle: 'data-cell-border-style',
  cellVerticalAlign: 'data-cell-vertical-align',
} as const;
export type DocumentTableCellFormat = keyof typeof DOCUMENT_TABLE_CELL_ATTRIBUTES;

export function readTableCellFormat(name: DocumentTableCellFormat, value?: string | null) {
  if (value == null || value === '') return undefined;
  if (name === 'cellBorderWidth') {
    const width = Number(value);
    return DOCUMENT_TABLE_BORDER_WIDTHS.includes(width) ? width : undefined;
  }
  if (name === 'cellBorderStyle') {
    return DOCUMENT_TABLE_BORDER_STYLES.find((style) => style === value);
  }
  if (name === 'cellVerticalAlign') {
    return DOCUMENT_TABLE_VERTICAL_ALIGNMENTS.find((alignment) => alignment === value);
  }
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}

export function readTableRowHeight(value?: string | null): number | undefined {
  const height = value && /^\d{2,4}$/.test(value) ? Number(value) : 0;
  return height >= MIN_DOCUMENT_TABLE_ROW_HEIGHT && height <= MAX_DOCUMENT_TABLE_ROW_HEIGHT
    ? height
    : undefined;
}

export function readTableEdge(value?: string | null) {
  const edge = value && /^-?\d{1,4}$/.test(value) ? Number(value) : 0;
  return Math.max(-800, Math.min(800, edge));
}

export function readTableSpan(value?: string | null) {
  return value && /^(?:[2-9]|[1-4]\d|50)$/.test(value) ? Number(value) : 1;
}

export function readTableColumnWidths(value?: string | null) {
  if (!value || !/^\d{1,4}(,\d{1,4}){0,49}$/.test(value)) return [];
  const widths = value.split(',').map(Number);
  return widths.every((width) => width <= 1600) ? widths : [];
}
