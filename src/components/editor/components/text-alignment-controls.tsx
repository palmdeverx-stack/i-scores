import type { Editor } from '@tiptap/react';

import { editorClasses } from '../classes';
import { ToolbarItem } from './toolbar-item';
import { toolbarIcons } from './toolbar-icons';

const ALIGNMENTS = [
  { value: 'left', label: 'จัดชิดซ้าย', control: 'alignLeft' },
  { value: 'center', label: 'จัดกึ่งกลาง', control: 'alignCenter' },
  { value: 'right', label: 'จัดชิดขวา', control: 'alignRight' },
  { value: 'justify', label: 'จัดชิดขอบทั้งสองด้าน', control: 'alignJustify' },
] as const;

export function TextAlignmentControls({
  editor,
  isAlign,
}: {
  editor: Editor;
  isAlign: (value: (typeof ALIGNMENTS)[number]['value']) => boolean;
}) {
  return (
    <>
      {ALIGNMENTS.map(({ value, label, control }) => (
        <ToolbarItem
          key={value}
          aria-label={label}
          active={isAlign(value)}
          className={editorClasses.toolbar[control]}
          onClick={() => editor.chain().focus().toggleTextAlign(value).run()}
          icon={toolbarIcons[control]}
        />
      ))}
    </>
  );
}
