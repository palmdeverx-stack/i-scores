import type { Editor } from '@tiptap/react';
import type { DocumentField } from 'src/lib/document-fields';
import type { DocumentPageHeader } from 'src/lib/document-paper';

import { toThaiDigits } from 'src/lib/document-numbering';
import { CSS_PX_TO_POINTS } from 'src/lib/document-text-format';
import { formatElectronicSignatureDate } from 'src/lib/document-electronic-signatures';
import {
  MEMO_LABEL_COLOR,
  MEMO_URGENCY_SLOT,
  MEMO_CONFIDENTIALITY_SLOT,
} from 'src/lib/document-memo-labels';
import {
  readDocumentField,
  isMultiDocumentField,
  isCustomDocumentField,
  documentFieldPlaceholder,
  getDocumentFieldDateParts,
  readDocumentFieldDateValue,
  readDocumentFieldSelections,
} from 'src/lib/document-fields';

const memoLabelFontSizePx = Number((20 / CSS_PX_TO_POINTS).toFixed(2));
const confidentialityPlaceholder = MEMO_CONFIDENTIALITY_SLOT;
const urgencyPlaceholder = MEMO_URGENCY_SLOT;
const confidentialityText = /^(\s*)(\u2060|ลับ(?:มาก|ที่สุด)?)(\s*)$/;

function updateConfidentiality(section: DocumentPageHeader, value: string) {
  const replace = (text: string) => text.replace(confidentialityText, `$1${value}$3`);
  const emphasized = (text: string) =>
    `<strong><span style="color: ${MEMO_LABEL_COLOR}; font-size: ${memoLabelFontSizePx}px">${replace(text)}</span></strong>`;
  const replaceHtml = (html: string | undefined, plain: string) => {
    if (!html) {
      return value !== confidentialityPlaceholder && confidentialityText.test(plain)
        ? `<p>${emphasized(plain)}</p>`
        : html;
    }

    return html
      .replace(
        /<strong><span style="color:\s*#cc0000(?:;\s*font-size:\s*[\d.]+px)?;?">([^<>]*)<\/span><\/strong>/g,
        (whole, text: string) => (confidentialityText.test(text) ? text : whole)
      )
      .replace(/(^|>)([^<>]+)(?=<|$)/g, (_, prefix: string, text: string) => {
        if (!confidentialityText.test(text)) return prefix + text;
        return prefix + (value === confidentialityPlaceholder ? replace(text) : emphasized(text));
      });
  };

  const text = replace(section.text);
  const firstPageText = replace(section.firstPageText);
  const html = replaceHtml(section.html, section.text);
  const firstPageHtml = replaceHtml(section.firstPageHtml, section.firstPageText);
  return text === section.text &&
    firstPageText === section.firstPageText &&
    html === section.html &&
    firstPageHtml === section.firstPageHtml
    ? section
    : { ...section, text, firstPageText, html, firstPageHtml };
}

const referencesPattern = /^\s*อ้างถึง\s+(.+)$/;

const fields = [
  {
    key: 'confidentiality',
    label: 'ชั้นความลับ',
    placeholder: confidentialityPlaceholder,
    pattern: /^\s*(\u2060|ลับ(?:มาก|ที่สุด)?)(?=\s*$)/,
  },
  {
    key: 'urgency',
    label: 'ชั้นความเร็ว',
    placeholder: urgencyPlaceholder,
    pattern: /^[\s\ufffc]*(\u2063|ด่วน(?:มาก|ที่สุด)?)(?=\s*$)/,
  },
  {
    key: 'department',
    label: 'ส่วนราชการ',
    placeholder: '[ส่วนราชการเจ้าของเรื่อง]',
    pattern: /^\s*ส่วนราชการ\s+(.+?)(?=\s+โทร\.|$)/,
  },
  {
    key: 'phone',
    label: 'โทรศัพท์',
    placeholder: '[หมายเลขโทรศัพท์]',
    pattern: /^\s*ส่วนราชการ.*?โทร\.\s*(.+)$/,
  },
  {
    key: 'number',
    label: 'เลขที่หนังสือ',
    placeholder: '[เลขที่หนังสือ]',
    pattern: /^\s*ที่\s+(.+?)(?=[\s\ufffc]+วันที่|$)/,
  },
  {
    key: 'date',
    label: 'วันที่เอกสาร',
    placeholder: '[วัน เดือน ปี]',
    pattern: /^\s*(?:ที่\s.*?)?วันที่\s+(.+)$/,
  },
  { key: 'subject', label: 'เรื่อง', placeholder: '[เรื่อง]', pattern: /^\s*เรื่อง\s+(.+)$/ },
  {
    key: 'recipient',
    label: 'เรียน / ผู้รับหนังสือ',
    placeholder: '[ผู้รับหนังสือ]',
    pattern: /^\s*เรียน\s+(.+)$/,
  },
  {
    key: 'references',
    label: 'หนังสือที่อ้างถึง',
    placeholder: '[หนังสือที่อ้างถึง (ถ้ามี)]',
    pattern: referencesPattern,
  },
] as const;

type FieldKey = (typeof fields)[number]['key'];

function readHeadingFields(editor: Editor) {
  const found: Partial<Record<FieldKey, { from: number; to: number; text: string }>> = {};
  let pastHeading = false;
  editor.state.doc.descendants((node, position) => {
    if (pastHeading) return false;
    if (node.type.name !== 'paragraph') return true;
    const text = node.textBetween(0, node.content.size, '', '\ufffc');
    if (found.recipient && text.trim() && !referencesPattern.test(text)) {
      pastHeading = true;
      return false;
    }
    for (const { key, pattern } of fields) {
      if (found[key]) continue;
      const match = pattern.exec(text);
      const value = match?.[1].trimEnd();
      if (!match || !value) continue;
      const from = position + 1 + match.index + match[0].length - match[1].length;
      found[key] = { from, to: from + value.length, text: value };
    }
    return false;
  });
  return found;
}

export function getManagedHeadingFields(editor: Editor) {
  const fieldsFound: (DocumentField & {
    text: string;
    dateValue?: string;
    selections?: string;
    from: number;
    to: number;
  })[] = [];
  editor.state.doc.descendants((node, position) => {
    const fragment = node.isText ? node.text : node.type.name === 'hardBreak' ? '\n' : undefined;
    if (!fragment) return;
    const attrs = node.marks.find(({ type }) => type.name === 'documentHeadingField')?.attrs;
    const field =
      attrs &&
      readDocumentField(
        attrs.key,
        attrs.label,
        attrs.kind,
        attrs.presentation,
        attrs.prompt,
        attrs.dateDisplay,
        attrs.optionSource
      );
    if (!field) return;
    const dateValue =
      field.kind === 'date' ? readDocumentFieldDateValue(attrs?.dateValue) : undefined;
    const selections =
      isMultiDocumentField(field.kind) && typeof attrs?.selections === 'string'
        ? attrs.selections
        : undefined;
    const previous = fieldsFound.at(-1);
    if (
      previous?.key === field.key &&
      previous.kind === field.kind &&
      previous.dateValue === dateValue &&
      previous.selections === selections &&
      previous.to === position
    ) {
      previous.text += fragment;
      previous.to += node.nodeSize;
      return;
    }
    fieldsFound.push({
      ...field,
      text: fragment,
      dateValue,
      selections,
      from: position,
      to: position + node.nodeSize,
    });
  });
  return fieldsFound;
}

export function getManagedHeadingFieldAt(editor: Editor, position: number) {
  return getManagedHeadingFields(editor).find(({ from, to }) => position >= from && position <= to);
}

export function getClickableHeadingField(editor: Editor, position: number) {
  const heading = readHeadingFields(editor);
  const managed = getManagedHeadingFieldAt(editor, position);
  return (['number', 'recipient', 'department', 'phone', 'references'] as const).find((key) => {
    if (managed) return managed.kind === key;
    const field = heading[key];
    return field && position >= field.from && position <= field.to;
  });
}

export function getDocumentHeadingValues(
  editor: Editor,
  header?: DocumentPageHeader,
  footer?: DocumentPageHeader
) {
  const current = readHeadingFields(editor);
  const pageClassification = [header, footer]
    .flatMap((section) => (section ? [section.text, section.firstPageText] : []))
    .map((value) => confidentialityText.exec(value)?.[2])
    .find(Boolean);

  const values: Partial<Record<FieldKey, string>> = {};
  for (const { key, placeholder } of fields) {
    const text = current[key]?.text ?? (key === 'confidentiality' ? pageClassification : undefined);
    if (text !== undefined) values[key] = text === placeholder ? '' : text;
  }
  for (const field of getManagedHeadingFields(editor)) {
    if (!isCustomDocumentField(field.kind)) {
      values[field.kind] = field.text === documentFieldPlaceholder(field.label) ? '' : field.text;
    }
  }
  return values;
}

export function applyDocumentHeadingFields(
  editor: Editor,
  fieldValues: Partial<Record<FieldKey, string>>,
  header?: DocumentPageHeader,
  footer?: DocumentPageHeader,
  customValues?: Record<string, string>
) {
  if (editor.isDestroyed || !editor.isEditable) return { header, footer };
  const values = fieldValues.number === undefined
    ? fieldValues
    : { ...fieldValues, number: toThaiDigits(fieldValues.number) };
  const { doc, schema, tr } = editor.state;
  const latest = readHeadingFields(editor);
  const managed = getManagedHeadingFields(editor);
  const changes: {
    from: number;
    to: number;
    value: string;
    colorLabel: boolean;
    dateValue?: string | null;
    selections?: string | null;
  }[] = fields.flatMap(({ key, placeholder }) => {
    const field = latest[key];
    const value = values[key]?.trim() || placeholder;
    return field &&
      values[key] !== undefined &&
      value !== field.text &&
      !managed.some(({ from, to }) => from < field.to && to > field.from)
      ? [{ ...field, value, colorLabel: key === 'urgency' || key === 'confidentiality' }]
      : [];
  });
  for (const field of managed) {
    const selected = isCustomDocumentField(field.kind)
      ? customValues?.[field.key]
      : values[field.kind];
    if (selected === undefined) continue;
    const raw = selected.trim();
    const date = raw.slice(0, 10);
    const dateValue = field.kind === 'date' ? (readDocumentFieldDateValue(raw) ?? null) : undefined;
    let value = raw || documentFieldPlaceholder(field.label);
    let selections: string | null | undefined;
    if (isMultiDocumentField(field.kind)) {
      const names = readDocumentFieldSelections(raw);
      selections = names.length ? JSON.stringify(names) : null;
      value = names.length ? names.join(', ') : documentFieldPlaceholder(field.label);
    }
    if (field.kind === 'time' && /^2000-01-01T(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw)) {
      value = raw.slice(11);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))) {
      if (dateValue) {
        const parts = getDocumentFieldDateParts(field.dateDisplay);
        const labels = new Intl.DateTimeFormat('th-TH', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Bangkok',
        }).formatToParts(new Date(dateValue));
        value = parts.map((part) => labels.find(({ type }) => type === part)?.value).join(' ');
      }
      if (field.kind === 'datetime' && /^T(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.slice(10))) {
        value = `${formatElectronicSignatureDate(date)} ${raw.slice(11)}`;
      }
    }
    if (
      value !== field.text ||
      (dateValue !== undefined && (dateValue ?? undefined) !== field.dateValue) ||
      (selections !== undefined && (selections ?? undefined) !== field.selections)
    ) {
      changes.push({ ...field, value, dateValue, selections, colorLabel: false });
    }
  }
  changes
    .sort((a, b) => b.from - a.from)
    .forEach(({ from, to, value, colorLabel, dateValue, selections }) => {
      let marks = doc.resolve(from).nodeAfter?.marks ?? doc.resolve(from + 1).marks();
      const managedMark = schema.marks.documentHeadingField?.isInSet(marks);
      if (managedMark && (dateValue !== undefined || selections !== undefined)) {
        marks = managedMark.type
          .create({
            ...managedMark.attrs,
            ...(dateValue !== undefined && { dateValue }),
            ...(selections !== undefined && { selections }),
          })
          .addToSet(marks);
      }
      if (colorLabel && value !== urgencyPlaceholder && value !== confidentialityPlaceholder) {
        const { documentTextFormat, bold } = schema.marks;
        if (documentTextFormat) {
          const currentStyle = documentTextFormat.isInSet(marks);
          marks = documentTextFormat
            .create({
              ...currentStyle?.attrs,
              color: MEMO_LABEL_COLOR,
              fontSize: memoLabelFontSizePx,
            })
            .addToSet(marks);
        }
        if (bold) marks = bold.create().addToSet(marks);
      }
      if (value.includes('\n') && schema.nodes.hardBreak) {
        const nodes = value
          .split(/\r?\n/)
          .flatMap((line, index) => [
            ...(index ? [schema.nodes.hardBreak.create(null, null, marks)] : []),
            ...(line ? [schema.text(line, marks)] : []),
          ]);
        tr.replaceWith(from, to, nodes);
      } else {
        tr.replaceWith(from, to, schema.text(value, marks));
      }
    });
  if (tr.docChanged) editor.view.dispatch(tr);
  if (values.confidentiality !== undefined) {
    const value = values.confidentiality || confidentialityPlaceholder;
    return {
      header: header && updateConfidentiality(header, value),
      footer: footer && updateConfidentiality(footer, value),
    };
  }
  return { header, footer };
}
