import type { DocumentPageHeader } from './document-paper';

export const MEMO_CONFIDENTIALITY_SLOT = '\u2060';
export const MEMO_URGENCY_SLOT = '\u2063';
export const MEMO_LABEL_COLOR = '#cc0000';

const confidentialityExample = '[ชั้นความลับ (ถ้ามี)]';
const urgencyExample = '[ชั้นความเร็ว (ถ้ามี)]';

export function normalizeMemoLabels(text: string) {
  return text
    .replaceAll(confidentialityExample, MEMO_CONFIDENTIALITY_SLOT)
    .replaceAll(urgencyExample, MEMO_URGENCY_SLOT);
}

export function stripEmptyMemoLabels(text: string) {
  return normalizeMemoLabels(text).replace(/[\u2060\u2063]/g, '');
}

export function mapMemoPageLabels(
  section: DocumentPageHeader | undefined,
  transform: (text: string) => string
) {
  if (!section) return section;
  return {
    ...section,
    text: transform(section.text),
    firstPageText: transform(section.firstPageText),
    html: section.html === undefined ? undefined : transform(section.html),
    firstPageHtml:
      section.firstPageHtml === undefined ? undefined : transform(section.firstPageHtml),
  };
}
