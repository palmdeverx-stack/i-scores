import type { DocumentContent } from 'src/sections/documents/document-content';

import {
  documentSignatureBlocks,
  readDocumentElectronicSignatures,
} from 'src/lib/document-electronic-signatures';

import { readDrawnDocumentSignature } from './read-drawn-document-signature';

export function saveDraftDocumentSignature(
  content: DocumentContent,
  creatorId: string,
  signature: unknown,
  previous?: DocumentContent | null
) {
  if (signature === null) return null;
  const signers = (content.signers ?? []).filter(({ name }) => name.trim());
  const isCreatorSigner = signers.length === 1 && signers[0].personId === creatorId;
  if (!isCreatorSigner) {
    return signature === undefined ? null : 'กรุณาระบุตัวเองเป็นผู้ลงนามเพียงคนเดียว';
  }

  const slots = documentSignatureBlocks(content.bodyHtml).blocks.filter(
    ({ key }) => key.split(':')[1] === creatorId
  );
  if (slots.length !== 1) {
    return signature === undefined ? null : 'กรุณาตรวจว่ามีช่องลงนามของคุณเพียงช่องเดียว';
  }

  const { key } = slots[0];
  const prior = readDocumentElectronicSignatures(previous?.electronicSignatures)[key];
  if (signature === undefined) {
    if (content.selfSignBeforeSubmit && prior) content.electronicSignatures = { [key]: prior };
    return null;
  }

  let imageInput: unknown = signature;
  if (typeof signature === 'object') {
    if (!('slot' in signature) || signature.slot !== key || !('image' in signature)) {
      return 'ช่องลงนามเปลี่ยนแล้ว กรุณาลงลายเซ็นในช่องปัจจุบัน';
    }
    imageInput = signature.image;
  }
  const image = readDrawnDocumentSignature(imageInput);
  if (!image) return 'รูปแบบลายเซ็นไม่ถูกต้อง กรุณาลงลายเซ็นใหม่';

  content.selfSignBeforeSubmit = true;
  content.electronicSignatures = {
    [key]: prior?.image === image ? prior : { image, signedAt: new Date().toISOString() },
  };
  return null;
}
