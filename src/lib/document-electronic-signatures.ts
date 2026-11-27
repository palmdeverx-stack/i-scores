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
  const blocks: { key: string; index: number; node: DefaultTreeAdapterTypes.Element }[] = [];
  function collect(nodes: DefaultTreeAdapterTypes.ChildNode[], rootIndex?: number) {
    nodes.forEach((node, index) => {
      if (!tree.isElementNode(node)) return;
      if (node.tagName !== 'p') {
        collect(node.childNodes, rootIndex ?? index);
        return;
      }
      const key = readDocumentSignatureSlot(
        tree.getAttrList(node).find(({ name }) => name === DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE)?.value
      );
      if (key) blocks.push({ key, index: rootIndex ?? index, node });
    });
  }
  collect(root.childNodes);
  return { root, blocks };
}

function isSignatureBreak(node: DefaultTreeAdapterTypes.ChildNode | undefined) {
  return node && tree.isElementNode(node) && node.tagName === 'br';
}

function signatureNodeText(node: DefaultTreeAdapterTypes.ChildNode): string {
  if (tree.isTextNode(node)) return node.value;
  return tree.isElementNode(node) ? node.childNodes.map(signatureNodeText).join('') : '';
}

export function splitDocumentSignatureLines(node: DefaultTreeAdapterTypes.Element) {
  let lineStart = 0;
  let lineText = '';
  let signatureStart = 0;
  let hasSignatureLine = false;

  for (const [index, child] of node.childNodes.entries()) {
    if (isSignatureBreak(child)) {
      lineStart = index + 1;
      lineText = '';
      continue;
    }
    lineText += signatureNodeText(child);
    if (lineText.trimStart().startsWith('ลงชื่อ')) {
      signatureStart = lineStart;
      hasSignatureLine = true;
      break;
    }
  }
  if (!hasSignatureLine) {
    while (signatureStart < 2 && isSignatureBreak(node.childNodes[signatureStart]))
      signatureStart += 1;
  }
  let prefixEnd = signatureStart;
  while (prefixEnd > 0 && isSignatureBreak(node.childNodes[prefixEnd - 1])) prefixEnd -= 1;
  return {
    prefix: node.childNodes.slice(0, prefixEnd),
    spacer: node.childNodes.slice(prefixEnd, signatureStart),
    signature: node.childNodes.slice(signatureStart),
  };
}

export function renderDocumentElectronicSignatures(
  html: string,
  signatures: DocumentElectronicSignatures
) {
  const { root, blocks } = documentSignatureBlocks(html);
  for (const { key, node } of blocks) {
    const signature = signatures[key];
    if (!signature) continue;
    const lines = splitDocumentSignatureLines(node);
    for (const spacer of lines.spacer) tree.detachNode(spacer);
    const image = parseFragment(
      '<span style="display:block;text-align:center"><img alt="ลายเซ็น" style="width:180px;max-width:100%;height:44px;object-fit:contain" src="' +
        signature.image +
        '"></span>'
    ).childNodes[0];
    const date = parseFragment(
      '<br>' + escapeHtml(formatElectronicSignatureDate(signature.signedAt))
    );
    if (lines.signature[0]) tree.insertBefore(node, image, lines.signature[0]);
    else tree.appendChild(node, image);
    for (const child of [...date.childNodes]) tree.appendChild(node, child);
  }
  return serialize(root);
}
