import { decodeSignatureDataUrl } from 'src/lib/signature-image';
import { readElectronicSignatureImage } from 'src/lib/document-electronic-signatures';

export function readDrawnDocumentSignature(value: unknown) {
  const image = readElectronicSignatureImage(value);
  const bytes = image ? decodeSignatureDataUrl(image) : null;
  if (
    !image ||
    !bytes ||
    bytes.length < 24 ||
    bytes.toString('ascii', 12, 16) !== 'IHDR' ||
    ![
      [750, 195],
      [1000, 260],
      [1500, 390],
      [2000, 520],
    ].some(
      ([width, height]) => bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height
    )
  ) {
    return undefined;
  }

  return image;
}
