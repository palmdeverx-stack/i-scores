import type { DefaultTreeAdapterTypes } from 'parse5';

import { serialize, parseFragment, defaultTreeAdapter as tree } from 'parse5';

import { DOCUMENT_FIELD_KIND_ATTRIBUTE } from './document-fields';

export function applyIssuedNumberToHtml(html: string, number: string) {
  if (!number || !html.includes(DOCUMENT_FIELD_KIND_ATTRIBUTE)) return html;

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
      if (first && [first, ...rest].map(({ value }) => value).join('') === number) return;
      changed = true;
      if (first) {
        first.value = number;
        for (const text of rest) tree.detachNode(text);
      } else {
        tree.insertText(node, number);
      }
      return;
    }
    node.childNodes.forEach(visit);
  }
  root.childNodes.forEach(visit);
  return changed ? serialize(root) : html;
}
