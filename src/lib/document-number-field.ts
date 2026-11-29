import type { DefaultTreeAdapterTypes } from 'parse5';

import { serialize, parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { DOCUMENT_FIELD_KIND_ATTRIBUTE } from './document-fields';
import { toThaiDigits, toArabicDigits } from './document-numbering';

export function applyIssuedNumberToHtml(html: string, number: string) {
  if (!number) return html;

  const displayNumber = toThaiDigits(number);
  const root = parseFragment(html);
  let changed = false;
  function collectText(node: DefaultTreeAdapterTypes.ChildNode): DefaultTreeAdapterTypes.TextNode[] {
    if (tree.isTextNode(node)) return [node];
    return tree.isElementNode(node) ? node.childNodes.flatMap(collectText) : [];
  }
  function visit(node: DefaultTreeAdapterTypes.ChildNode) {
    if (!tree.isElementNode(node)) return;
    if (node.attrs.some(({ name, value }) => name === DOCUMENT_FIELD_KIND_ATTRIBUTE && value === 'number')) {
      const [first, ...rest] = collectText(node);
      if (first && [first, ...rest].map(({ value }) => value).join('') === displayNumber) return;
      changed = true;
      if (first) {
        first.value = displayNumber;
        for (const text of rest) tree.detachNode(text);
      } else {
        tree.insertText(node, displayNumber);
      }
      return;
    }
    if (node.tagName === 'p') {
      const textNodes = collectText(node);
      const text = textNodes.map(({ value }) => value).join('');
      const heading = /^\s*(?:เลขที่(?:หนังสือ|เอกสาร)?|ที่)\s*/u.exec(text);
      if (heading) {
        const from = heading[0].length;
        const tail = text.slice(from);
        const placeholder = '[เลขที่หนังสือ]';
        const existing = tail.slice(0, number.length);
        const matchesNumber =
          toArabicDigits(existing) === toArabicDigits(number) &&
          (!tail[number.length] || /\s/u.test(tail[number.length]));
        const to = from + (tail.startsWith(placeholder) ? placeholder.length : matchesNumber ? existing.length : 0);
        if (to === from || text.slice(from, to) === displayNumber) {
          node.childNodes.forEach(visit);
          return;
        }
        let offset = 0;
        for (const textNode of textNodes) {
          const end = offset + textNode.value.length;
          if (end > from && offset < to) {
            textNode.value =
              textNode.value.slice(0, Math.max(0, from - offset)) +
              (offset <= from ? displayNumber : '') +
              textNode.value.slice(Math.max(0, to - offset));
          }
          offset = end;
        }
        changed = true;
        return;
      }
    }
    node.childNodes.forEach(visit);
  }
  root.childNodes.forEach(visit);
  return changed ? serialize(root) : html;
}
