import type { DefaultTreeAdapterTypes } from 'parse5';
import type { DocumentTemplate } from './document-template-schema';

import { serialize, parseFragment, serializeOuter, defaultTreeAdapter as tree } from 'parse5';

import { DOCUMENT_TAB_ATTRIBUTE } from 'src/lib/document-text-format';
import { DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER } from 'src/lib/document-signature-slot';
import { readDocumentImageSource, DOCUMENT_GARUDA_IMAGE_ALT } from 'src/lib/document-image';

import { getSavedDocumentTemplate } from './document-template-actions';

type MemoNode = DefaultTreeAdapterTypes.ChildNode;

function memoText(node: MemoNode): string {
  if (tree.isTextNode(node)) return node.value;
  return tree.isElementNode(node) ? node.childNodes.map(memoText).join('') : '';
}

function findMemoSignatureBlock(
  nodes: MemoNode[],
  table?: DefaultTreeAdapterTypes.Element
):
  | { lines: DefaultTreeAdapterTypes.Element[]; table?: DefaultTreeAdapterTypes.Element }
  | undefined {
  const siblings = nodes.filter((node) => !tree.isTextNode(node) || node.value.trim());
  const start = siblings.findIndex((node, index) => {
    const name = siblings[index + 1];
    const position = siblings[index + 2];
    return (
      [node, name, position].every(
        (line) => line && tree.isElementNode(line) && line.tagName === 'p'
      ) &&
      memoText(node).trim() === DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER &&
      /^\(?\[ชื่อ[–-]นามสกุลผู้ลงนาม\]\)?$/.test(memoText(name).trim()) &&
      memoText(position).trim() === '[ตำแหน่ง]'
    );
  });
  if (start >= 0) {
    const lines = siblings.slice(start, start + 3).filter(tree.isElementNode);
    const compact = (value: string) => value.replace(/\s+/g, '');
    if (table && compact(memoText(table)) === compact(lines.map(memoText).join(''))) {
      return { lines, table };
    }
    return { lines };
  }
  for (const node of nodes) {
    if (!tree.isElementNode(node)) continue;
    const found = findMemoSignatureBlock(node.childNodes, node.tagName === 'table' ? node : table);
    if (found) return found;
  }
  return undefined;
}

function alignSignatureLines(lines: DefaultTreeAdapterTypes.Element[]) {
  for (const line of lines) {
    const style = line.attrs.find(({ name }) => name === 'style');
    if (style) {
      const declarations = style.value
        .split(';')
        .filter((declaration) => declaration.trim() && !/^\s*text-align\s*:/i.test(declaration));
      style.value = ['text-align:center', ...declarations].join(';');
    } else {
      line.attrs.push({ name: 'style', value: 'text-align:center' });
    }

    for (const child of [...line.childNodes]) {
      if (
        !tree.isElementNode(child) ||
        !child.attrs.some(({ name, value }) => name === DOCUMENT_TAB_ATTRIBUTE && value === 'true')
      )
        break;
      tree.detachNode(child);
    }
  }
}

function readMemoSignatureBlock(html: string) {
  const block = findMemoSignatureBlock(parseFragment(html).childNodes);
  if (!block) return undefined;
  alignSignatureLines(block.lines);
  return block.table
    ? serializeOuter(block.table)
    : block.lines.map((line) => serializeOuter(line)).join('');
}

export function alignDirectiveRegulationSignature(html: string) {
  const document = parseFragment(html);
  const block = findMemoSignatureBlock(document.childNodes);
  if (!block) return html;
  alignSignatureLines(block.lines);
  return serialize(document);
}

const tab = `<span ${DOCUMENT_TAB_ATTRIBUTE}="true"></span>`;
const font = 'font-family:TH Sarabun New;font-size:21.333px';

function paragraph(
  text: string,
  { align = 'left', indent = 0, spaceBefore = 0, spaceAfter = 0 } = {}
) {
  return `<p style="text-align:${align};line-height:1.3;margin-top:${spaceBefore}px;margin-bottom:${spaceAfter}px">${tab.repeat(indent)}<span style="${font}">${text}</span></p>`;
}

export async function loadDirectiveRegulationContent(
  signal: AbortSignal
): Promise<DocumentTemplate['content']> {
  const [response, memo] = await Promise.all([
    fetch('/assets/documents/garuda/official-alt.png', { signal }),
    getSavedDocumentTemplate('internal-memo', signal, true),
  ]);
  if (!response.ok) throw new Error('โหลดตราครุฑของแม่แบบระเบียบไม่สำเร็จ');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const source = readDocumentImageSource(
    `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`
  );
  if (!source) throw new Error('อ่านภาพตราครุฑของแม่แบบระเบียบไม่สำเร็จ');

  const centered = { align: 'center' };
  const signatureLines = [
    DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER,
    '([ชื่อ–นามสกุลผู้ลงนาม])',
    '[ตำแหน่ง]',
  ]
    .map((text) => paragraph(text, centered))
    .join('');
  const signatureBlock =
    `<table><tbody><tr><td data-cell-border-width="0"><p></p></td>` +
    `<td data-cell-border-width="0">${signatureLines}</td></tr></tbody></table>`;
  const bodyHtml = [
    `<img src="${source}" alt="${DOCUMENT_GARUDA_IMAGE_ALT}" width="102" height="113">`,
    paragraph('ระเบียบ [ชื่อส่วนราชการที่ออกระเบียบ]', centered),
    paragraph(
      'ว่าด้วย ...........................................................................',
      centered
    ),
    paragraph('(ฉบับที่ ............... ถ้ามีเรื่องเดียวกันเกินกว่า ๑ ฉบับ)', centered),
    paragraph('พ.ศ. ....................', centered),
    paragraph('____________________', { ...centered, spaceAfter: 8 }),
    paragraph(
      'โดยที่ .............................................................................................................................',
      { indent: 2 }
    ),
    paragraph(
      'อาศัยอำนาจตามกฎหมายที่ให้อำนาจออกระเบียบ (ถ้ามี) ...............................................................'
    ),
    paragraph(
      '....................................................................................................................................................'
    ),
    paragraph(
      'ข้อ ๑ ระเบียบนี้เรียกว่า “ระเบียบ ................................................... พ.ศ. ....................”',
      { indent: 2 }
    ),
    paragraph(
      'ข้อ ๒ ระเบียบนี้ให้ใช้บังคับตั้งแต่ ................................................................................',
      { indent: 2 }
    ),
    paragraph(
      '....................................................................................................................................................'
    ),
    paragraph(
      '....................................................................................................................................................'
    ),
    paragraph(
      'ข้อ ........ ให้ ................................................................... รักษาการตามระเบียบนี้',
      { indent: 2 }
    ),
    paragraph(
      '....................................................................................................................................................'
    ),
    paragraph('ประกาศ ณ วันที่ ........ เดือน ....................... พ.ศ. ................', {
      indent: 5,
      spaceBefore: 24,
      spaceAfter: 24,
    }),
    readMemoSignatureBlock(memo.draft?.content.bodyHtml ?? '') ??
      readMemoSignatureBlock(memo.published?.content.bodyHtml ?? '') ??
      signatureBlock,
    paragraph('ส่วนราชการเจ้าของเรื่อง'),
  ].join('');

  return {
    bodyHtml,
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargin: 'normal',
    pageHorizontalMargins: { left: 3, right: 2 },
    pageVerticalMargins: { top: 1.5, bottom: 2 },
  };
}
