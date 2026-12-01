import type { DefaultTreeAdapterTypes } from 'parse5';
import type { DocumentPaperOrientation } from './document-paper';

import { defaultTreeAdapter as tree } from 'parse5';

export const DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE = 'data-document-section-orientation';

export function readDocumentSectionOrientation(
  value?: string | null
): DocumentPaperOrientation | undefined {
  return value === 'portrait' || value === 'landscape' ? value : undefined;
}

type SectionNodes = {
  orientation?: DocumentPaperOrientation;
  nodes: DefaultTreeAdapterTypes.ChildNode[];
};

export function splitDocumentPageNodes(nodes: DefaultTreeAdapterTypes.ChildNode[]) {
  const sections: SectionNodes[] = [{ nodes: [] }];
  for (const node of nodes) {
    const current = sections[sections.length - 1];
    if (tree.isTextNode(node) && !node.value.trim() && !current.nodes.length) continue;

    const orientation = tree.isElementNode(node)
      ? readDocumentSectionOrientation(
          node.attrs.find(({ name }) => name === DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE)?.value
        )
      : undefined;
    if (!orientation || !tree.isElementNode(node)) {
      current.nodes.push(node);
      continue;
    }

    const section: SectionNodes = current.nodes.length ? { orientation, nodes: [] } : current;
    if (section !== current) sections.push(section);
    section.orientation = orientation;
    if (
      node.tagName === 'p' &&
      node.childNodes.every(
        (child) =>
          (tree.isElementNode(child) && child.tagName === 'br') ||
          (tree.isTextNode(child) && !child.value.trim())
      )
    )
      continue;

    section.nodes.push({
      ...node,
      attrs: node.attrs.filter(
        ({ name }) =>
          name !== DOCUMENT_SECTION_ORIENTATION_ATTRIBUTE && name !== 'data-page-break-before'
      ),
    });
  }
  return sections;
}
