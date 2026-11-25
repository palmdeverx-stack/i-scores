export const DOCUMENT_NUMBERING_OPTIONS = [
  { value: 'decimal', label: 'เลขอารบิก' },
  { value: 'thai', label: 'เลขไทย' },
  { value: 'upper-alpha', label: 'อักษรอังกฤษตัวใหญ่' },
  { value: 'lower-alpha', label: 'อักษรอังกฤษตัวเล็ก' },
  { value: 'thai-alpha', label: 'อักษรไทย' },
] as const;

export type DocumentNumbering = (typeof DOCUMENT_NUMBERING_OPTIONS)[number]['value'];

export const DOCUMENT_NUMBERING_ATTRIBUTE = 'data-numbering';
export const DOCUMENT_LIST_INDENT_ATTRIBUTE = 'data-list-indent';
export const DOCUMENT_LIST_GAP_ATTRIBUTE = 'data-list-gap';
export const MAX_DOCUMENT_LIST_INDENT_CM = 6;
export const MAX_DOCUMENT_LIST_GAP_CM = 3;
export const THAI_LIST_LETTERS = 'กขคฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ';

export function readDocumentNumbering(value?: string | null): DocumentNumbering | undefined {
  return DOCUMENT_NUMBERING_OPTIONS.find((option) => option.value === value)?.value;
}

function readListDistance(value: string | null | undefined, max: number): number | undefined {
  if (!value || !/^\d+(?:\.\d{1,2})?$/.test(value)) return undefined;
  const indent = Number(value);
  return indent <= max ? indent : undefined;
}

export const readDocumentListIndent = (value?: string | null) =>
  readListDistance(value, MAX_DOCUMENT_LIST_INDENT_CM);

export const readDocumentListGap = (value?: string | null) =>
  readListDistance(value, MAX_DOCUMENT_LIST_GAP_CM);

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

export function toThaiDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => THAI_DIGITS[Number(digit)]);
}

export function toArabicDigits(value: string): string {
  return value.replace(/[๐-๙]/g, (digit) => String(THAI_DIGITS.indexOf(digit)));
}

export function formatDocumentListNumber(
  number: number,
  format: DocumentNumbering = 'decimal'
): string {
  if (format === 'thai') {
    return toThaiDigits(number);
  }
  if (format === 'decimal' || number < 1) return String(number);

  const alphabet =
    format === 'thai-alpha'
      ? THAI_LIST_LETTERS
      : format === 'upper-alpha'
        ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        : 'abcdefghijklmnopqrstuvwxyz';

  let value = number;
  let label = '';
  while (value > 0) {
    value -= 1;
    label = alphabet[value % alphabet.length] + label;
    value = Math.floor(value / alphabet.length);
  }
  return label;
}
