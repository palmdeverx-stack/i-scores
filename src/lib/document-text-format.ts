export const DOCUMENT_FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 24, 30, 36, 48, 60, 72, 96];
export const DEFAULT_DOCUMENT_FONT_SIZE = 16;
export const DOCUMENT_HEADING_FONT_SIZES = [40, 32, 24, 20, 18, 17] as const;
export const DEFAULT_DOCUMENT_FONT_FAMILY = 'Sarabun';
export const DOCUMENT_FONT_FAMILIES = [
  'TH Sarabun New',
  'TH Sarabun PSK',
  DEFAULT_DOCUMENT_FONT_FAMILY,
  'LINE Seed Sans TH',
] as const;
export type DocumentFontFamily = (typeof DOCUMENT_FONT_FAMILIES)[number];
export const DOCUMENT_FONT_FACES = {
  'TH Sarabun New': { file: 'THSarabunNew', weights: [400, 700] },
  'TH Sarabun PSK': { file: 'THSarabunPSK', weights: [400, 700] },
  Sarabun: { file: 'Sarabun', weights: [100, 200, 300, 400, 500, 600, 700, 800] },
  'LINE Seed Sans TH': { file: 'LINESeedSansTH', weights: [100, 400, 700] },
} satisfies Record<DocumentFontFamily, { file: string; weights: number[] }>;

export const DOCUMENT_FONT_WEIGHTS: Record<number, { file: string; label: string }> = {
  100: { file: 'Thin', label: 'บางที่สุด' },
  200: { file: 'ExtraLight', label: 'บางพิเศษ' },
  300: { file: 'Light', label: 'บาง' },
  400: { file: 'Regular', label: 'ปกติ' },
  500: { file: 'Medium', label: 'ปานกลาง' },
  600: { file: 'SemiBold', label: 'กึ่งหนา' },
  700: { file: 'Bold', label: 'หนา' },
  800: { file: 'ExtraBold', label: 'หนาพิเศษ' },
};

export const DOCUMENT_LINE_HEIGHTS = [1, 1.15, 1.5, 2];
export const DEFAULT_DOCUMENT_LINE_HEIGHT = 1.15;
export const DEFAULT_DOCUMENT_PARAGRAPH_AFTER = 0;
export const CSS_PX_TO_POINTS = 72 / 96;
export const DOCUMENT_TAB_ATTRIBUTE = 'data-document-tab';
export const DOCUMENT_TAB_WIDTH_CM = 1;

export const DOCUMENT_PARAGRAPH_FLAGS = {
  keepNext: 'data-keep-next',
  keepTogether: 'data-keep-together',
  allowOrphans: 'data-allow-orphans',
  pageBreakBefore: 'data-page-break-before',
} as const;

export function isDocumentLineHeight(value: number) {
  return Number.isFinite(value) && value >= 0.5 && value <= 4;
}

export function isDocumentParagraphSpacing(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= 96;
}

function readDocumentColor(value?: string) {
  if (value && /^#[0-9a-f]{6}$/.test(value)) return value;

  const rgb = value?.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
  const channels = rgb?.slice(1).map(Number);
  return channels?.every((channel) => channel <= 255)
    ? `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
    : undefined;
}

export function readDocumentTextStyles(style = '') {
  const values = new Map(
    style.split(';').map((declaration) => {
      const [property, value] = declaration.split(':');
      return [property.trim().toLowerCase(), value?.trim().toLowerCase()];
    })
  );
  const size = values.get('font-size')?.match(/^(\d+(?:\.\d{1,2})?)(px|pt)$/);
  const fontSizePx = size ? Number(size[1]) / (size[2] === 'pt' ? CSS_PX_TO_POINTS : 1) : 0;
  const color = readDocumentColor(values.get('color'));
  const backgroundColor = readDocumentColor(values.get('background-color'));
  const family = values.get('font-family')?.replace(/^['"]|['"]$/g, '');
  const fontFamily = DOCUMENT_FONT_FAMILIES.find((name) => name.toLowerCase() === family);
  const weight = Number(values.get('font-weight'));
  const fontWeight = DOCUMENT_FONT_FACES[
    fontFamily ?? DEFAULT_DOCUMENT_FONT_FAMILY
  ].weights.includes(weight)
    ? weight
    : undefined;
  const align = values.get('text-align');
  const lineHeight = Number(values.get('line-height'));
  const readSpacing = (property: string) => {
    const match = values.get(property)?.match(/^(\d+)px$/);
    const value = match ? Number(match[1]) : NaN;
    return isDocumentParagraphSpacing(value) ? value : undefined;
  };
  const textAlign: 'left' | 'center' | 'right' | 'justify' | undefined =
    align === 'left' || align === 'center' || align === 'right' || align === 'justify'
      ? align
      : undefined;
  return {
    fontSize:
      fontSizePx >= DOCUMENT_FONT_SIZES[0] && fontSizePx <= DOCUMENT_FONT_SIZES.at(-1)!
        ? Number(fontSizePx.toFixed(2))
        : undefined,
    color,
    backgroundColor,
    fontFamily,
    fontWeight,
    textAlign,
    lineHeight: isDocumentLineHeight(lineHeight) ? Number(lineHeight.toFixed(2)) : undefined,
    marginBefore: readSpacing('margin-top'),
    marginAfter: readSpacing('margin-bottom'),
  };
}
