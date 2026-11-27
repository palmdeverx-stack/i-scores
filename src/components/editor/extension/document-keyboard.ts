import { Node, Extension } from '@tiptap/react';

import { readDocumentBlockKey } from 'src/lib/document-signature-slot';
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
      Backspace: () => {
        const { editor } = this;
        const { selection, doc } = editor.state;
        const { $from } = selection;
        if (!selection.empty || $from.parentOffset !== 0) return false;

        for (let depth = $from.depth - 1; depth > 0; depth -= 1) {
          if ($from.index(depth) !== 0) return false;
          if ($from.node(depth).type.name !== 'table') continue;

          const tableStart = $from.before(depth);
          const previous = doc.resolve(tableStart).nodeBefore;
          if (
            previous?.type.name !== 'paragraph' ||
            previous.textContent.trim() ||
            readDocumentBlockKey(previous.attrs)
          )
            return false;
          for (let index = 0; index < previous.childCount; index += 1) {
            const child = previous.child(index);
            if (!child.isText && child.type.name !== 'hardBreak') return false;
          }
          return editor.commands.deleteRange({
            from: tableStart - previous.nodeSize,
            to: tableStart,
          });
        }
        return false;
      },
      Enter: () => {
        const { editor } = this;
        const { $from, $to } = editor.state.selection;
        if (!$from.sameParent($to) || !readDocumentBlockKey($from.parent.attrs)) return false;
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
