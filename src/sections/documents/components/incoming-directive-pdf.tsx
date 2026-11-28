import { rgb, degrees, PDFDocument } from 'pdf-lib';
import { pdf, Page, View, Document, StyleSheet } from '@react-pdf/renderer';

import { CSS_PX_TO_POINTS } from 'src/lib/document-text-format';
import {
  incomingDirectiveBlockHtml,
  INCOMING_DIRECTIVE_FONT_SIZE,
  INCOMING_DIRECTIVE_FONT_FAMILY,
  INCOMING_DIRECTIVE_BLOCK_TOP_PT,
  INCOMING_DIRECTIVE_BLOCK_WIDTH_PT,
  INCOMING_DIRECTIVE_BLOCK_BOTTOM_PT,
  INCOMING_DIRECTIVE_BLOCK_PADDING_PT,
} from 'src/lib/document-directive-block';

import { DocumentDirectivePdfBlock } from './editable-document-pdf';

const styles = StyleSheet.create({
  page: {
    fontFamily: INCOMING_DIRECTIVE_FONT_FAMILY,
    fontSize: INCOMING_DIRECTIVE_FONT_SIZE * CSS_PX_TO_POINTS,
    color: '#18232d',
    lineHeight: 1.45,
    paddingTop: 470,
    paddingHorizontal: 49,
    paddingBottom: 52,
  },
  entry: {
    width: INCOMING_DIRECTIVE_BLOCK_WIDTH_PT,
    alignSelf: 'center',
    padding: INCOMING_DIRECTIVE_BLOCK_PADDING_PT,
    paddingTop: INCOMING_DIRECTIVE_BLOCK_TOP_PT,
    paddingBottom: INCOMING_DIRECTIVE_BLOCK_BOTTOM_PT,
    marginBottom: 16,
  },
});

type DirectiveEntry = {
  id: string;
  label: string;
  assignees: string[];
  addressee?: string;
  details?: string;
  signedByName?: string;
  signatureDate?: string;
  blockDate?: string;
  blockTextHtml?: string;
  blockTextIncludesAssignee?: boolean;
  signatureImage?: string;
  signatureCaptionHtml?: string;
};

export type DirectivePosition = { id: string; x: number; y: number; page?: number };
export type DirectiveBounds = DirectivePosition & { page: number; width: number; height: number };

type OverlayLayout = {
  children: {
    box: { width: number; height: number };
    children: {
      props: { id?: string };
      box: { left: number; top: number; width: number; height: number };
    }[];
  }[];
};

export async function insertIncomingDirectives(
  original: File,
  entries: (DirectiveEntry | { id: string; html: string })[],
  positions: DirectivePosition[],
  { showBorder = true }: { showBorder?: boolean } = {}
) {
  let layout: OverlayLayout | undefined;
  const fileName = `${original.name.replace(/\.pdf$/i, '')} - การเกษียนหนังสือ.pdf`;
  const [source, overlayDocument] = await Promise.all([
    original.arrayBuffer().then((bytes) => PDFDocument.load(bytes, { updateMetadata: false })),
    pdf(
      <Document
        title="การเกษียนหนังสือ"
        language="th"
        onRender={(event) => {
          // Use the measured PDF boxes so preview controls and exported placement line up.
          layout = (event as { _INTERNAL__LAYOUT__DATA_?: OverlayLayout })._INTERNAL__LAYOUT__DATA_;
        }}
      >
        <Page size="A4" style={styles.page}>
          {entries.map((entry) => (
            <View key={entry.id} id={entry.id} style={styles.entry} wrap={false}>
              <DocumentDirectivePdfBlock
                width={INCOMING_DIRECTIVE_BLOCK_WIDTH_PT - INCOMING_DIRECTIVE_BLOCK_PADDING_PT * 2}
                html={'html' in entry ? entry.html : incomingDirectiveBlockHtml(entry)}
              />
            </View>
          ))}
        </Page>
      </Document>
    )
      .toBlob()
      .then((blob) => blob.arrayBuffer())
      .then((bytes) => PDFDocument.load(bytes)),
  ]);
  const pages = source.getPages();
  const overlays = overlayDocument.getPages();
  if (!layout || overlays.length > pages.length) {
    throw new Error('พื้นที่บนหน้า PDF ไม่พอสำหรับการเกษียนทั้งหมด กรุณาลดความยาวข้อความ');
  }

  const bounds: DirectiveBounds[] = [];
  const positionsById = new Map(positions.map((position) => [position.id, position]));
  for (const [index, rendered] of layout.children.entries()) {
    for (const { box, props } of rendered.children) {
      if (!props.id) continue;
      if (box.top + box.height > rendered.box.height) {
        throw new Error('พื้นที่บนหน้า PDF ไม่พอสำหรับการเกษียนทั้งหมด กรุณาลดความยาวข้อความ');
      }
      const width = box.width / rendered.box.width;
      const height = box.height / rendered.box.height;
      const position = positionsById.get(props.id);
      const pageIndex =
        position?.page && pages[position.page - 1]
          ? position.page - 1
          : pages.length - overlays.length + index;
      const page = pages[pageIndex];
      const crop = page.getCropBox();
      const rotation = ((page.getRotation().angle % 360) + 360) % 360;
      const sideways = rotation === 90 || rotation === 270;
      const pageWidth = sideways ? crop.height : crop.width;
      const pageHeight = sideways ? crop.width : crop.height;
      const radians = (rotation * Math.PI) / 180;
      const originX = crop.x + (rotation === 90 || rotation === 180 ? crop.width : 0);
      const originY = crop.y + (rotation === 180 || rotation === 270 ? crop.height : 0);

      const x = Math.min(1 - width, position?.x ?? box.left / rendered.box.width);
      const y = Math.min(1 - height, position?.y ?? box.top / rendered.box.height);
      const left = x * pageWidth;
      const bottom = (1 - y - height) * pageHeight;
      const overlay = await source.embedPage(overlays[index], {
        left: box.left,
        right: box.left + box.width,
        bottom: rendered.box.height - box.top - box.height,
        top: rendered.box.height - box.top,
      });
      page.drawPage(overlay, {
        x: originX + Math.cos(radians) * left - Math.sin(radians) * bottom,
        y: originY + Math.sin(radians) * left + Math.cos(radians) * bottom,
        width: width * pageWidth,
        height: height * pageHeight,
        rotate: degrees(rotation),
      });
      if (showBorder) {
        const borderWidth = 1;
        const inset = borderWidth / 2;
        const borderLeft = left + inset;
        const borderTop = (1 - y) * pageHeight - inset;
        const w = width * pageWidth - borderWidth;
        const h = height * pageHeight - borderWidth;
        const corner = Math.min(8, w / 2, h / 2);
        const borderPath = `M ${corner} 0 H ${w - corner} Q ${w} 0 ${w} ${corner} V ${h - corner} Q ${w} ${h} ${w - corner} ${h} H ${corner} Q 0 ${h} 0 ${h - corner} V ${corner} Q 0 0 ${corner} 0 Z`;
        page.drawSvgPath(borderPath, {
          x: originX + Math.cos(radians) * borderLeft - Math.sin(radians) * borderTop,
          y: originY + Math.sin(radians) * borderLeft + Math.cos(radians) * borderTop,
          rotate: degrees(rotation),
          borderColor: rgb(220 / 255, 227 / 255, 233 / 255),
          borderWidth,
          borderDashArray: [3, 2],
        });
      }
      bounds.push({ id: props.id, page: pageIndex + 1, x, y, width, height });
    }
  }

  if (bounds.length !== entries.length) {
    throw new Error('จัดวางบล็อกเกษียนใน PDF ไม่ครบ');
  }

  source.setTitle(fileName.replace(/\.pdf$/i, ''));
  const bytes = await source.save();

  return {
    file: new File([new Uint8Array(bytes)], fileName, { type: 'application/pdf' }),
    bounds,
  };
}
