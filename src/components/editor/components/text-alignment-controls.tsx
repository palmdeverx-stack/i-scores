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
    <TextAlignmentButtons
      isAlign={isAlign}
      onAlign={(value) => editor.chain().focus().toggleTextAlign(value).run()}
    />
  );
}

export function TextAlignmentButtons({
  isAlign,
  onAlign,
}: {
  isAlign: (value: (typeof ALIGNMENTS)[number]['value']) => boolean;
  onAlign: (value: (typeof ALIGNMENTS)[number]['value']) => void;
}) {
  return (
    <>
      {ALIGNMENTS.map(({ value, label, control }) => (
        <ToolbarItem
          key={value}
          aria-label={label}
          aria-pressed={isAlign(value)}
          active={isAlign(value)}
          className={editorClasses.toolbar[control]}
          onClick={() => onAlign(value)}
          icon={toolbarIcons[control]}
        />
      ))}
    </>
  );
}
