import type { DefaultTreeAdapterTypes } from 'parse5';

import { serialize, parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { escapeHtml } from './escape-html';
import {
  readDocumentSignatureSlot,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
} from './document-signature-slot';

export const DOCUMENT_SIGNATURE_MAX_DATA_LENGTH = 200_000;

export type DocumentElectronicSignatures = Record<string, { image: string; signedAt: string }>;

export function readElectronicSignatureImage(value: unknown): string | undefined {
  return typeof value === 'string' &&
    value.length <= DOCUMENT_SIGNATURE_MAX_DATA_LENGTH &&
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value
    : undefined;
}

export function formatElectronicSignatureDate(signedAt: string) {
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeZone: 'Asia/Bangkok',
  }).format(new Date(signedAt));
}

export function readDocumentElectronicSignatures(value: unknown): DocumentElectronicSignatures {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, record]) => {
      const image = readElectronicSignatureImage(record?.image);
      const signedAt = record?.signedAt;
      return readDocumentSignatureSlot(key) &&
        image &&
        typeof signedAt === 'string' &&
        Number.isFinite(Date.parse(signedAt))
        ? [[key, { image, signedAt }]]
        : [];
    })
  );
}

export function documentSignatureBlocks(html?: string) {
  const root = parseFragment(html ?? '');
  const blocks = root.childNodes.flatMap((node, index) => {
    if (!tree.isElementNode(node) || node.tagName !== 'p') return [];
    const key = readDocumentSignatureSlot(
      tree.getAttrList(node).find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)?.value
    );
    return key ? [{ key, index, node }] : [];
  });
  return { root, blocks };
}

export function removeSignatureSpacer(node: DefaultTreeAdapterTypes.Element) {
  for (let index = 0; index < 2; index += 1) {
    const child = node.childNodes[0];
    if (!child || !tree.isElementNode(child) || child.tagName !== 'br') break;
    tree.detachNode(child);
  }
}

export function renderDocumentElectronicSignatures(
  html: string,
  signatures: DocumentElectronicSignatures
) {
  const { root, blocks } = documentSignatureBlocks(html);
  for (const { key, node } of blocks) {
    const signature = signatures[key];
    if (!signature) continue;
    removeSignatureSpacer(node);
    const image = parseFragment(
      '<span style="display:block;text-align:center"><img alt="ลายเซ็น" style="width:180px;max-width:100%;height:44px;object-fit:contain" src="' +
        signature.image +
        '"></span>'
    ).childNodes[0];
    const date = parseFragment(
      '<br>' + escapeHtml(formatElectronicSignatureDate(signature.signedAt))
    );
    if (node.childNodes[0]) tree.insertBefore(node, image, node.childNodes[0]);
    else tree.appendChild(node, image);
    for (const child of [...date.childNodes]) tree.appendChild(node, child);
  }
  return serialize(root);
}
