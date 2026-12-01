export const DOCUMENT_OBEC_LOGO_ALT = 'ตรา สพฐ.';
export const DOCUMENT_SCHOOL_LOGO_ALT = 'ตราโรงเรียน';
export const DOCUMENT_GARUDA_IMAGE_ALT = 'ตราครุฑ';
export const DIRECTIVE_SIGNATURE_IMAGE_ALT = 'ลายเซ็นกำกับการเกษียน';
export const DOCUMENT_BODY_HTML_LIMIT = 120_000;
export const DOCUMENT_IMAGE_DATA_LIMIT = 64_000;
export const DOCUMENT_IMAGE_UPLOAD_LIMIT = 5 * 1024 * 1024;

export function readDocumentImageSource(value?: string | null) {
  if (!value || value.length > DOCUMENT_IMAGE_DATA_LIMIT) return undefined;
  return /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[a-z0-9+/]+={0,2}$/i.test(value)
    ? value
    : undefined;
}

export function readDocumentImageDimension(value?: string | null) {
  if (!value || !/^[1-9][0-9]{0,2}$/.test(value)) return undefined;
  return Number(value);
}
