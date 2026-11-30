import type { DocumentTemplate } from './document-template-schema';

import { DOCUMENT_TAB_ATTRIBUTE } from 'src/lib/document-text-format';
import { DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER } from 'src/lib/document-signature-slot';
import { readDocumentImageSource, DOCUMENT_GARUDA_IMAGE_ALT } from 'src/lib/document-image';

const tab = `<span ${DOCUMENT_TAB_ATTRIBUTE}="true"></span>`;

function line(text: string, { align = 'left', before = 0, indent = 0 } = {}) {
  return `<p style="text-align:${align};line-height:1.3;margin-top:${before}px;margin-bottom:0px">${tab.repeat(indent)}<span style="font-family:TH Sarabun New;font-size:16pt">${text}</span></p>`;
}

export async function loadCertificateContent(
  signal: AbortSignal
): Promise<DocumentTemplate['content']> {
  const response = await fetch('/assets/documents/garuda/official-alt.png', { signal });
  if (!response.ok) throw new Error('โหลดตราครุฑของแม่แบบหนังสือรับรองไม่สำเร็จ');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const garuda = readDocumentImageSource(
    `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`
  );
  if (!garuda) throw new Error('อ่านภาพตราครุฑของแม่แบบหนังสือรับรองไม่สำเร็จ');

  const centered = { align: 'center' };
  const dottedLine = line('.'.repeat(145));
  const borderless = 'data-cell-border-width="0"';
  const bottomAligned = `${borderless} data-cell-vertical-align="bottom"`;
  const bodyHtml = [
    '<table><tbody><tr>',
    `<td ${bottomAligned}>${line('เลขที่ ............................')}</td>`,
    `<td ${borderless}><img src="${garuda}" alt="${DOCUMENT_GARUDA_IMAGE_ALT}" width="102" height="113"></td>`,
    `<td ${bottomAligned}>${line('[ส่วนราชการเจ้าของหนังสือ]')}${line('[ที่ตั้ง] ..................................')}${line('.............................................')}</td>`,
    '</tr></tbody></table>',
    line('หนังสือฉบับนี้ให้ไว้เพื่อรับรองว่า [ชื่อบุคคล นิติบุคคล หรือหน่วยงาน]', {
      before: 8,
      indent: 2,
    }),
    line(
      '...................................................................... [ข้อความที่รับรอง] ................................................'
    ),
    dottedLine,
    dottedLine,
    dottedLine,
    dottedLine,
    dottedLine,
    line('ให้ไว้ ณ วันที่ ........ เดือน ......................... พ.ศ. ...............', {
      ...centered,
      before: 20,
    }),
    '<table><tbody>',
    `<tr><td ${borderless}><p></p></td><td ${borderless}>${[
      line(DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER, centered),
      line('([ชื่อ–นามสกุลผู้ลงนาม])', centered),
      line('[ตำแหน่ง]', centered),
    ].join('')}</td></tr>`,
    `<tr><td ${borderless}>${line('(ส่วนนี้ใช้สำหรับเรื่องสำคัญ)', { before: 12 })}</td><td ${borderless}><p></p></td></tr>`,
    '</tbody></table>',
    '<table><tbody><tr data-table-row-height="227"><td colwidth="151" data-cell-border-width="1">',
    line('รูปถ่าย', centered),
    line('ขนาด ๔ × ๖ ซม.', centered),
    line('(ถ้ามี)', centered),
    `</td><td ${bottomAligned}>${line('[ประทับตราส่วนราชการที่ออกหนังสือ]')}</td></tr></tbody></table>`,
    line('ลายมือชื่อผู้ได้รับการรับรอง'),
    line('([ชื่อ–นามสกุลผู้ได้รับการรับรอง])'),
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
