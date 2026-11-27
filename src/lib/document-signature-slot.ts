export const DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER = '[ยศและลายมือชื่อ]';
export const DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE = 'data-document-signature-slot';
export const DOCUMENT_SIGNATURE_LINE_HEIGHT = 1.5;

const SIGNATURE_SLOT_PATTERN =
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function readDocumentSignatureSlot(value?: string | null) {
  return value && SIGNATURE_SLOT_PATTERN.test(value) ? value : undefined;
}

export const DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE = 'data-document-signature-position';

export type DocumentSignaturePosition = { page: number; x: number; y: number; width?: number };

export function readDocumentSignaturePosition(
  value?: string | null
): DocumentSignaturePosition | undefined {
  if (
    !value ||
    !/^\d{1,4}:\d{1,2}(?:\.\d{1,2})?:\d{1,2}(?:\.\d{1,2})?(?::\d{1,2}(?:\.\d{1,2})?)?$/.test(value)
  )
    return undefined;
  const [page, x, y, width] = value.split(':').map(Number);
  return page > 0 && x <= 36 && y <= 36 && (width === undefined || (width > 0 && width <= 36))
    ? { page, x, y, width }
    : undefined;
}

export const DOCUMENT_SIGNATURE_DATE_ATTRIBUTE = 'data-document-signature-date';

export function readDocumentSignatureDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

export const DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE = 'data-document-directive-block';

export function readDocumentDirectiveBlock(value?: string | null) {
  return value && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value) ? value : undefined;
}

export function readDocumentBlockKey(attrs?: { signatureSlot?: string; directiveBlock?: string }) {
  return (
    readDocumentSignatureSlot(attrs?.signatureSlot) ??
    readDocumentDirectiveBlock(attrs?.directiveBlock)
  );
}
