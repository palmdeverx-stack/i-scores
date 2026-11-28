import 'server-only';

import type { IncomingRegistration } from 'src/sections/documents/incoming-registration-schema';

import path from 'node:path';
import { degrees, PDFDocument } from 'pdf-lib';
import { Font, Page, Text, View, Document, renderToBuffer } from '@react-pdf/renderer';

import {
  RECEIPT_STAMP_COLOR,
  RECEIPT_STAMP_WIDTH,
  RECEIPT_STAMP_HEIGHT,
  formatIncomingReceiptDate,
  RECEIPT_STAMP_WIDTH_FRACTION,
  RECEIPT_STAMP_HEIGHT_FRACTION,
  DEFAULT_RECEIPT_STAMP_POSITION,
} from 'src/sections/documents/incoming-registration-schema';

const family = 'Incoming Receipt LINE Seed';
Font.register({
  family,
  fonts: [
    { src: path.join(process.cwd(), 'public/fonts/LINESeedSansTH-Regular.ttf'), fontWeight: 400 },
    { src: path.join(process.cwd(), 'public/fonts/LINESeedSansTH-Bold.ttf'), fontWeight: 700 },
  ],
});

export async function loadIncomingReceiptSource(bytes: Uint8Array, type: string) {
  if (type === 'application/pdf') {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    if (!pdf.getPageCount()) throw new Error('Empty PDF');
    return pdf;
  }
  const pdf = await PDFDocument.create();
  const image = type === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  const scale = Math.min(595 / image.width, 842 / image.height);
  const { width, height } = image.scale(scale);
  const page = pdf.addPage([width, height]);
  page.drawImage(image, { x: 0, y: 0, width, height });
  return pdf;
}

export async function stampedIncomingReceipt(file: Blob, registration: IncomingRegistration) {
  const pdf = await loadIncomingReceiptSource(new Uint8Array(await file.arrayBuffer()), file.type);
  const page = pdf.getPage(0);
  const crop = page.getCropBox();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = rotation === 90 || rotation === 270;
  const pageWidth = sideways ? crop.height : crop.width;
  const pageHeight = sideways ? crop.width : crop.height;
  const width = RECEIPT_STAMP_WIDTH;
  const height = RECEIPT_STAMP_HEIGHT;
  const scale = Math.min(
    pageWidth * RECEIPT_STAMP_WIDTH_FRACTION / width,
    pageHeight * RECEIPT_STAMP_HEIGHT_FRACTION / height
  );
  const position = registration.receiptStampPosition ?? DEFAULT_RECEIPT_STAMP_POSITION;
  const color = registration.receiptStampColor ?? RECEIPT_STAMP_COLOR;
  const stamp = await renderToBuffer(
    <Document language="th">
      <Page
        size={[width, height]}
        wrap={false}
        style={{
          fontFamily: family,
          fontSize: 8.4,
          color,
          border: `1.15pt solid ${color}`,
          padding: 7,
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ textAlign: 'center', fontSize: 9.3, fontWeight: 700, maxLines: 2, textOverflow: 'ellipsis' }}>
          {registration.receiptStampSchoolName}
        </Text>
        {[
          ['รับเลขที่', registration.registrationNumber],
          ['วันที่', formatIncomingReceiptDate(registration.receivedDate)],
          ['เวลา', registration.receivedTime],
        ].map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4.5 }}>
            <Text>{label}</Text>
            <Text style={{ flexGrow: 1, paddingBottom: 1.8, borderBottom: `0.5pt dotted ${color}` }}>
              {value}
            </Text>
          </View>
        ))}
      </Page>
    </Document>
  );
  const overlay = await pdf.embedPdf(stamp, [0]);
  const left = (pageWidth - width * scale) * position.x;
  const bottom = (pageHeight - height * scale) * (1 - position.y);
  const radians = (rotation * Math.PI) / 180;
  const originX = crop.x + (rotation === 90 || rotation === 180 ? crop.width : 0);
  const originY = crop.y + (rotation === 180 || rotation === 270 ? crop.height : 0);
  page.drawPage(overlay[0], {
    x: originX + Math.cos(radians) * left - Math.sin(radians) * bottom,
    y: originY + Math.sin(radians) * left + Math.cos(radians) * bottom,
    width: width * scale,
    height: height * scale,
    rotate: degrees(rotation),
  });
  return new Uint8Array(await pdf.save());
}

