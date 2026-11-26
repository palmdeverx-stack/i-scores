import { Node, Extension } from '@tiptap/react';

import { readDocumentSignatureSlot } from 'src/lib/document-signature-slot';
import { DOCUMENT_TAB_WIDTH_CM, DOCUMENT_TAB_ATTRIBUTE } from 'src/lib/document-text-format';

const LEGACY_TAB_SPACING = '\u00a0'.repeat(4);

export const DocumentTab = Node.create({
  name: 'documentTab',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  parseHTML: () => [{ tag: `span[${DOCUMENT_TAB_ATTRIBUTE}="true"]` }],
  renderHTML: () => [
    'span',
    {
      [DOCUMENT_TAB_ATTRIBUTE]: 'true',
      style: `display:inline-block;width:${DOCUMENT_TAB_WIDTH_CM}cm`,
    },
  ],
  renderText: () => '\t',
});

export const DocumentKeyboard = Extension.create({
  name: 'documentKeyboard',
  priority: 110,
  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const { editor } = this;
        const { $from, $to } = editor.state.selection;
        if (!$from.sameParent($to) || !readDocumentSignatureSlot($from.parent.attrs.signatureSlot))
          return false;
        return editor.commands.setHardBreak();
      },
      Tab: () => {
        const { editor } = this;
        if (editor.isActive('table') || editor.isActive('codeBlock')) return false;
        if (editor.isActive('listItem')) return editor.commands.sinkListItem('listItem');
        return editor.commands.insertContent({ type: 'documentTab' });
      },
      'Shift-Tab': () => {
        const { editor } = this;
        if (editor.isActive('table') || editor.isActive('codeBlock')) return false;
        if (editor.isActive('listItem')) return editor.commands.liftListItem('listItem');

        const { selection, doc } = editor.state;
        if (selection.empty && selection.$from.nodeBefore?.type.name === 'documentTab') {
          return editor.commands.deleteRange({ from: selection.from - 1, to: selection.from });
        }
        const start = selection.from - LEGACY_TAB_SPACING.length;
        if (
          !selection.empty ||
          selection.$from.parentOffset < LEGACY_TAB_SPACING.length ||
          doc.textBetween(start, selection.from) !== LEGACY_TAB_SPACING
        ) {
          return false;
        }
        return editor.commands.deleteRange({ from: start, to: selection.from });
      },
    };
  },
});
