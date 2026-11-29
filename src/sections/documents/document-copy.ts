import type { DefaultTreeAdapterTypes } from 'parse5';
import type { UserDocument } from './document-actions';
import type { DocumentContent } from './document-content';

import { serialize, parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { toThaiDigits } from 'src/lib/document-numbering';
import {
  DOCUMENT_SIGNATURE_DATE_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
} from 'src/lib/document-signature-slot';

export function documentCopyTitle(title: string) {
  const suffix = ' (สำเนา)';
  return title ? title.slice(0, 200 - suffix.length) + suffix : title;
}

const numberPlaceholder = '[เลขที่หนังสือ]';

function documentNumberRange(line: string, numbers: readonly string[]) {
  const label = /^\s*ที่\s+/.exec(line);
  if (!label) return undefined;
  const from = label[0].length;
  const number = numbers.find((value) => {
    const tail = line.slice(from);
    return tail.startsWith(value) && (!tail[value.length] || /\s/.test(tail[value.length]));
  });
  return number ? { from, to: from + number.length } : undefined;
}

export function copyDocumentContent(source: UserDocument): DocumentContent | undefined {
  if (!source.content) return undefined;
  const { content } = source;
  const issued = [source.document_number, content.documentNumber].flatMap((number) =>
    number?.trim() ? [number.trim(), toThaiDigits(number.trim())] : []
  );

  function copyHtml(html: string) {
    const root = parseFragment(html);
    function visit(node: DefaultTreeAdapterTypes.ChildNode) {
      if (!tree.isElementNode(node)) return;
      if (node.attrs.some(({ name }) => name === DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE)) {
        tree.detachNode(node);
        return;
      }
      node.attrs = node.attrs.filter(({ name }) => name !== DOCUMENT_SIGNATURE_DATE_ATTRIBUTE);
      if (node.tagName === 'p') {
        const textNodes: DefaultTreeAdapterTypes.TextNode[] = [];
        function readText(child: DefaultTreeAdapterTypes.ChildNode) {
          if (tree.isTextNode(child)) textNodes.push(child);
          if (tree.isElementNode(child)) child.childNodes.forEach(readText);
        }
        node.childNodes.forEach(readText);
        const range = documentNumberRange(textNodes.map(({ value }) => value).join(''), issued);
        if (range) {
          let offset = 0;
          for (const textNode of textNodes) {
            const end = offset + textNode.value.length;
            if (end > range.from && offset < range.to) {
              const before = textNode.value.slice(0, Math.max(0, range.from - offset));
              const after = textNode.value.slice(Math.max(0, range.to - offset));
              const replacement = offset <= range.from ? numberPlaceholder : '';
              textNode.value = before + replacement + after;
            }
            offset = end;
          }
        }
      }
      [...node.childNodes].forEach(visit);
    }
    [...root.childNodes].forEach(visit);
    return serialize(root);
  }

  return {
    ...content,
    documentNumber: '',
    attachmentFiles: undefined,
    directivePlan: undefined,
    electronicSignatures: undefined,
    selfSignBeforeSubmit: undefined,
    body: content.body
      .split('\n')
      .map((line) => {
        const range = documentNumberRange(line, issued);
        return range ? line.slice(0, range.from) + numberPlaceholder + line.slice(range.to) : line;
      })
      .join('\n'),
    bodyHtml: content.bodyHtml === undefined ? undefined : copyHtml(content.bodyHtml),
  };
}
