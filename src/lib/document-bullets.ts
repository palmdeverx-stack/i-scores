export const DOCUMENT_BULLET_ATTRIBUTE = 'data-bullet-style';

export const DOCUMENT_BULLET_STYLES = [
  { value: 'classic', label: 'วงกลม', markers: ['●', '○', '▪'] },
  { value: 'diamond', label: 'ข้าวหลามตัด', markers: ['❖', '➢', '▪'] },
  { value: 'square', label: 'สี่เหลี่ยม', markers: ['▫', '▫', '▫'] },
  { value: 'arrow', label: 'ลูกศร', markers: ['➜', '◆', '●'] },
  { value: 'star', label: 'ดาว', markers: ['★', '○', '▪'] },
  { value: 'pointer', label: 'หัวลูกศร', markers: ['➢', '○', '▪'] },
] as const;

export type DocumentBulletStyle = (typeof DOCUMENT_BULLET_STYLES)[number];

export function readDocumentBulletStyle(value?: string | null) {
  return DOCUMENT_BULLET_STYLES.find((style) => style.value === value);
}

export const DOCUMENT_BULLET_MARKER_PATHS: Record<DocumentBulletStyle['markers'][number], string> =
  {
    '●': 'M5 1a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
    '○': 'M5 1a4 4 0 1 0 0 8 4 4 0 1 0 0-8 M5 2a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
    '▪': 'M2 2h6v6H2z',
    '▫': 'M1.5 1.5h7v7h-7z M2.5 2.5h5v5h-5z',
    '◆': 'M5 0.5 9.5 5 5 9.5.5 5z',
    '❖': 'M5 0 7 2 5 4 3 2z M8 3l2 2-2 2-2-2z M5 6l2 2-2 2-2-2z M2 3l2 2-2 2-2-2z',
    '➢': 'M0 1 10 5 0 9 3.5 5z M2 2.8 4.5 5h3z',
    '➜': 'M0 4h6L4 2l1-1 4.5 4L5 9 4 8l2-2H0z',
    '★': 'M5 .4 6.4 3.6 10 4 7.3 6.3 8.1 9.8 5 8 1.9 9.8 2.7 6.3 0 4 3.6 3.6z',
  };
