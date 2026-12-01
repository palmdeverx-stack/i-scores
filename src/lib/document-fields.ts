import type { DocumentMasterSourceKey } from './document-master-sources';

import { z } from 'zod';

import { isDocumentMasterSource, DOCUMENT_MASTER_SOURCES } from './document-master-sources';

export const DOCUMENT_FIELD_ATTRIBUTE = 'data-document-field';
export const DOCUMENT_FIELD_LABEL_ATTRIBUTE = 'data-document-field-label';
export const DOCUMENT_FIELD_KIND_ATTRIBUTE = 'data-document-field-kind';
export const DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE = 'data-document-field-presentation';
export const DOCUMENT_FIELD_PROMPT_ATTRIBUTE = 'data-document-field-prompt';
export const DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE = 'data-document-field-date-display';
export const DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE = 'data-document-field-date-value';
export const DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE = 'data-document-field-option-source';
export const DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE = 'data-document-field-selections';
export const DOCUMENT_FIELDS_QUERY_KEY = 'document-fields';

export const DOCUMENT_CUSTOM_FIELD_LABELS = {
  text: 'Field.Text',
  date: 'Field.DatePicker',
  datetime: 'Field.DateTimePicker',
  time: 'Field.TimePicker',
  textarea: 'Field.Text (multiline, rows={4})',
  autocomplete: 'Field.Autocomplete',
  'number-input': 'Field.NumberInput',
  'phone-input': 'Field.Phone',
  checkbox: 'Field.Checkbox',
  switch: 'Field.Switch',
  slider: 'Field.Slider',
  rating: 'Field.Rating',
  code: 'Field.Code',
  'country-select': 'Field.CountrySelect',
  select: 'Field.Select',
  'radio-group': 'Field.RadioGroup',
  'multi-select': 'Field.MultiSelect',
  'multi-checkbox': 'Field.MultiCheckbox',
  'multi-switch': 'Field.MultiSwitch',
  editor: 'Field.Editor',
} as const;

export type CustomDocumentFieldKind = keyof typeof DOCUMENT_CUSTOM_FIELD_LABELS;
const customKinds = Object.keys(DOCUMENT_CUSTOM_FIELD_LABELS) as CustomDocumentFieldKind[];

export const documentFieldKindSchema = z.enum([
  'references',
  'phone',
  'department',
  'recipient',
  'number',
  ...customKinds,
]);

export function isMultiDocumentField(kind: string) {
  return kind === 'multi-select' || kind === 'multi-checkbox' || kind === 'multi-switch';
}

export function requiresDocumentFieldSource(kind: string) {
  return (
    isMultiDocumentField(kind) ||
    kind === 'autocomplete' ||
    kind === 'select' ||
    kind === 'radio-group'
  );
}

export function supportsDocumentFieldOptionSource(kind: DocumentFieldKind) {
  return (
    requiresDocumentFieldSource(kind) ||
    kind === 'text' ||
    kind === 'textarea' ||
    kind === 'references' ||
    kind === 'phone' ||
    kind === 'department' ||
    kind === 'recipient'
  );
}

export function readDocumentFieldSelections(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw || raw.length > 2000) return [];
  try {
    return z.array(z.string()).safeParse(JSON.parse(raw)).data ?? [];
  } catch {
    return [];
  }
}

export const documentFieldDateDisplaySchema = z.enum([
  'full',
  'day',
  'month',
  'year',
  'day-month',
  'day-year',
  'month-year',
]);

export const DOCUMENT_FIELD_DATE_PARTS = ['day', 'month', 'year'] as const;

export function getDocumentFieldDateParts(
  display?: z.infer<typeof documentFieldDateDisplaySchema>
) {
  return !display || display === 'full'
    ? [...DOCUMENT_FIELD_DATE_PARTS]
    : DOCUMENT_FIELD_DATE_PARTS.filter((part) => display.split('-').includes(part));
}

export function readDocumentFieldDateValue(value: unknown) {
  return z.iso.date().safeParse(value).data;
}

export const DOCUMENT_FIELD_OPTION_SOURCES = {
  manual: 'พิมพ์เอง',
  ...Object.fromEntries(
    Object.entries(DOCUMENT_MASTER_SOURCES).map(([key, source]) => [key, source.label])
  ),
};

export type DocumentFieldOptionSource = 'manual' | DocumentMasterSourceKey;

export const documentFieldOptionSourceSchema = z.custom<DocumentFieldOptionSource>(
  (value) => value === 'manual' || isDocumentMasterSource(value),
  'ชุดข้อมูลหลักไม่ถูกต้อง'
);

export const documentFieldSchema = z
  .object({
    key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    label: z.string().trim().min(1).max(150),
    kind: documentFieldKindSchema,
    active: z.boolean(),
    presentation: z.enum(['details', 'dialog', 'both']).optional(),
    prompt: z.string().trim().max(150).optional(),
    dateDisplay: documentFieldDateDisplaySchema.optional(),
    optionSource: documentFieldOptionSourceSchema.optional(),
  })
  .refine(
    ({ kind, optionSource }) =>
      !requiresDocumentFieldSource(kind) || Boolean(optionSource && optionSource !== 'manual'),
    { path: ['optionSource'], message: 'กรุณาเลือกชุดข้อมูลหลัก' }
  );

export type DocumentField = z.infer<typeof documentFieldSchema>;
export type DocumentFieldKind = DocumentField['kind'];

export const DEFAULT_DOCUMENT_DATE_FIELDS: DocumentField[] = [
  {
    key: 'calendar-date',
    label: 'วันเดือนปี',
    kind: 'date',
    active: true,
    presentation: 'both',
    dateDisplay: 'full',
  },
  {
    key: 'effective-date',
    label: 'วันที่มีผลบังคับใช้',
    kind: 'date',
    active: true,
    presentation: 'both',
    dateDisplay: 'full',
  },
  {
    key: 'buddhist-year',
    label: 'ปี พ.ศ.',
    kind: 'date',
    active: true,
    presentation: 'both',
    dateDisplay: 'year',
  },
];

export const DEFAULT_DOCUMENT_FIELDS: DocumentField[] = [
  { key: 'references', label: 'หนังสือที่อ้างถึง (ถ้ามี)', kind: 'references', active: true },
  { key: 'phone', label: 'หมายเลขโทรศัพท์', kind: 'phone', active: true },
  { key: 'department', label: 'ส่วนราชการเจ้าของเรื่อง', kind: 'department', active: true },
  { key: 'recipient', label: 'ผู้รับหนังสือ', kind: 'recipient', active: true },
  { key: 'number', label: 'เลขที่หนังสือ', kind: 'number', active: true },
  ...DEFAULT_DOCUMENT_DATE_FIELDS,
];

export function readDocumentField(
  key: unknown,
  label: unknown,
  kind: unknown,
  presentation?: unknown,
  prompt?: unknown,
  dateDisplay?: unknown,
  optionSource?: unknown
) {
  return documentFieldSchema.safeParse({
    key,
    label,
    kind,
    active: true,
    presentation: presentation ?? undefined,
    prompt: prompt ?? undefined,
    dateDisplay: dateDisplay ?? undefined,
    optionSource: optionSource ?? undefined,
  }).data;
}

export function getDocumentFieldPresentation(field: Pick<DocumentField, 'kind' | 'presentation'>) {
  return field.presentation ?? (isCustomDocumentField(field.kind) ? 'details' : 'both');
}

export function getDocumentFieldPrompt(field: Pick<DocumentField, 'label' | 'prompt'>) {
  return field.prompt || field.label.replace(/^\[(.*)\]$/, '$1');
}

export function isDocumentOrderIssuerField(field: Pick<DocumentField, 'label' | 'prompt'>) {
  return [field.label, field.prompt].some(
    (text) => text && /ชื่อส่วนราชการ.*ออกคำสั่ง/u.test(text)
  );
}

export function isCustomDocumentField(kind: DocumentFieldKind): kind is CustomDocumentFieldKind {
  return Object.hasOwn(DOCUMENT_CUSTOM_FIELD_LABELS, kind);
}

export function documentFieldPlaceholder(label: string) {
  return label.startsWith('[') && label.endsWith(']') ? label : `[${label}]`;
}
