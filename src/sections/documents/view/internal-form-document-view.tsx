'use client';

import type { Editor } from '@tiptap/react';
import type { DefaultTreeAdapterTypes } from 'parse5';
import type { DocumentContent } from '../document-content';
import type { DocumentPaperOrientation } from 'src/lib/document-paper';
import type { UserDocument, DocumentSigner } from '../document-actions';
import type { ScoreReport } from 'src/sections/teacher-assignment/score-report-actions';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { canSplit } from '@tiptap/pm/transform';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { serialize, parseFragment, serializeOuter, defaultTreeAdapter as tree } from 'parse5';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';

import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { escapeHtml } from 'src/lib/escape-html';
import { CSS_PX_TO_POINTS } from 'src/lib/document-text-format';
import { INTERNAL_FORM_DOCUMENT_TYPE_NAME } from 'src/lib/document-types';
import { readDocumentImageSource, DOCUMENT_SCHOOL_LOGO_ALT } from 'src/lib/document-image';
import {
  readPp5TableKey,
  PP5_TABLE_ATTRIBUTE,
  DOCUMENT_TABLE_CELL_ATTRIBUTES,
} from 'src/lib/document-table';
import {
  readDocumentSectionOrientation,
  DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE,
} from 'src/lib/document-page-sections';
import {
  documentFieldPlaceholder,
  DOCUMENT_FIELD_ATTRIBUTE,
  DOCUMENT_FIELD_KIND_ATTRIBUTE,
  DOCUMENT_FIELD_LABEL_ATTRIBUTE,
} from 'src/lib/document-fields';
import {
  readDocumentSignatureSlot,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';

import { toast } from 'src/components/snackbar';
import { BackButton } from 'src/components/back-button/back-button';
import { getEditorPageStart } from 'src/components/editor/extension/document-pagination';
import {
  RiAddLine,
  RiEditLine,
  RiMore2Line,
  RiUser3Line,
  RiDeleteBinLine,
} from 'src/components/remix-icon';

import { getSchool } from 'src/sections/school/school-actions';
import { buildGradeResultRows } from 'src/sections/grade-review/grade-result-utils';
import { getScoreReport } from 'src/sections/teacher-assignment/score-report-actions';
import {
  getGradeReviewSubmission,
  listRegistrarGradeReviews,
} from 'src/sections/grade-review/grade-review-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getSchoolDocumentTemplate } from '../document-catalog';
import {
  getDocumentWorkResultLabel,
  getLatestDocumentDecisions,
} from '../document-workflow-decisions';
import {
  templateDocumentHtml,
  MAX_DOCUMENT_SIGNERS,
  templateDocumentContent,
} from '../document-content';
import {
  createMyDocument,
  updateMyDocument,
  listDocumentSigners,
  listDocumentTypeOptions,
} from '../document-actions';
import {
  saveDocumentTemplate,
  getSavedDocumentTemplate,
  PP5_REGISTRAR_TEMPLATE_SLUG,
  DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';

const DocumentEditor = dynamic(
  () => import('src/components/editor/editor').then((module) => module.Editor),
  { ssr: false }
);

const DocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิว PDF…</Typography>,
});

const approved = (status?: string) => status === 'approved' || status === 'locked';

const PP5_FONT_FAMILY = 'TH Sarabun New';
const PP5_FONT_SIZE_PT = 16;
const PP5_TABLE_BORDER_COLOR = '#475569';
const PP5_ACTIVITY_HEADING = 'ผลกิจกรรมพัฒนาผู้เรียน';

type PageSettings = Pick<
  DocumentContent,
  | 'pageOrientation'
  | 'pageSize'
  | 'pageColor'
  | 'pageMargin'
  | 'pageHeader'
  | 'pageFooter'
  | 'pageVerticalMargins'
  | 'pageHorizontalMargins'
>;

type TemplateDetails = { title: string; purpose: string };
const PP5_MANUAL_FIELDS = {
  year: 'ปีการศึกษา',
  semester: 'ภาคเรียน',
  classroom: 'ห้องเรียน',
  subject: 'รายวิชา',
};
type Pp5ManualFields = Partial<Record<keyof typeof PP5_MANUAL_FIELDS, string>>;
const pp5ManualKeys = Object.keys(PP5_MANUAL_FIELDS) as (keyof Pp5ManualFields)[];

const PP5_FIELD_LABELS: Readonly<Record<string, string>> = {
  school: 'โรงเรียน',
  'grade-level': 'ชั้นเรียนศึกษา',
  classroom: 'ห้อง',
  semester: 'ภาคเรียน',
  year: 'ปีการศึกษา',
  subject: 'รายวิชา',
  'subject-code': 'รหัสวิชา',
  credits: 'หน่วยกิต',
  teacher: 'ครูผู้สอน',
  logo: 'โลโก้โรงเรียน',
  'grade-summary': 'ตารางสรุปผลการประเมิน',
  'attributes-summary': 'ตารางประเมินคุณลักษณะอันพึงประสงค์',
  'reading-summary': 'ตารางประเมินการอ่าน คิดวิเคราะห์และเขียน',
  'assessment-summary': 'ตารางสรุปคุณลักษณะและการอ่าน',
  'activity-summary': 'ตารางผลกิจกรรมพัฒนาผู้เรียน',
  'student-scores': 'ตารางคะแนนนักเรียน',
  note: 'หมายเหตุ',
};

function pp5Field(key: string) {
  const label = PP5_FIELD_LABELS[key];
  return `<span ${DOCUMENT_FIELD_ATTRIBUTE}="pp5-${key}" ${DOCUMENT_FIELD_KIND_ATTRIBUTE}="text" ${DOCUMENT_FIELD_LABEL_ATTRIBUTE}="${label}">${documentFieldPlaceholder(label)}</span>`;
}

function pp5TableRows(node: DefaultTreeAdapterTypes.ParentNode): DefaultTreeAdapterTypes.Element[] {
  return node.childNodes.flatMap((child) => {
    if (!tree.isElementNode(child)) return [];
    if (child.tagName === 'tr') return [child];
    return ['table', 'thead', 'tbody'].includes(child.tagName) ? pp5TableRows(child) : [];
  });
}

function pp5TextNodes(node: DefaultTreeAdapterTypes.ChildNode): DefaultTreeAdapterTypes.TextNode[] {
  if (tree.isTextNode(node)) return [node];
  return tree.isElementNode(node) ? node.childNodes.flatMap(pp5TextNodes) : [];
}

function addPp5AssessmentGap(table: DefaultTreeAdapterTypes.Element) {
  for (const [index, row] of pp5TableRows(table).entries()) {
    const cells = row.childNodes.filter(tree.isElementNode);
    const sectionHeading = index === 0;
    if (cells.length !== (sectionHeading ? 2 : 8)) continue;

    const gap = tree.createElement(cells[0].tagName, table.namespaceURI, [
      { name: 'colwidth', value: '24' },
      { name: DOCUMENT_TABLE_CELL_ATTRIBUTES.cellBorderWidth, value: '0' },
      { name: DOCUMENT_TABLE_CELL_ATTRIBUTES.cellFill, value: '#ffffff' },
    ]);
    tree.appendChild(gap, tree.createElement('p', table.namespaceURI, []));
    tree.insertBefore(row, gap, cells[sectionHeading ? 1 : 4]);
  }
}

function pp5DataRows(table: DefaultTreeAdapterTypes.ParentNode) {
  return pp5TableRows(table).filter((row) =>
    row.childNodes.some((cell) => tree.isElementNode(cell) && cell.tagName === 'td')
  );
}

function fillPp5Table(table: DefaultTreeAdapterTypes.Element, html: string) {
  if (!pp5TableRows(table).length) return;
  const templateRows = pp5DataRows(table);
  const rows = pp5DataRows(parseFragment(html));
  const existingBody = templateRows[0]?.parentNode;
  const body =
    existingBody ??
    (() => {
      const section = tree.createElement('tbody', table.namespaceURI, []);
      tree.appendChild(table, section);
      return section;
    })();
  templateRows.forEach((row) => tree.detachNode(row));
  rows.forEach((row, index) => {
    const seed = templateRows[Math.min(index, templateRows.length - 1)];
    const styledRow = seed
      ? pp5TableRows(parseFragment(`<table><tbody>${serializeOuter(seed)}</tbody></table>`))[0]
      : undefined;
    const cells = row.childNodes.filter(tree.isElementNode);
    const styledCells = styledRow?.childNodes.filter(tree.isElementNode);
    if (!styledRow || styledCells?.length !== cells.length) {
      tree.appendChild(body, row);
      return;
    }
    cells.forEach((cell, cellIndex) => {
      const styledCell = styledCells[cellIndex];
      const value = pp5TextNodes(cell)
        .map((text) => text.value)
        .join('');
      const [first, ...rest] = pp5TextNodes(styledCell);
      if (first) {
        first.value = value;
        rest.forEach((text) => tree.detachNode(text));
      } else {
        const paragraph = styledCell.childNodes.find(
          (child) => tree.isElementNode(child) && child.tagName === 'p'
        );
        const target = paragraph && tree.isElementNode(paragraph) ? paragraph : styledCell;
        const span = tree.createElement('span', styledCell.namespaceURI, [
          {
            name: 'style',
            value: `font-family:${PP5_FONT_FAMILY};font-size:${PP5_FONT_SIZE_PT}pt`,
          },
        ]);
        tree.insertText(span, value);
        tree.appendChild(target, span);
      }
    });
    tree.appendChild(body, styledRow);
  });
}

function fillPp5Fields(
  layout: string,
  values: ReadonlyMap<string, string>,
  blocks: ReadonlyMap<string, string>,
  placeholders: boolean
) {
  const migrated = layout.replace(/\{\{pp5:([a-z-]+)\}\}/g, (marker, key: string) =>
    Object.hasOwn(PP5_FIELD_LABELS, key) ? pp5Field(key) : marker
  );
  const root = parseFragment(migrated);
  function fieldKey(node: DefaultTreeAdapterTypes.Element) {
    const key = node.attrs.find(({ name }) => name === DOCUMENT_FIELD_ATTRIBUTE)?.value;
    return key?.startsWith('pp5-') ? key.slice(4) : undefined;
  }
  function blockKey(node: DefaultTreeAdapterTypes.ChildNode): string | undefined {
    if (!tree.isElementNode(node)) return undefined;
    return fieldKey(node) ?? node.childNodes.map(blockKey).find(Boolean);
  }
  const assessmentTable = blocks.get('assessment-summary');
  if (assessmentTable) {
    const elements = root.childNodes.filter(tree.isElementNode);
    for (let index = 0; index + 3 < elements.length; index += 1) {
      const [leftTitle, leftBlock, rightTitle, rightBlock] = elements.slice(index, index + 4);
      const text = (node: DefaultTreeAdapterTypes.Element) =>
        pp5TextNodes(node)
          .map(({ value }) => value)
          .join('')
          .trim();
      if (
        text(leftTitle) !== 'ผลการประเมินคุณลักษณะอันพึงประสงค์' ||
        text(rightTitle) !== 'ผลการประเมินการอ่าน คิดวิเคราะห์และเขียน'
      )
        continue;

      const pairs = [
        { node: leftBlock, key: 'attributes-summary' },
        { node: rightBlock, key: 'reading-summary' },
      ];
      const matching = pairs.every(({ node, key }) =>
        node.tagName === 'table'
          ? node.attrs.some(({ name, value }) => name === PP5_TABLE_ATTRIBUTE && value === key)
          : node.tagName === 'p' &&
            blockKey(node) === key &&
            text(node) === documentFieldPlaceholder(PP5_FIELD_LABELS[key])
      );
      if (!matching) continue;

      const combined = parseFragment(
        tagPp5Table('assessment-summary', assessmentTable)
      ).childNodes.find(tree.isElementNode);
      if (!combined) continue;

      const leftRows = pp5TableRows(leftBlock);
      const rightRows = pp5TableRows(rightBlock);
      if (
        [...leftRows, ...rightRows].some(
          (row) => row.childNodes.filter(tree.isElementNode).length !== 4
        )
      ) {
        continue;
      }
      const [, ...combinedRows] = pp5TableRows(combined);
      combinedRows.forEach((row, rowIndex) => {
        const left = leftRows[rowIndex]?.childNodes.filter(tree.isElementNode);
        const right = rightRows[rowIndex]?.childNodes.filter(tree.isElementNode);
        if (left?.length !== 4 || right?.length !== 4) return;
        [...row.childNodes].forEach((cell) => tree.detachNode(cell));
        for (const cell of [...left, ...right]) {
          tree.detachNode(cell);
          cell.attrs = cell.attrs.filter(({ name }) => name !== 'colwidth');
          tree.appendChild(row, cell);
        }
      });
      addPp5AssessmentGap(combined);

      tree.insertBefore(root, combined, leftTitle);
      [leftTitle, leftBlock, rightTitle, rightBlock].forEach((node) => tree.detachNode(node));
      break;
    }
  }
  function visit(parent: DefaultTreeAdapterTypes.ParentNode) {
    for (const node of [...parent.childNodes]) {
      if (!tree.isElementNode(node)) continue;
      if (node.tagName === 'table') {
        const tableKey = readPp5TableKey(
          node.attrs.find(({ name }) => name === PP5_TABLE_ATTRIBUTE)?.value
        );
        const html = tableKey ? blocks.get(tableKey) : undefined;
        if (html) {
          if (tableKey === 'assessment-summary') addPp5AssessmentGap(node);
          if (!placeholders) {
            fillPp5Table(node, html);
            node.attrs = node.attrs.filter(({ name }) => name !== PP5_TABLE_ATTRIBUTE);
          }
          const border = DOCUMENT_TABLE_CELL_ATTRIBUTES.cellBorderColor;
          for (const row of pp5TableRows(node)) {
            for (const cell of row.childNodes) {
              if (
                tree.isElementNode(cell) &&
                (cell.tagName === 'td' || cell.tagName === 'th') &&
                !cell.attrs.some(({ name }) => name === border)
              ) {
                cell.attrs.push({ name: border, value: PP5_TABLE_BORDER_COLOR });
              }
            }
          }
          continue;
        }
      }
      if (node.tagName === 'p') {
        const key = blockKey(node);
        const html = key ? blocks.get(key) : undefined;
        const text = pp5TextNodes(node)
          .map(({ value }) => value)
          .join('')
          .trim();
        if (
          key &&
          html !== undefined &&
          (!placeholders || (key === 'logo' && html) || readPp5TableKey(key)) &&
          text === documentFieldPlaceholder(PP5_FIELD_LABELS[key])
        ) {
          for (const block of parseFragment(
            placeholders && readPp5TableKey(key) ? tagPp5Table(key, html) : html
          ).childNodes)
            tree.insertBefore(parent, block, node);
          tree.detachNode(node);
          continue;
        }
      }
      const key = fieldKey(node);
      const value = key ? values.get(key) : undefined;
      if (!placeholders && value !== undefined) {
        const [first, ...rest] = pp5TextNodes(node);
        if (first) {
          first.value = value;
          rest.forEach((text) => tree.detachNode(text));
        } else tree.insertText(node, value);
        node.attrs = node.attrs.filter(({ name }) => !name.startsWith('data-document-field'));
      }
      visit(node);
    }
  }
  visit(root);
  return serialize(root);
}

function pp5Text(html: string) {
  return `<span style="font-family:${PP5_FONT_FAMILY};font-size:${PP5_FONT_SIZE_PT}pt">${html}</span>`;
}

function tagPp5Table(key: string, html: string) {
  return html.replace('<table>', `<table ${PP5_TABLE_ATTRIBUTE}="${key}">`);
}

type Pp5TableHeader = { text: string; colspan?: number; rowspan?: number };

function pp5Table(
  headers: (string | Pp5TableHeader)[],
  rows: (string | number)[][],
  secondaryHeaders?: string[]
) {
  const border = `${DOCUMENT_TABLE_CELL_ATTRIBUTES.cellBorderColor}="${PP5_TABLE_BORDER_COLOR}"`;
  const headerRow = (items: (string | Pp5TableHeader)[]) =>
    `<tr>${items
      .map((item) => {
        const { text, colspan, rowspan } = typeof item === 'string' ? { text: item } : item;
        return `<th ${border}${colspan ? ` colspan="${colspan}"` : ''}${rowspan ? ` rowspan="${rowspan}"` : ''}><p>${pp5Text(escapeHtml(text))}</p></th>`;
      })
      .join('')}</tr>`;
  const body = rows
    .map(
      (row) =>
        `<tr>${row.map((value) => `<td ${border}><p>${pp5Text(escapeHtml(String(value)))}</p></td>`).join('')}</tr>`
    )
    .join('');
  return `<table><thead>${headerRow(headers)}${secondaryHeaders ? headerRow(secondaryHeaders) : ''}</thead><tbody>${body}</tbody></table>`;
}

function pp5ActivityTable(report?: ScoreReport) {
  const totals = (['pass', 'fail', 'pending'] as const).map((result) =>
    report ? report.students.filter((student) => student.activityResult === result).length : ''
  );
  return pp5Table(['ผ่าน', 'ไม่ผ่าน', 'รอประเมิน'], [totals]);
}

function locatePp5Activity(root: DefaultTreeAdapterTypes.DocumentFragment) {
  const elements = root.childNodes.filter(tree.isElementNode);
  const index = elements.findIndex((node, position) => {
    if (node.tagName !== 'table') return false;
    if (
      node.attrs.some(
        ({ name, value }) => name === PP5_TABLE_ATTRIBUTE && value === 'activity-summary'
      )
    ) {
      return true;
    }
    const preceding = elements[position - 1];
    return (
      preceding &&
      pp5TextNodes(preceding)
        .map(({ value }) => value)
        .join('')
        .trim() === PP5_ACTIVITY_HEADING
    );
  });
  if (index < 0) return [];
  const table = elements[index];
  const preceding = elements[index - 1];
  return preceding &&
    pp5TextNodes(preceding)
      .map(({ value }) => value)
      .join('')
      .trim() === PP5_ACTIVITY_HEADING
    ? [preceding, table]
    : [table];
}

function togglePp5Activity(html: string, show: boolean, replacement: string) {
  const root = parseFragment(html);
  const existing = locatePp5Activity(root);
  if (!show) {
    if (!existing.length) return { html, removed: '' };
    const removed = existing.map((node) => serializeOuter(node)).join('');
    existing.forEach((node) => tree.detachNode(node));
    return { html: serialize(root), removed };
  }
  if (existing.length) return { html, removed: '' };

  const elements = root.childNodes.filter(tree.isElementNode);
  const anchor =
    elements.find(
      (node) =>
        pp5TextNodes(node)
          .map(({ value }) => value)
          .join('')
          .trim() === 'การอนุมัติผลการเรียน'
    ) ??
    elements.find(
      (node, index) =>
        index > 0 &&
        node.attrs.some(
          ({ name, value }) =>
            name === DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE ||
            (name === 'data-page-break-before' && value === 'true')
        )
    );
  for (const node of parseFragment(replacement).childNodes) {
    if (anchor) tree.insertBefore(root, node, anchor);
    else tree.appendChild(root, node);
  }
  return { html: serialize(root), removed: '' };
}

async function loadPp5Logo(url: string) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const scale = 96 / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const src = readDocumentImageSource(canvas.toDataURL('image/png'));
    return src ? { src, width: canvas.width, height: canvas.height } : null;
  } finally {
    bitmap.close();
  }
}

const PP5_APPROVAL_HEADING = 'การอนุมัติผลการเรียน';
const PP5_APPROVAL_ROLES = [
  'ครูผู้สอน',
  'หัวหน้ากลุ่มสาระการเรียนรู้',
  'หัวหน้างานทะเบียนวัดผล',
  'รองผู้อำนวยการ',
  'ผู้อำนวยการโรงเรียน',
];

const pp5ApprovalLine = (text: string) =>
  `<p style="line-height:1.25;margin-top:0px;margin-bottom:3px">${pp5Text(text)}</p>`;

type Pp5Signer = Pick<DocumentSigner, 'id' | 'name' | 'position'>;

function pp5ApprovalSignature(role: string, person?: Pp5Signer | null, slotId?: string) {
  const slot = person && readDocumentSignatureSlot(`${slotId ?? crypto.randomUUID()}:${person.id}`);
  if (slot && person) {
    const lines = [
      'ลงชื่อ ........................................',
      `(${person.name})`,
      person.position || role,
    ]
      .filter(Boolean)
      .map(escapeHtml);
    return pp5ApprovalLine(lines.join('<br>')).replace(
      '<p ',
      `<p ${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}="${slot}" `
    );
  }
  return [
    pp5ApprovalLine(DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER),
    pp5ApprovalLine('([ชื่อ–นามสกุลผู้ลงนาม])'),
    pp5ApprovalLine('[ตำแหน่ง]'),
  ].join('');
}

function pp5ApprovalRow(role: string, proposal = false, dated = false, person?: Pp5Signer | null) {
  const line = pp5ApprovalLine;
  const borderless = `${DOCUMENT_TABLE_CELL_ATTRIBUTES.cellBorderWidth}="0"`;
  const choices = proposal ? 'เรียนเสนอเพื่อโปรดพิจารณา' : '[ ] อนุมัติ　 [ ] ไม่อนุมัติ';
  const signature = [
    pp5ApprovalSignature(role, person),
    ...(dated ? [line('วันที่ ........ เดือน ................ พ.ศ. ........')] : []),
  ].join('');
  return `<tr><td ${borderless}>${line(choices)}${line(escapeHtml(role))}</td><td ${borderless}>${signature}</td></tr>`;
}

function pp5ApprovalSection(
  rows = PP5_APPROVAL_ROLES.map((role, index) =>
    pp5ApprovalRow(role, index === 3, index === 4)
  ).join('')
) {
  return `${pp5ApprovalLine(`<strong>${PP5_APPROVAL_HEADING}</strong>`)}<table><tbody>${rows}</tbody></table>`;
}

function readPp5Approval(root: DefaultTreeAdapterTypes.DocumentFragment) {
  const elements = root.childNodes.filter(tree.isElementNode);
  const text = (node: DefaultTreeAdapterTypes.ChildNode) =>
    pp5TextNodes(node)
      .map(({ value }) => value)
      .join('')
      .trim();
  const index = elements.findIndex(
    (node) => node.tagName !== 'table' && text(node) === PP5_APPROVAL_HEADING
  );
  const heading = elements[index];
  const table =
    index >= 0 && elements[index + 1]?.tagName === 'table' ? elements[index + 1] : undefined;
  const body = table?.childNodes
    .filter(tree.isElementNode)
    .find(({ tagName }) => tagName === 'tbody');
  const rows = (body?.childNodes ?? []).filter(tree.isElementNode).flatMap((row) => {
    const [cell, signatureCell] = row.childNodes.filter(tree.isElementNode);
    const label = cell?.childNodes.filter(tree.isElementNode)[1];
    const role = label ? text(label) : '';
    if (!label || !role || !signatureCell) return [];
    const paragraphs = signatureCell.childNodes.filter(tree.isElementNode).slice(0, 3);
    const [signature, nameLine, positionLine] = paragraphs;
    const slot = readDocumentSignatureSlot(
      signature?.attrs.find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)?.value
    );
    const [slotId, id] = slot?.split(':') ?? [];
    const lines = [''];
    function readLine(node: DefaultTreeAdapterTypes.ChildNode) {
      if (tree.isTextNode(node)) lines[lines.length - 1] += node.value;
      else if (tree.isElementNode(node)) {
        if (node.tagName === 'br') lines.push('');
        else node.childNodes.forEach(readLine);
      }
    }
    if (signature && slot) signature.childNodes.forEach(readLine);
    const nameIndex = lines.findIndex((line) => /^\(.+\)$/.test(line.trim()));
    const legacyName = nameLine ? text(nameLine).match(/^\((.+)\)$/)?.[1] : undefined;
    const legacy = Boolean(slot && nameIndex < 0 && legacyName);
    const name = nameIndex >= 0 ? lines[nameIndex].trim().slice(1, -1) : legacyName;
    const position =
      nameIndex >= 0 ? lines[nameIndex + 1]?.trim() : positionLine && text(positionLine);
    const person =
      id && name ? { id, name, position: position === role ? '' : (position ?? '') } : null;
    const signatureLines = slot && !legacy ? [signature] : paragraphs;
    return [{ row, label, role, signatureCell, signatureLines, slotId, person, legacy }];
  });
  return { heading, table, body, rows, elements };
}

function insertPp5ApprovalTable(
  root: DefaultTreeAdapterTypes.DocumentFragment,
  { heading, elements }: ReturnType<typeof readPp5Approval>,
  tableHtml: string
) {
  const anchor = heading
    ? root.childNodes[root.childNodes.indexOf(heading) + 1]
    : elements.find(
        (node, index) =>
          index > 0 &&
          node.tagName === 'h2' &&
          node.attrs.some(
            ({ name, value }) => name === 'data-page-break-before' && value === 'true'
          )
      );
  const html = heading
    ? tableHtml
    : pp5ApprovalLine(`<strong>${PP5_APPROVAL_HEADING}</strong>`) + tableHtml;
  for (const node of parseFragment(html).childNodes) {
    if (anchor) tree.insertBefore(root, node, anchor);
    else tree.appendChild(root, node);
  }
}

function upgradePp5ApprovalSection(html: string) {
  if (html.includes(DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)) {
    const root = parseFragment(html);
    const { rows } = readPp5Approval(root);
    const legacyRows = rows.filter(({ legacy }) => legacy);
    for (const { signatureLines } of legacyRows) {
      const [signature, ...details] = signatureLines;
      for (const line of details) {
        if (line.childNodes.length) {
          tree.appendChild(signature, tree.createElement('br', signature.namespaceURI, []));
          for (const child of [...line.childNodes]) {
            tree.detachNode(child);
            tree.appendChild(signature, child);
          }
        }
        tree.detachNode(line);
      }
    }
    return legacyRows.length ? serialize(root) : html;
  }
  if (
    !html.includes('ลงชื่อ ........................................') ||
    html.includes(DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER)
  )
    return html;

  const root = parseFragment(html);
  const elements = root.childNodes.filter(tree.isElementNode);
  const text = (node: DefaultTreeAdapterTypes.Element) =>
    pp5TextNodes(node)
      .map(({ value }) => value)
      .join('')
      .trim();
  const start = elements.findIndex((node) => text(node) === 'การอนุมัติผลการเรียน');
  const end = elements.findIndex(
    (node, index) =>
      index > start &&
      node.attrs.some(({ name, value }) => name === 'data-page-break-before' && value === 'true')
  );
  if (start < 0 || end < 0) return html;
  const existing = elements.slice(start + 1, end);
  const lines = existing.map(text).filter(Boolean);
  const standard =
    lines.length === 8 &&
    PP5_APPROVAL_ROLES.slice(0, 4).every(
      (role, index) =>
        lines[index]?.includes('ลงชื่อ ........................................') &&
        lines[index]?.endsWith(role)
    ) &&
    lines[4]?.includes('ลงชื่อ ........................................') &&
    lines[5] === '(...........................................)' &&
    lines[6] === PP5_APPROVAL_ROLES[4] &&
    lines[7]?.startsWith('วันที่ ........');
  if (!standard || existing.some((node) => node.tagName !== 'p')) return html;

  for (const node of parseFragment(pp5ApprovalSection()).childNodes) {
    tree.insertBefore(root, node, elements[start]);
  }
  [elements[start], ...existing].forEach((node) => tree.detachNode(node));
  return serialize(root);
}

function applyDefaultPp5Sections(html: string) {
  if (html.includes(DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE)) return html;
  const fragment = parseFragment(html);
  const heading = fragment.childNodes.find(
    (node) =>
      tree.isElementNode(node) &&
      /^h[1-6]$/.test(node.tagName) &&
      node.attrs.some(({ name, value }) => name === 'data-page-break-before' && value === 'true') &&
      pp5TextNodes(node)
        .map(({ value }) => value)
        .join('')
        .trim() === 'แบบบันทึกผลการพัฒนาคุณภาพผู้เรียน (ปพ.5)'
  );
  if (!heading || !tree.isElementNode(heading)) return html;
  heading.attrs.push({ name: DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE, value: 'landscape' });
  return serialize(fragment);
}

function buildPp5Content(
  report: ScoreReport | undefined,
  note: string,
  schoolName: string,
  logo: Awaited<ReturnType<typeof loadPp5Logo>> | undefined,
  layout?: string,
  placeholders = false,
  manual?: Pp5ManualFields
) {
  const teacher = report
    ? [report.teacher.firstName, report.teacher.lastName].filter(Boolean).join(' ') ||
      report.teacher.username
    : '';
  const rows = report ? buildGradeResultRows(report) : [];
  const values = new Map<string, string>();
  const blocks = new Map<string, string>();
  const field = (label: string, value?: string | number | null, key?: string) => {
    const text = String(value ?? '').trim() || '........................';
    if (key) values.set(key, text);
    return `${label} ${key && placeholders ? pp5Field(key) : escapeHtml(text)}`;
  };
  const block = (key: string, html: string) => {
    let content = html;
    if (key === 'assessment-summary') {
      const fragment = parseFragment(html);
      const table = fragment.childNodes.find(tree.isElementNode);
      if (table) addPp5AssessmentGap(table);
      content = serialize(fragment);
    }
    blocks.set(key, content);
    if (!placeholders) return content;
    if (readPp5TableKey(key)) return tagPp5Table(key, content);
    return key === 'logo' && content ? content : `<p>${pp5Text(pp5Field(key))}</p>`;
  };
  const fields = [
    field('โรงเรียน', report?.schoolName ?? schoolName, 'school'),
    [field('อำเภอ / เขต'), field('จังหวัด')].join('　'),
    [
      field('ชั้นเรียนศึกษา', report?.classroom.gradeLevel, 'grade-level'),
      field('ห้อง', report?.classroom.name ?? manual?.classroom, 'classroom'),
      field('ภาคเรียน', report?.semesterName ?? manual?.semester, 'semester'),
      field('ปีการศึกษา', report?.classroom.academicYear ?? manual?.year, 'year'),
    ].join('　'),
    [
      field('รายวิชา', report?.subject.name ?? manual?.subject, 'subject'),
      field('รหัสวิชา', report?.subject.code, 'subject-code'),
    ].join('　'),
    [
      field('หน่วยกิต', report?.subject.credits, 'credits'),
      field('เวลาเรียน'),
      'ชั่วโมง/สัปดาห์',
    ].join('　'),
    field('ครูผู้สอน', teacher, 'teacher'),
    field('ครูที่ปรึกษา'),
  ];
  const grades = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0', 'ร', 'มส', 'มผ'];
  const gradeCounts = grades.map((grade) => rows.filter((row) => row.grade === grade).length);
  const percentage = (count: number) => (rows.length ? (count * 100) / rows.length : 0).toFixed(2);
  const assessmentHeaders = ['3=ดีเยี่ยม', '2=ดี', '1=ผ่าน', '0=ไม่ผ่าน'];
  const assessment = (key: 'desirableAttributesLevel' | 'readingThinkingWritingLevel') => {
    const counts = [3, 2, 1, 0].map(
      (level) => rows.filter(({ student }) => student[key] === level).length
    );
    return [
      counts.map((count) => (report ? count : '')),
      counts.map((count) => (report ? percentage(count) : '')),
    ];
  };
  const attributesAssessment = assessment('desirableAttributesLevel');
  const readingAssessment = assessment('readingThinkingWritingLevel');
  const heading = (text: string) =>
    `<p style="line-height:1.25;margin-top:10px;margin-bottom:4px"><strong>${pp5Text(text)}</strong></p>`;
  const columns = [
    'เลขที่',
    'ชื่อ–นามสกุล',
    'ภาระงาน',
    'แบบทดสอบ',
    'กลางภาค',
    'ปลายภาค',
    'อื่น ๆ',
    'รวม',
    'ร้อยละ',
    'ผลการเรียน',
    'คุณลักษณะ',
    'อ่าน คิดวิเคราะห์ และเขียน',
    'กิจกรรม',
  ];
  const activityLabels = { pass: 'ผ่าน', fail: 'ไม่ผ่าน', pending: 'รอประเมิน' };
  const studentRows = rows.map(({ student, categoryScores, total, normalized, grade }) => [
    student.studentNumber ?? '',
    [student.firstName, student.lastName].filter(Boolean).join(' ') || student.username,
    categoryScores.assignment,
    categoryScores.quiz,
    categoryScores.midterm,
    categoryScores.final,
    categoryScores.other,
    total,
    normalized.toFixed(2),
    grade,
    student.desirableAttributesLevel ?? '–',
    student.readingThinkingWritingLevel ?? '–',
    student.activityResult ? activityLabels[student.activityResult] : '–',
  ]);
  const generated = [
    block(
      'logo',
      logo
        ? `<img src="${logo.src}" width="${logo.width}" height="${logo.height}" alt="${DOCUMENT_SCHOOL_LOGO_ALT}">`
        : ''
    ),
    `<h2 style="text-align:center;line-height:1.25;margin-top:0px;margin-bottom:12px">${pp5Text('แบบบันทึกผลการเรียนประจำรายวิชา')}</h2>`,
    ...fields.map(
      (value) =>
        `<p style="line-height:1.25;margin-top:0px;margin-bottom:3px">${pp5Text(value)}</p>`
    ),
    heading('สรุปผลการประเมิน'),
    block(
      'grade-summary',
      pp5Table(
        [
          { text: 'จำนวนนักเรียน', rowspan: 2 },
          { text: 'ระดับผลการเรียน', colspan: 8 },
          { text: 'ผลการประเมิน', colspan: 3 },
        ],
        [
          [report ? `${rows.length} คน` : '', ...gradeCounts.map((count) => (report ? count : ''))],
          ['คิดเป็นร้อยละ', ...gradeCounts.map((count) => (report ? percentage(count) : ''))],
        ],
        grades
      )
    ),
    block(
      'assessment-summary',
      pp5Table(
        [
          { text: 'ผลการประเมินคุณลักษณะอันพึงประสงค์', colspan: 4 },
          { text: 'ผลการประเมินการอ่าน คิดวิเคราะห์และเขียน', colspan: 4 },
        ],
        attributesAssessment.map((row, index) => [...row, ...readingAssessment[index]]),
        [...assessmentHeaders, ...assessmentHeaders]
      )
    ),
    heading(PP5_ACTIVITY_HEADING),
    block('activity-summary', pp5ActivityTable(report)),
    pp5ApprovalSection(),
    `<h2 data-page-break-before="true" style="text-align:center">${pp5Text('แบบบันทึกผลการพัฒนาคุณภาพผู้เรียน (ปพ.5)')}</h2>`,
    block('student-scores', pp5Table(columns, report ? studentRows : [columns.map(() => '')])),
    block(
      'note',
      note.trim()
        ? `<p>${pp5Text(`<strong>หมายเหตุ</strong> ${escapeHtml(note.trim()).replaceAll('\n', '<br>')}`)}</p>`
        : ''
    ),
  ].join('');
  if (!layout) return applyDefaultPp5Sections(generated);

  blocks.set(
    'attributes-summary',
    pp5Table(assessmentHeaders, assessment('desirableAttributesLevel'))
  );
  blocks.set(
    'reading-summary',
    pp5Table(assessmentHeaders, assessment('readingThinkingWritingLevel'))
  );
  return applyDefaultPp5Sections(
    fillPp5Fields(upgradePp5ApprovalSection(layout), values, blocks, placeholders)
  );
}

function serializePp5Layout(html: string) {
  return html.replace(/<img\b[^>]*>/gi, (image) =>
    image.includes(` alt="${DOCUMENT_SCHOOL_LOGO_ALT}"`)
      ? `<p>${pp5Text(pp5Field('logo'))}</p>`
      : image
  );
}

export function InternalFormDocumentView({
  backPath,
  documentsPath,
  document: savedDocument,
  templateMode = false,
  initialPreview = false,
}: {
  backPath: string;
  documentsPath: string;
  document?: UserDocument;
  templateMode?: boolean;
  initialPreview?: boolean;
}) {
  const { user } = useAuthContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const templateSlug = savedDocument?.template_slug ?? 'pp5';
  const template = getSchoolDocumentTemplate(templateSlug) ?? undefined;
  const isPp5 = templateSlug === 'pp5';
  const savedContent = savedDocument?.content;
  const signingTasks = getLatestDocumentDecisions(
    [...(savedDocument?.workflow ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))
  ).reverse();
  const configuredSigners = savedContent?.signers?.filter(({ name }) => name.trim()) ?? [];
  const [formTitle, setFormTitle] = useState(savedDocument?.title ?? '');
  const [formPurpose, setFormPurpose] = useState(savedDocument?.purpose ?? '');
  const savedFields = savedContent?.documentFieldValues;
  const readOnly = Boolean(savedDocument && savedDocument.status !== 'draft');
  const [manualMode, setManualMode] = useState(savedFields?.['pp5-manual'] === 'true');
  const [manualFields, setManualFields] = useState<Pp5ManualFields>(() =>
    Object.fromEntries(pp5ManualKeys.map((key) => [key, savedFields?.[`pp5-manual-${key}`] ?? '']))
  );
  const [selectedYear, setYear] = useState<string | null>(savedFields?.['academic-year'] ?? null);
  const [semesterId, setSemesterId] = useState(savedFields?.['semester-id'] ?? '');
  const [classroomId, setClassroomId] = useState(savedFields?.['classroom-id'] ?? '');
  const [assignmentId, setAssignmentId] = useState(savedFields?.['teacher-assignment-id'] ?? '');
  const [note, setNote] = useState(savedFields?.['note'] ?? '');
  const [previewOpen, setPreviewOpen] = useState(initialPreview);
  const editorRef = useRef<Editor | null>(null);
  const removedActivity = useRef('');
  const [activityOverride, setActivityOverride] = useState<boolean | null>(null);
  const [approvalOverride, setApprovalOverride] = useState<string>();
  const [sectionMenu, setSectionMenu] = useState<{
    pageStart?: number;
    top: number;
    left: number;
    splitAt?: number;
    orientation?: DocumentPaperOrientation;
  } | null>(null);
  const [templateDetailsOverride, setTemplateDetailsOverride] = useState<TemplateDetails | null>(
    null
  );
  const [detailsDraft, setDetailsDraft] = useState<TemplateDetails | null>(null);
  const [approvalDraft, setApprovalDraft] = useState<{
    index?: number;
    role: string;
    person: Pp5Signer | null;
  } | null>(null);
  const [approvalMenu, setApprovalMenu] = useState<{ anchor: HTMLElement; index: number } | null>(
    null
  );
  const signingPeople = useQuery({
    queryKey: ['document-signers', user?.school_id],
    queryFn: ({ signal }) => listDocumentSigners(signal),
    enabled: Boolean(user?.school_id && isPp5 && !readOnly),
  });
  const [pageOverrides, setPageOverrides] = useState<PageSettings>({});
  const [edited, setEdited] = useState<{
    html: string;
    report?: ScoreReport;
    manual?: Pp5ManualFields;
    note: string;
    key: string;
  } | null>(() => {
    if (!savedDocument || !savedContent) return null;
    const html =
      savedContent.bodyHtml ?? (template ? templateDocumentHtml(template, savedContent) : '');
    return {
      html:
        isPp5 && savedDocument.status === 'draft'
          ? applyDefaultPp5Sections(upgradePp5ApprovalSection(html))
          : html,
      note: savedFields?.note ?? '',
      manual: manualMode ? manualFields : undefined,
      key: savedDocument.id,
    };
  });
  const [editorVersion, setEditorVersion] = useState(0);

  const school = useQuery({
    queryKey: ['school', user?.school_id],
    queryFn: () => getSchool(user!.school_id!),
    enabled: Boolean(user?.school_id),
  });

  const reviews = useQuery({
    queryKey: ['grade-reviews', user?.school_id, user?.id, 'registrar'],
    queryFn: ({ signal }) => listRegistrarGradeReviews(signal),
    enabled: Boolean(isPp5 && !templateMode && user?.school_id),
  });
  const types = useQuery({
    queryKey: ['document-type-options', user?.school_id, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    enabled: Boolean(!templateMode && user?.school_id && !savedContent?.documentTypeId),
  });
  const assignments = (reviews.data ?? []).filter(
    (item) => approved(item.review?.status) && item.classroom && item.semester && item.subject
  );
  const yearLabel = (item: (typeof assignments)[number]) =>
    item.classroom?.academic_year?.year || 'ไม่ระบุ';
  const years = [...new Set(assignments.map(yearLabel))].sort((a, b) =>
    b.localeCompare(a, 'th', { numeric: true })
  );
  const savedAssignment = assignments.find(
    (item) => item.id === savedFields?.['teacher-assignment-id']
  );
  const year = selectedYear ?? (savedAssignment ? yearLabel(savedAssignment) : '');
  const yearAssignments = assignments.filter((item) => yearLabel(item) === year);
  const semesters = new Map(
    yearAssignments.map((item) => [item.semester!.id, item.semester!.name])
  );
  const termAssignments = yearAssignments.filter((item) => item.semester?.id === semesterId);
  const classrooms = new Map(
    termAssignments.map(({ classroom }) => [
      classroom!.id,
      [classroom!.grade_level, classroom!.name].filter(Boolean).join(' '),
    ])
  );
  const subjects = termAssignments.filter((item) => item.classroom?.id === classroomId);
  const selected = subjects.find((item) => item.id === assignmentId);
  const type = types.data?.find((item) => item.name.trim() === INTERNAL_FORM_DOCUMENT_TYPE_NAME);
  const scores = useQuery({
    queryKey: ['registrar-pp5-report', user?.school_id, user?.id, selected?.id],
    queryFn: () => getScoreReport(selected!.id),
    enabled: Boolean(selected && !manualMode),
  });
  const report = manualMode ? undefined : scores.data;
  const logoUrl = school.data ? school.data.logo_url : report?.schoolLogoUrl;
  const logo = useQuery({
    queryKey: ['registrar-pp5-logo', user?.school_id, logoUrl],
    queryFn: async () => {
      if (!logoUrl || !user?.school_id) return null;
      const image = await loadPp5Logo(logoUrl).catch(() => null);
      return image ?? loadPp5Logo(`/api/schools/${encodeURIComponent(user.school_id)}/logo`);
    },
    enabled: Boolean(isPp5 && logoUrl && user?.school_id),
  });
  const schoolName = school.data?.name ?? '';
  const layoutQueryKey = [
    DOCUMENT_TEMPLATES_QUERY_KEY,
    user?.school_id,
    PP5_REGISTRAR_TEMPLATE_SLUG,
    user?.role,
  ];
  const layoutQuery = useQuery({
    queryKey: layoutQueryKey,
    queryFn: ({ signal }) => getSavedDocumentTemplate(PP5_REGISTRAR_TEMPLATE_SLUG, signal),
    enabled: Boolean(isPp5 && user?.school_id),
  });
  const publishedLayout = layoutQuery.data?.published?.content;
  const templateDetails = templateDetailsOverride ?? {
    title: layoutQuery.data?.published?.title ?? 'ปพ.5 แบบบันทึกผลการพัฒนาคุณภาพผู้เรียน',
    purpose: layoutQuery.data?.published?.purpose ?? 'แม่แบบแบบฟอร์มงานทะเบียน ปพ.5',
  };
  const layout = publishedLayout?.bodyHtml;
  let generated = isPp5
    ? buildPp5Content(
        report,
        note,
        schoolName,
        logo.data,
        layout,
        templateMode,
        manualMode ? manualFields : undefined
      )
    : '';
  if (approvalOverride !== undefined) {
    const root = parseFragment(generated);
    const section = readPp5Approval(root);
    const { heading, table } = section;
    if (table) {
      for (const node of parseFragment(approvalOverride).childNodes) {
        tree.insertBefore(root, node, table);
      }
      tree.detachNode(table);
      if (!approvalOverride && heading) tree.detachNode(heading);
    } else if (approvalOverride) {
      insertPp5ApprovalTable(root, section, approvalOverride);
    }
    generated = serialize(root);
  }
  const activitySection = (gradeReport?: ScoreReport) => {
    const table = pp5ActivityTable(gradeReport);
    return `<p style="line-height:1.25;margin-top:10px;margin-bottom:4px"><strong>${pp5Text(PP5_ACTIVITY_HEADING)}</strong></p>${
      templateMode ? tagPp5Table('activity-summary', table) : table
    }`;
  };
  const prepared =
    isPp5 && activityOverride !== null
      ? togglePp5Activity(generated, activityOverride, activitySection(report)).html
      : generated;
  const editorKey =
    edited?.key ??
    JSON.stringify([
      editorVersion,
      report?.teacherAssignmentId,
      note,
      schoolName,
      logoUrl,
      Boolean(logo.data),
      layout,
      activityOverride,
      approvalOverride,
      manualMode ? manualFields : null,
    ]);

  const sourceReport = edited ? edited.report : report;
  const sourceManual = edited ? edited.manual : manualMode ? manualFields : undefined;
  const sourceNote = edited?.note ?? note;
  const bodyHtml = edited?.html ?? prepared;
  const showActivity = isPp5 && locatePp5Activity(parseFragment(bodyHtml)).length > 0;
  const approvalRoles = isPp5 ? readPp5Approval(parseFragment(bodyHtml)).rows : [];
  const savedApprovalRoles =
    isPp5 && savedContent?.bodyHtml && !readOnly
      ? readPp5Approval(parseFragment(savedContent.bodyHtml)).rows
      : [];
  const showApprovalCards =
    isPp5 &&
    !readOnly &&
    (!configuredSigners.length || approvalRoles.length > 0 || savedApprovalRoles.length > 0);
  const menuRole = approvalMenu ? approvalRoles[approvalMenu.index] : undefined;
  const pp5SignersById = new Map<string, NonNullable<DocumentContent['signers']>[number]>();
  for (const { person, role } of approvalRoles) {
    if (person && !pp5SignersById.has(person.id)) {
      pp5SignersById.set(person.id, {
        personId: person.id,
        name: person.name,
        position: person.position || role,
        role: 'SIGNATORY',
      });
    }
  }
  const pp5Signers = [...pp5SignersById.values()];
  const savedApprovalIds = new Set(savedApprovalRoles.map(({ person }) => person?.id));
  const otherConfiguredSigners = configuredSigners.filter(
    ({ personId }) => !personId || !savedApprovalIds.has(personId)
  );
  const people = signingPeople.data ?? [];
  const dialogPerson = approvalDraft?.person;
  const peopleOptions =
    dialogPerson && !people.some(({ id }) => id === dialogPerson.id)
      ? [dialogPerson, ...people]
      : people;
  const otherSignerIds = new Set(
    approvalRoles.flatMap(({ person }, index) =>
      person && index !== approvalDraft?.index ? [person.id] : []
    )
  );
  for (const { personId } of otherConfiguredSigners) {
    if (personId) otherSignerIds.add(personId);
  }
  const otherSignerCount =
    otherSignerIds.size + otherConfiguredSigners.filter(({ personId }) => !personId).length;

  function updateApprovalRole(index: number | undefined, role?: string, person?: Pp5Signer | null) {
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed || !editor.isEditable || saveLayout.isPending) return;
    const root = parseFragment(editor.getHTML());
    const section = readPp5Approval(root);
    const { heading, table, body, rows } = section;

    if (index !== undefined) {
      const entry = rows[index];
      if (!entry) return;
      if (role) {
        if (role !== entry.role) {
          for (const child of [...entry.label.childNodes]) tree.detachNode(child);
          for (const child of parseFragment(pp5Text(escapeHtml(role))).childNodes) {
            tree.appendChild(entry.label, child);
          }
        }
        if (
          (person &&
            (person.id !== entry.person?.id ||
              person.name !== entry.person.name ||
              person.position !== entry.person.position ||
              (!person.position && role !== entry.role))) ||
          (!person && entry.person)
        ) {
          const fragment = parseFragment(pp5ApprovalSignature(role, person, entry.slotId));
          for (const line of fragment.childNodes) {
            if (entry.signatureLines[0])
              tree.insertBefore(entry.signatureCell, line, entry.signatureLines[0]);
            else tree.appendChild(entry.signatureCell, line);
          }
          entry.signatureLines.forEach((line) => tree.detachNode(line));
        }
      } else {
        tree.detachNode(entry.row);
        if (body && table && !body.childNodes.some(tree.isElementNode)) {
          tree.detachNode(table);
          if (heading) tree.detachNode(heading);
        }
      }
    } else if (role) {
      const rowHtml = pp5ApprovalRow(role, false, false, person);
      if (body) {
        const row = parseFragment(body, rowHtml, {}).childNodes.find(tree.isElementNode);
        if (row) tree.appendChild(body, row);
      } else {
        insertPp5ApprovalTable(root, section, `<table><tbody>${rowHtml}</tbody></table>`);
      }
    }
    if (!templateMode) {
      const updatedTable = readPp5Approval(root).table;
      setApprovalOverride(updatedTable ? serializeOuter(updatedTable) : '');
    }
    if (templateMode || edited) {
      editor.commands.setContent(serialize(root), { emitUpdate: true });
    }
    setApprovalDraft(null);
  }

  function changeActivityVisibility(show: boolean) {
    if (!edited) {
      setActivityOverride(show);
      return;
    }
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed || !editor.isEditable) return;

    const currentHtml = editor.getHTML();
    const next = togglePp5Activity(
      currentHtml,
      show,
      removedActivity.current || activitySection(sourceReport)
    );
    if (next.html === currentHtml) return;
    if (next.removed) removedActivity.current = next.removed;
    editor.commands.setContent(next.html, { emitUpdate: true });
  }

  function setSectionOrientation(
    position: number,
    orientation: DocumentPaperOrientation,
    split = false
  ) {
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    const { doc, schema, tr } = editor.state;
    const node = doc.nodeAt(position);
    if (!node) return;
    const attrs = { sectionOrientation: orientation, pageBreakBefore: position > 0 };
    if (node.type.name === 'heading' || node.type.name === 'paragraph') {
      tr.setNodeMarkup(position, undefined, { ...node.attrs, ...attrs });
    } else if (split || position === 0) {
      const marker = schema.nodes.paragraph.create(attrs);
      if (!tr.insert(position, marker).docChanged) return;
    } else return;
    editor.view.dispatch(tr);
  }

  function setPageOrientation(orientation: DocumentPaperOrientation) {
    const editor = editorRef.current;
    const start = sectionMenu?.pageStart;
    if (
      start === undefined ||
      sectionMenu?.orientation === orientation ||
      !editor ||
      editor.isDestroyed ||
      !editor.isEditable
    )
      return;

    const { doc, tr } = editor.state;
    const position = doc.resolve(start);
    if (position.depth === 0) {
      setSectionOrientation(start, orientation, true);
      return;
    }
    if (position.depth !== 1 || !position.parent.isTextblock) return;
    if (position.parentOffset === 0) {
      setSectionOrientation(position.before(1), orientation, true);
      return;
    }
    if (
      position.parent.attrs.signatureSlot ||
      position.parent.attrs.directiveBlock ||
      !canSplit(doc, start)
    )
      return;

    tr.split(start);
    const newBlockStart = start + 1;
    const block = tr.doc.nodeAt(newBlockStart);
    if (!block) return;
    tr.setNodeMarkup(newBlockStart, undefined, {
      ...block.attrs,
      sectionOrientation: orientation,
      pageBreakBefore: true,
    });
    editor.view.dispatch(tr);
  }

  const documentReady = Boolean(
    (report || sourceManual?.subject?.trim() || edited || savedDocument) &&
    (bodyHtml
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .trim() ||
      /<img\b/i.test(bodyHtml))
  );
  const title =
    formTitle ||
    [
      'ปพ.5',
      sourceReport?.subject.name ?? sourceManual?.subject?.trim(),
      sourceReport?.classroom.gradeLevel,
      sourceReport?.classroom.name,
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 200);
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const pageSource = savedDocument ? savedContent : publishedLayout;
  const pageSettings: PageSettings = {
    pageOrientation: pageSource?.pageOrientation ?? (isPp5 ? 'portrait' : undefined),
    pageSize: pageSource?.pageSize,
    pageColor: pageSource?.pageColor,
    pageMargin: pageSource?.pageMargin,
    pageHeader: pageSource?.pageHeader,
    pageFooter: pageSource?.pageFooter,
    pageVerticalMargins: pageSource?.pageVerticalMargins,
    pageHorizontalMargins: pageSource?.pageHorizontalMargins,
    ...pageOverrides,
  };
  const updatePageSettings = (settings: PageSettings) =>
    setPageOverrides((previous) => ({ ...previous, ...settings }));
  const content: DocumentContent = {
    ...templateDocumentContent(
      template,
      sourceReport?.schoolName ?? school.data?.name ?? '',
      '',
      '',
      date
    ),
    recipient: '',
    sections: [],
    ...savedContent,
    ...pageSettings,
    bodyHtml,
    ...(isPp5 &&
      !readOnly && {
        signers: [
          ...pp5Signers.map((signer) => ({
            ...signer,
            role:
              configuredSigners.find(({ personId }) => personId === signer.personId)?.role ||
              signer.role,
          })),
          ...otherConfiguredSigners.filter(
            ({ personId }) => !personId || !pp5SignersById.has(personId)
          ),
        ],
      }),
    documentTypeId: savedContent?.documentTypeId || type?.id,
    documentTypeName: savedContent?.documentTypeName || type?.name,
    documentFieldValues: isPp5
      ? {
          ...savedFields,
          ...(sourceReport && {
            'academic-year': sourceReport.classroom.academicYear ?? 'ไม่ระบุ',
            'semester-id': sourceReport.semesterId,
            'classroom-id': sourceReport.classroom.id,
            'teacher-assignment-id': sourceReport.teacherAssignmentId,
          }),
          ...(sourceManual && {
            'academic-year': '',
            'semester-id': '',
            'classroom-id': '',
            'teacher-assignment-id': '',
            ...Object.fromEntries(
              pp5ManualKeys.map((key) => [`pp5-manual-${key}`, sourceManual[key]?.trim() ?? ''])
            ),
          }),
          'pp5-manual': sourceManual ? 'true' : 'false',
          note: sourceNote.trim(),
        }
      : savedFields,
  };

  const saveLayout = useMutation({
    mutationFn: () =>
      saveDocumentTemplate(PP5_REGISTRAR_TEMPLATE_SLUG, false, 'publish', {
        title: templateDetails.title,
        purpose: templateDetails.purpose,
        content: { ...pageSettings, bodyHtml: serializePp5Layout(bodyHtml), signers: pp5Signers },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [DOCUMENT_TEMPLATES_QUERY_KEY] });
      toast.success('บันทึกแม่แบบ ปพ.5 แล้ว');
    },
  });
  const layoutPending = !savedDocument && isPp5 && layoutQuery.isPending;
  const layoutUnavailable = layoutPending || (isPp5 && layoutQuery.isError);

  const save = useMutation({
    mutationFn: async (openSigning: boolean) => {
      if (readOnly || !title.trim() || !documentReady || !content.documentTypeId) {
        throw new Error('กรุณาระบุเนื้อหาและประเภทเอกสาร');
      }
      if (sourceReport) {
        const submission = await getGradeReviewSubmission(sourceReport.teacherAssignmentId);
        if (!approved(submission?.status)) {
          throw new Error('ผลการเรียนที่ใช้ในเอกสารยังไม่ได้รับอนุมัติ');
        }
      }

      const payload = {
        templateSlug,
        title: title.trim(),
        content,
        purpose: formPurpose.trim(),
      };
      const document = savedDocument
        ? await updateMyDocument(savedDocument.id, payload)
        : await createMyDocument(payload);
      return { document, openSigning };
    },
    onSuccess: async ({ document, openSigning }) => {
      queryClient.setQueryData(['my-document', user?.school_id, user?.id, document.id], document);
      await queryClient.invalidateQueries({ queryKey: ['my-documents'] });
      router.replace(
        openSigning
          ? `${documentsPath}/${encodeURIComponent(document.id)}?mode=signing`
          : documentsPath
      );
    },
  });

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        alignItems={{ xs: 'stretch', md: 'center' }}
        justifyContent="space-between"
      >
        <Stack direction="row" spacing={1.5} alignItems="center">
          <BackButton
            href={backPath}
            label={savedDocument ? 'กลับหน้าเอกสารของฉัน' : 'กลับหน้าแบบฟอร์มงานทะเบียน'}
          />
          <Typography component="h1" variant="h3">
            {templateMode
              ? (templateDetailsOverride?.title ??
                layoutQuery.data?.published?.title ??
                'แก้ไขแม่แบบ ปพ.5')
              : savedDocument || formTitle
                ? title
                : 'จัดทำ ปพ.5'}
          </Typography>
          {templateMode && (
            <Tooltip title="แก้ไขรายละเอียดแม่แบบ">
              <IconButton
                aria-label="แก้ไขรายละเอียดแม่แบบ"
                aria-haspopup="dialog"
                disabled={layoutUnavailable || saveLayout.isPending}
                onClick={() => setDetailsDraft({ ...templateDetails })}
                sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', flexShrink: 0 }}
              >
                <RiAddLine size={22} aria-hidden />
              </IconButton>
            </Tooltip>
          )}
          {isPp5 && !templateMode && !readOnly && (
            <Tooltip title="แก้ไขรายละเอียดเอกสาร">
              <IconButton
                aria-label="แก้ไขรายละเอียดเอกสาร"
                aria-haspopup="dialog"
                disabled={save.isPending}
                onClick={() => setDetailsDraft({ title, purpose: formPurpose })}
                sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', flexShrink: 0 }}
              >
                <RiEditLine size={20} aria-hidden />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ ml: { md: 'auto' }, flexWrap: 'wrap', justifyContent: 'flex-end' }}
        >
          <Button
            variant="outlined"
            disabled={!bodyHtml || save.isPending}
            onClick={() => setPreviewOpen(true)}
          >
            พรีวิวเอกสาร
          </Button>
          {templateMode ? (
            <>
              <Button
                component={RouterLink}
                href={`${backPath}/pp5?create=1`}
                variant="outlined"
                disabled={layoutUnavailable || saveLayout.isPending}
              >
                ใช้แม่แบบ
              </Button>
              <Button
                variant="contained"
                loading={saveLayout.isPending}
                disabled={!bodyHtml || layoutUnavailable}
                onClick={() => saveLayout.mutate()}
              >
                บันทึกแม่แบบ
              </Button>
            </>
          ) : !readOnly ? (
            <>
              <Button
                variant="outlined"
                disabled={
                  (!savedDocument && layoutUnavailable) ||
                  !title.trim() ||
                  !documentReady ||
                  !content.documentTypeId ||
                  save.isPending
                }
                onClick={() => save.mutate(false)}
              >
                บันทึกฉบับร่าง
              </Button>
              <Button
                variant="contained"
                loading={save.isPending}
                disabled={
                  (!savedDocument && layoutUnavailable) ||
                  !title.trim() ||
                  !documentReady ||
                  !content.documentTypeId
                }
                onClick={() => save.mutate(true)}
              >
                บันทึกและตั้งค่าการลงนาม
              </Button>
            </>
          ) : null}
        </Stack>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gap: 3,
          alignItems: 'start',
          gridTemplateAreas: { xs: '"form" "preview"', md: '"preview form"' },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 400px' },
        }}
      >
        <Card variant="outlined" sx={{ minWidth: 0, gridArea: 'preview' }}>
          <Stack spacing={2.5}>
            {selected && scores.isFetching && !report && (
              <Typography color="text.secondary" role="status" sx={{ px: 2, pt: 2 }}>
                กำลังโหลดผลการเรียนรายวิชา…
              </Typography>
            )}
            {layoutPending ? (
              <Typography color="text.secondary" role="status" sx={{ p: 2 }}>
                กำลังโหลดเค้าโครงกระดาษ…
              </Typography>
            ) : !savedDocument && layoutUnavailable ? null : (
              <Box
                sx={
                  isPp5
                    ? {
                        [`&& .tiptap.ProseMirror :is(td, th) p[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}]:not([${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}])`]:
                          {
                            marginInline: '0 auto',
                            paddingInlineStart: 0,
                          },
                        [`&& .tiptap.ProseMirror[contenteditable="true"] :is(td, th) p[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}]:not([${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}])`]:
                          { paddingTop: '28px' },
                      }
                    : undefined
                }
                onContextMenu={(event) => {
                  const editor = editorRef.current;
                  if (event.defaultPrevented || !editor || editor.isDestroyed || !editor.isEditable)
                    return;
                  if (
                    event.target instanceof Element &&
                    event.target.closest('button, [role="menu"]')
                  )
                    return;
                  event.preventDefault();
                  const { doc, selection } = editor.state;
                  const hit = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
                  const point = hit ? doc.resolve(hit.pos) : selection.$from;
                  const blockStart = point.depth ? point.before(1) : point.pos;
                  const page = getEditorPageStart(editor.view, event.clientY);
                  const pageStart = page && doc.resolve(page.position);
                  let sectionStart = 0;
                  let orientation: DocumentPaperOrientation | undefined;
                  doc.forEach((node, position) => {
                    if (position > blockStart) return;
                    const value = readDocumentSectionOrientation(node.attrs.sectionOrientation);
                    if (!value) return;
                    sectionStart = position;
                    orientation = value;
                  });
                  setSectionMenu({
                    pageStart:
                      pageStart &&
                      (pageStart.depth === 0 ||
                        (pageStart.depth === 1 &&
                          pageStart.parent.isTextblock &&
                          (pageStart.parentOffset === 0 ||
                            (!pageStart.parent.attrs.signatureSlot &&
                              !pageStart.parent.attrs.directiveBlock &&
                              canSplit(doc, pageStart.pos)))))
                        ? pageStart.pos
                        : undefined,
                    orientation: page?.orientation ?? orientation,
                    top: event.clientY,
                    left: event.clientX,
                    splitAt:
                      blockStart > sectionStart && blockStart < doc.content.size
                        ? blockStart
                        : undefined,
                  });
                }}
              >
                <DocumentEditor
                  key={editorKey}
                  value={bodyHtml}
                  onCreate={({ editor }) => {
                    editorRef.current = editor;
                  }}
                  onChange={(html) =>
                    setEdited({
                      html,
                      report: sourceReport,
                      manual: sourceManual,
                      note: sourceNote,
                      key: editorKey,
                    })
                  }
                  placeholder={
                    isPp5
                      ? 'พิมพ์เนื้อหา ปพ.5 หรือเลือกรายวิชาเพื่อเติมข้อมูล…'
                      : 'พิมพ์เนื้อหาแบบฟอร์ม…'
                  }
                  editable={
                    !readOnly &&
                    !save.isPending &&
                    !saveLayout.isPending &&
                    (!templateMode || !layoutUnavailable)
                  }
                  documentSignatures={savedContent?.electronicSignatures}
                  changeDelay={0}
                  documentFormat
                  defaultDocumentFontFamily={isPp5 ? PP5_FONT_FAMILY : undefined}
                  defaultDocumentFontSize={isPp5 ? PP5_FONT_SIZE_PT / CSS_PX_TO_POINTS : undefined}
                  documentPage={{
                    landscape: pageSettings.pageOrientation === 'landscape',
                    size: pageSettings.pageSize,
                    color: pageSettings.pageColor,
                    margin: pageSettings.pageMargin ?? 'template',
                    header: pageSettings.pageHeader,
                    footer: pageSettings.pageFooter,
                    verticalMargins: pageSettings.pageVerticalMargins ?? undefined,
                    horizontalMargins: pageSettings.pageHorizontalMargins ?? undefined,
                    onHeaderChange: (pageHeader) => updatePageSettings({ pageHeader }),
                    onFooterChange: (pageFooter) => updatePageSettings({ pageFooter }),
                    onVerticalMarginsChange: (pageVerticalMargins) =>
                      updatePageSettings({ pageVerticalMargins }),
                    onHorizontalMarginsChange: (pageHorizontalMargins) =>
                      updatePageSettings({ pageHorizontalMargins }),
                    onPageSetup: (value) =>
                      updatePageSettings({
                        pageOrientation: value.orientation,
                        pageSize: value.size,
                        pageColor: value.color,
                        pageMargin: value.margin,
                        pageVerticalMargins: value.verticalMargins ?? null,
                        pageHorizontalMargins: value.horizontalMargins ?? null,
                      }),
                    onPreview: () => setPreviewOpen(true),
                  }}
                  fullItem
                />
              </Box>
            )}
          </Stack>
        </Card>

        <Stack spacing={2} sx={{ minWidth: 0, gridArea: 'form' }}>
          <Card variant="outlined" sx={{ p: 3 }}>
            <Stack spacing={2.5}>
              {templateMode ? (
                <>
                  <Typography component="h2" variant="h6">
                    แม่แบบ ปพ.5
                  </Typography>
                  <Typography variant="subtitle2">{templateDetails.title}</Typography>
                  {templateDetails.purpose && (
                    <Typography color="text.secondary" variant="body2">
                      {templateDetails.purpose}
                    </Typography>
                  )}
                  <Typography color="text.secondary" variant="body2">
                    จัดข้อความและย้ายตำแหน่งช่องตัวแปรในวงเล็บเหลี่ยมได้
                    ระบบจะเติมข้อมูลจริงเมื่อจัดทำ ปพ.5 ตัวแปรโลโก้และตารางควรอยู่แยกบรรทัด
                  </Typography>
                  {saveLayout.isError && <Alert severity="error">{saveLayout.error.message}</Alert>}
                </>
              ) : isPp5 ? (
                <>
                  <Typography component="h2" variant="h6">
                    ข้อมูลผลการเรียน
                  </Typography>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={manualMode}
                        disabled={readOnly || save.isPending}
                        onChange={(_, checked) => setManualMode(checked)}
                      />
                    }
                    label="กรอกข้อมูลเอง"
                  />
                  {!manualMode &&
                    !readOnly &&
                    (reviews.isError ? (
                      <Alert
                        severity="error"
                        action={<Button onClick={() => void reviews.refetch()}>ลองใหม่</Button>}
                      >
                        {reviews.error.message}
                      </Alert>
                    ) : reviews.isPending ? (
                      <Typography variant="body2" color="text.secondary" role="status">
                        กำลังโหลดรายวิชา…
                      </Typography>
                    ) : years.length === 0 ? (
                      <Alert severity="info">
                        ยังไม่มีรายวิชาที่ผลการเรียนได้รับอนุมัติและสามารถใช้จัดทำ ปพ.5 ได้
                      </Alert>
                    ) : null)}
                  <Box
                    sx={{
                      display: 'grid',
                      gap: 2,
                      gridTemplateColumns: {
                        xs: '1fr',
                        sm: 'repeat(2, minmax(0, 1fr))',
                        md: '1fr',
                      },
                    }}
                  >
                    {manualMode ? (
                      pp5ManualKeys.map((key) => (
                        <TextField
                          key={key}
                          label={PP5_MANUAL_FIELDS[key]}
                          value={manualFields[key] ?? ''}
                          disabled={readOnly || save.isPending}
                          onChange={(event) =>
                            setManualFields((current) => ({
                              ...current,
                              [key]: event.target.value,
                            }))
                          }
                          slotProps={{ htmlInput: { maxLength: 200 } }}
                        />
                      ))
                    ) : (
                      <>
                        <TextField
                          select
                          label="ปีการศึกษา"
                          value={year}
                          disabled={readOnly || !years.length || save.isPending}
                          onChange={(event) => {
                            setYear(event.target.value);
                            setSemesterId('');
                            setClassroomId('');
                            setAssignmentId('');
                          }}
                        >
                          {years.map((value) => (
                            <MenuItem key={value} value={value}>
                              {value}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          select
                          label="ภาคเรียน"
                          value={semesterId}
                          disabled={readOnly || !year || save.isPending}
                          onChange={(event) => {
                            setSemesterId(event.target.value);
                            setClassroomId('');
                            setAssignmentId('');
                          }}
                        >
                          {[...semesters].map(([id, name]) => (
                            <MenuItem key={id} value={id}>
                              {name}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          select
                          label="ห้องเรียน"
                          value={classroomId}
                          disabled={readOnly || !semesterId || save.isPending}
                          onChange={(event) => {
                            setClassroomId(event.target.value);
                            setAssignmentId('');
                          }}
                        >
                          {[...classrooms].map(([id, name]) => (
                            <MenuItem key={id} value={id}>
                              {name}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          select
                          label="รายวิชา"
                          value={assignmentId}
                          disabled={readOnly || !classroomId || save.isPending}
                          onChange={(event) => setAssignmentId(event.target.value)}
                        >
                          {subjects.map(({ id, subject, teacher: person }) => (
                            <MenuItem key={id} value={id}>
                              {[
                                subject?.code,
                                subject?.name,
                                [person?.first_name, person?.last_name].filter(Boolean).join(' '),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </MenuItem>
                          ))}
                        </TextField>
                      </>
                    )}
                  </Box>
                  <TextField
                    multiline
                    minRows={2}
                    label="หมายเหตุ"
                    value={note}
                    disabled={readOnly || save.isPending}
                    onChange={(event) => setNote(event.target.value)}
                    slotProps={{ htmlInput: { maxLength: 2000 } }}
                  />
                  {edited && !readOnly && (
                    <Stack spacing={1}>
                      <Typography variant="body2" color="text.secondary">
                        เอกสารมีข้อความที่แก้ไขเอง การใช้ข้อมูลจากฟอร์มจะแทนที่เนื้อหาใน editor
                      </Typography>
                      <Button
                        variant="outlined"
                        disabled={(!report && !manualMode) || save.isPending}
                        onClick={() => {
                          const { table } = readPp5Approval(parseFragment(bodyHtml));
                          setApprovalOverride(table ? serializeOuter(table) : '');
                          setActivityOverride(showActivity);
                          removedActivity.current = '';
                          setEdited(null);
                          setEditorVersion((version) => version + 1);
                        }}
                      >
                        ใช้ข้อมูลจากฟอร์ม
                      </Button>
                    </Stack>
                  )}
                  {report && (
                    <Typography color="text.secondary">
                      นักเรียน {report.students.length} คน
                    </Typography>
                  )}
                  {scores.isError && (
                    <Alert
                      severity="error"
                      action={<Button onClick={() => void scores.refetch()}>ลองใหม่</Button>}
                    >
                      {scores.error.message}
                    </Alert>
                  )}
                </>
              ) : (
                <>
                  <Typography component="h2" variant="h6">
                    ข้อมูลแบบฟอร์ม
                  </Typography>
                  <TextField
                    label="ชื่อเอกสาร"
                    value={formTitle}
                    disabled={readOnly || save.isPending}
                    onChange={(event) => setFormTitle(event.target.value)}
                    slotProps={{ htmlInput: { maxLength: 200 } }}
                  />
                  <Typography variant="body2" color="text.secondary">
                    {savedContent?.documentTypeName ?? INTERNAL_FORM_DOCUMENT_TYPE_NAME}
                  </Typography>
                </>
              )}
              {isPp5 && (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={showActivity}
                      disabled={
                        readOnly || save.isPending || saveLayout.isPending || layoutUnavailable
                      }
                      onChange={(_, checked) => changeActivityVisibility(checked)}
                    />
                  }
                  label="แสดงผลกิจกรรมพัฒนาผู้เรียน"
                />
              )}
              {layoutQuery.isError && (
                <Alert
                  severity="error"
                  action={<Button onClick={() => void layoutQuery.refetch()}>ลองใหม่</Button>}
                >
                  โหลดแม่แบบ ปพ.5 ไม่สำเร็จ
                </Alert>
              )}
              {save.isError && <Alert severity="error">{save.error.message}</Alert>}
            </Stack>
          </Card>
          <Card variant="outlined" sx={{ p: 3 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography component="h2" variant="h6">
                  การลงนาม
                </Typography>
                {isPp5 && !readOnly && (
                  <Button
                    size="small"
                    startIcon={<RiAddLine />}
                    disabled={
                      (!savedDocument && layoutUnavailable) ||
                      save.isPending ||
                      saveLayout.isPending
                    }
                    onClick={() => setApprovalDraft({ role: '', person: null })}
                  >
                    เพิ่ม
                  </Button>
                )}
              </Stack>
              {showApprovalCards ? (
                !savedDocument && layoutUnavailable ? null : approvalRoles.length ? (
                  <Stack component="ol" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {approvalRoles.map(({ role, person }, index) => {
                      const profile = person && people.find(({ id }) => id === person.id);
                      const details =
                        person &&
                        (person.position && person.position !== role
                          ? `${person.position} · ${role}`
                          : role);
                      const menuOpen = approvalMenu?.index === index;
                      return (
                        <Stack
                          component="li"
                          key={index}
                          direction="row"
                          spacing={1}
                          sx={{
                            minHeight: 58,
                            alignItems: 'center',
                            border: 1,
                            borderColor: 'divider',
                            borderRadius: 1,
                            px: 1,
                            py: 0.75,
                          }}
                        >
                          <Avatar
                            src={profile?.avatarUrl ?? undefined}
                            sx={{ width: 30, height: 30 }}
                          >
                            <RiUser3Line size={16} />
                          </Avatar>
                          <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                            <Typography variant="subtitle2">{person?.name ?? role}</Typography>
                            {details && (
                              <Typography variant="caption" color="text.secondary" component="div">
                                {details}
                              </Typography>
                            )}
                          </Box>
                          {!readOnly && (
                            <IconButton
                              size="small"
                              aria-label={`ตัวเลือกตำแหน่งลงนาม ${role}`}
                              aria-haspopup="menu"
                              aria-expanded={menuOpen ? true : undefined}
                              aria-controls={menuOpen ? 'pp5-approval-menu' : undefined}
                              disabled={saveLayout.isPending || save.isPending}
                              onClick={(event) =>
                                setApprovalMenu({ anchor: event.currentTarget, index })
                              }
                            >
                              <RiMore2Line size={18} />
                            </IconButton>
                          )}
                        </Stack>
                      );
                    })}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {templateMode ? 'ยังไม่มีตำแหน่งลงนามในแม่แบบ' : 'ยังไม่มีตำแหน่งลงนามในเอกสาร'}
                  </Typography>
                )
              ) : signingTasks.length > 0 ? (
                signingTasks.map((task) => (
                  <Stack
                    key={task.id}
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      <Typography variant="subtitle2">{task.assignee_name}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {task.role_name}
                      </Typography>
                    </Box>
                    <Chip
                      size="small"
                      label={
                        getDocumentWorkResultLabel(task) ??
                        (task.completed_at ? 'ดำเนินการแล้ว' : 'รอดำเนินการ')
                      }
                    />
                  </Stack>
                ))
              ) : configuredSigners.length > 0 ? (
                configuredSigners.map(({ name, position }, index) => (
                  <Box key={index}>
                    <Typography variant="subtitle2">{name}</Typography>
                    {position && (
                      <Typography variant="body2" color="text.secondary">
                        {position}
                      </Typography>
                    )}
                  </Box>
                ))
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary">
                    {templateMode ? 'เลือกผู้ลงนามเมื่อจัดทำเอกสาร' : 'ยังไม่ได้กำหนดผู้ลงนาม'}
                  </Typography>
                  {isPp5 && !readOnly && (
                    <Box component="ol" sx={{ m: 0, pl: 2.5, typography: 'body2' }}>
                      {PP5_APPROVAL_ROLES.map((role) => (
                        <li key={role}>{role}</li>
                      ))}
                    </Box>
                  )}
                </>
              )}
              {readOnly && savedDocument && (
                <Button
                  component={RouterLink}
                  href={`${documentsPath}/${encodeURIComponent(savedDocument.id)}?mode=signing`}
                  variant="outlined"
                >
                  ดูรายละเอียดการลงนาม
                </Button>
              )}
            </Stack>
          </Card>
        </Stack>
      </Box>

      <Menu
        open={Boolean(sectionMenu)}
        onClose={() => setSectionMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={sectionMenu ? { top: sectionMenu.top, left: sectionMenu.left } : undefined}
      >
        <MenuItem disabled>แนวกระดาษตั้งแต่หน้านี้</MenuItem>
        {(['portrait', 'landscape'] as const).map((orientation) => (
          <MenuItem
            key={orientation}
            disabled={sectionMenu?.pageStart === undefined}
            selected={Boolean(
              sectionMenu &&
              (sectionMenu.orientation ?? pageSettings.pageOrientation ?? 'portrait') ===
                orientation
            )}
            onClick={() => {
              setPageOrientation(orientation);
              setSectionMenu(null);
            }}
          >
            {orientation === 'portrait' ? 'แนวตั้ง' : 'แนวนอน'}
          </MenuItem>
        ))}
        {(['portrait', 'landscape'] as const).map((orientation) => (
          <MenuItem
            key={`break-${orientation}`}
            disabled={!sectionMenu?.splitAt}
            onClick={() => {
              if (sectionMenu?.splitAt)
                setSectionOrientation(sectionMenu.splitAt, orientation, true);
              setSectionMenu(null);
            }}
          >
            {orientation === 'portrait' ? 'ขึ้นส่วนใหม่แนวตั้ง' : 'ขึ้นส่วนใหม่แนวนอน'}
          </MenuItem>
        ))}
      </Menu>

      <Menu
        anchorEl={approvalMenu?.anchor}
        open={Boolean(approvalMenu && menuRole)}
        onClose={() => setApprovalMenu(null)}
        slotProps={{ list: { id: 'pp5-approval-menu', 'aria-label': 'ตัวเลือกตำแหน่งลงนาม' } }}
        sx={{ '& .MuiMenuItem-root': { gap: 1 } }}
      >
        <MenuItem
          onClick={() => {
            if (!approvalMenu || !menuRole) return;
            setApprovalDraft({
              index: approvalMenu.index,
              role: menuRole.role,
              person: menuRole.person,
            });
            setApprovalMenu(null);
          }}
        >
          <RiEditLine size={18} />
          แก้ไข
        </MenuItem>
        <MenuItem
          sx={{ color: 'error.main' }}
          onClick={() => {
            if (approvalMenu) updateApprovalRole(approvalMenu.index);
            setApprovalMenu(null);
          }}
        >
          <RiDeleteBinLine size={18} />
          ลบ
        </MenuItem>
      </Menu>

      {approvalDraft && (
        <Dialog
          open
          fullWidth
          maxWidth="xs"
          onClose={() => setApprovalDraft(null)}
          aria-labelledby="pp5-approval-role-title"
        >
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              const role = approvalDraft.role.trim();
              if (role) updateApprovalRole(approvalDraft.index, role, approvalDraft.person);
            }}
          >
            <DialogTitle id="pp5-approval-role-title">
              {approvalDraft.index === undefined ? 'เพิ่มตำแหน่งลงนาม' : 'แก้ไขตำแหน่งลงนาม'}
            </DialogTitle>
            <DialogContent>
              <TextField
                autoFocus
                required
                fullWidth
                margin="dense"
                label="ชื่อตำแหน่ง"
                value={approvalDraft.role}
                onChange={(event) =>
                  setApprovalDraft({ ...approvalDraft, role: event.target.value })
                }
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
              <Autocomplete
                fullWidth
                sx={{ mt: 2 }}
                options={peopleOptions}
                value={approvalDraft.person}
                getOptionKey={({ id }) => id}
                getOptionLabel={({ name }) => name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                getOptionDisabled={({ id }) =>
                  id !== approvalDraft.person?.id &&
                  !otherSignerIds.has(id) &&
                  otherSignerCount >= MAX_DOCUMENT_SIGNERS
                }
                loading={signingPeople.isFetching}
                loadingText="กำลังโหลดรายชื่อบุคลากร…"
                noOptionsText="ไม่พบรายชื่อบุคลากร"
                onChange={(_, person) => setApprovalDraft({ ...approvalDraft, person })}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="ชื่อผู้ลงนาม"
                    error={signingPeople.isError}
                    helperText={
                      signingPeople.isError
                        ? 'โหลดรายชื่อบุคลากรไม่สำเร็จ'
                        : approvalDraft.person?.position
                    }
                  />
                )}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setApprovalDraft(null)}>ยกเลิก</Button>
              <Button type="submit" variant="contained" disabled={!approvalDraft.role.trim()}>
                {templateMode ? 'ใช้กับแม่แบบ' : 'ใช้กับเอกสาร'}
              </Button>
            </DialogActions>
          </Box>
        </Dialog>
      )}

      {detailsDraft && (
        <Dialog
          open
          fullWidth
          maxWidth="sm"
          onClose={() => setDetailsDraft(null)}
          aria-labelledby="pp5-details-title"
        >
          <DialogTitle id="pp5-details-title">
            {templateMode ? 'รายละเอียดแม่แบบ' : 'รายละเอียดเอกสาร'}
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} pt={1}>
              <TextField
                autoFocus
                required
                label={templateMode ? 'ชื่อแม่แบบ' : 'ชื่อเอกสาร'}
                value={detailsDraft.title}
                onChange={(event) =>
                  setDetailsDraft({ ...detailsDraft, title: event.target.value })
                }
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
              <TextField
                multiline
                minRows={3}
                label={templateMode ? 'รายละเอียดแม่แบบ' : 'รายละเอียดเอกสาร'}
                value={detailsDraft.purpose}
                onChange={(event) =>
                  setDetailsDraft({ ...detailsDraft, purpose: event.target.value })
                }
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDetailsDraft(null)}>ยกเลิก</Button>
            <Button
              variant="contained"
              disabled={!detailsDraft.title.trim()}
              onClick={() => {
                const details = {
                  title: detailsDraft.title.trim(),
                  purpose: detailsDraft.purpose.trim(),
                };
                if (templateMode) {
                  setTemplateDetailsOverride(details);
                } else {
                  setFormTitle(details.title);
                  setFormPurpose(details.purpose);
                }
                setDetailsDraft(null);
              }}
            >
              ใช้รายละเอียด
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        fullWidth
        maxWidth="lg"
        aria-labelledby="internal-form-preview-title"
      >
        <DialogTitle id="internal-form-preview-title">พรีวิวเอกสาร</DialogTitle>
        <DialogContent dividers>
          {previewOpen && (savedDocument || !layoutUnavailable) && (
            <DocumentPreview
              title={templateMode ? templateDetails.title : title}
              content={
                templateMode
                  ? {
                      ...content,
                      bodyHtml: buildPp5Content(undefined, '', schoolName, logo.data, bodyHtml),
                    }
                  : content
              }
              template={template}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewOpen(false)}>ปิด</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
