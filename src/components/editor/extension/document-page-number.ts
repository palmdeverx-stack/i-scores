import { Node } from '@tiptap/react';

import { DOCUMENT_PAGE_NUMBER_ATTRIBUTE } from 'src/lib/document-paper';

export const DocumentPageNumberField = Node.create({
  name: 'documentPageNumber',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML() {
    return [{ tag: `span[${DOCUMENT_PAGE_NUMBER_ATTRIBUTE}="true"]` }];
  },
  renderHTML() {
    return ['span', { [DOCUMENT_PAGE_NUMBER_ATTRIBUTE]: 'true' }];
  },
});
