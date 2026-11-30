import type { DocumentTemplate } from './document-template-schema';

import { DOCUMENT_TAB_ATTRIBUTE } from 'src/lib/document-text-format';
import { DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER } from 'src/lib/document-signature-slot';

const tab = `<span ${DOCUMENT_TAB_ATTRIBUTE}="true"></span>`;
const font = 'font-family:TH Sarabun New;font-size:16pt';

function line(text: string, { align = 'left', indent = 0, before = 0, underline = false } = {}) {
  const contents = underline ? `<u>${text}</u>` : text;
  return `<p style="text-align:${align};line-height:1.3;margin-top:${before}px;margin-bottom:0px">${tab.repeat(indent)}<span style="${font}">${contents}</span></p>`;
}

function signatureLines(align: 'left' | 'center') {
  return [
    line(DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER, { align }),
    line('([ชื่อ–นามสกุลผู้ลงนาม])', { align }),
    line('[ตำแหน่ง]', { align }),
  ].join('');
}

const centered = { align: 'center' };
const blankLine = '.'.repeat(150);

export const MEETING_MINUTES_TEMPLATE_CONTENT: DocumentTemplate['content'] = {
  pageSize: 'A4',
  pageOrientation: 'portrait',
  pageMargin: 'normal',
  pageHorizontalMargins: { left: 3, right: 2 },
  pageVerticalMargins: { top: 4.5, bottom: 2 },
  bodyHtml: [
    line('รายงานการประชุม ................................................', centered),
    line('ครั้งที่ ................................', centered),
    line('เมื่อ ................................................', centered),
    line('ณ .........................................................', centered),
    line('________________________', { ...centered, before: 8 }),
    line('ผู้มาประชุม', { before: 8, underline: true }),
    line('๑. ...........................................................................', {
      indent: 2,
    }),
    line('๒. ...........................................................................', {
      indent: 2,
    }),
    line(
      'ผู้ไม่มาประชุม (ถ้ามี) ..............................................................................................'
    ),
    line(
      'ผู้เข้าร่วมประชุม (ถ้ามี) ...........................................................................................'
    ),
    line(
      'เริ่มประชุมเวลา .......................................................................................................'
    ),
    line(
      '[ข้อความรายงานการประชุม] ..................................................................................',
      { indent: 2 }
    ),
    line(blankLine),
    line(blankLine),
    line(
      'เลิกประชุมเวลา .......................................................................................................'
    ),
    line('', { before: 8 }),
    '<table><tbody><tr><td data-cell-border-width="0"><p></p></td>',
    `<td data-cell-border-width="0">${signatureLines('center')}${line('ผู้จดรายงานการประชุม', centered)}</td></tr></tbody></table>`,
    line('ตรวจแล้วแจกจ่ายได้'),
    line('ลงลายมือชื่อประธานการประชุม', { before: 8 }),
    signatureLines('left'),
    line('วันที่ ........ เดือน ........................ พ.ศ. ...............'),
  ].join(''),
};
