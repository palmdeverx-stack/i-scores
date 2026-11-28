import { Node } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

import { escapeHtml } from 'src/lib/escape-html';
import { cleanDirectiveBlockText } from 'src/lib/document-directive-block';

export const signatureBoundaryAttribute = 'data-directive-signature-boundary';

export const SignatureBoundary = Node.create<{ image?: string }>({
  name: 'incomingDirectiveSignatureBoundary',
  group: 'block',
  atom: true,
  selectable: false,
  parseHTML: () => [{ tag: `div[${signatureBoundaryAttribute}]` }],
  renderHTML() {
    const attrs = { [signatureBoundaryAttribute]: '', contenteditable: 'false' };
    const image = this.options.image;
    return image
      ? [
          'div',
          attrs,
          ['img', { src: image, alt: 'ลายเซ็นกำกับการเกษียน', width: 150, height: 39 }],
        ]
      : ['div', attrs];
  },
  addProseMirrorPlugins() {
    const type = this.type;
    return [
      new Plugin({
        filterTransaction(transaction, state) {
          if (!transaction.docChanged) return true;
          const boundaries = (doc: typeof state.doc) =>
            doc.content.content.filter((node) => node.type === type).length;
          return boundaries(transaction.doc) === boundaries(state.doc);
        },
      }),
    ];
  },
});

export function splitDirectiveEditorHtml(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  let body = '';
  let caption = '';
  let afterSignature = false;
  for (const node of template.content.childNodes) {
    if (node instanceof HTMLElement && node.hasAttribute(signatureBoundaryAttribute)) {
      afterSignature = true;
      continue;
    }
    const markup =
      node instanceof HTMLElement ? node.outerHTML : escapeHtml(node.textContent ?? '');
    if (afterSignature) caption += markup;
    else body += markup;
  }
  template.innerHTML = cleanDirectiveBlockText(caption);
  while (
    template.content.lastElementChild &&
    !template.content.lastElementChild.textContent?.trim()
  ) {
    template.content.lastElementChild.remove();
  }
  const lastParagraph = template.content.lastElementChild;
  while (
    lastParagraph?.lastElementChild?.tagName === 'BR' &&
    lastParagraph.lastElementChild === lastParagraph.lastChild
  ) {
    lastParagraph.lastElementChild.remove();
  }
  return { body: cleanDirectiveBlockText(body), caption: template.innerHTML.trim() };
}
