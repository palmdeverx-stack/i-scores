import type { Editor } from '@tiptap/react';

import { useRef } from 'react';
import { BubbleMenu } from '@tiptap/react/menus';

import Divider from '@mui/material/Divider';

import { LinkBlock } from './link-block';
import { toolbarIcons } from './toolbar-icons';
import { useToolbarState } from './use-toolbar-state';
import { DocumentTextColors } from './document-text-colors';
import { BubbleToolbarSurface } from './bubble-toolbar-surface';
import { TextAlignmentControls } from './text-alignment-controls';
import { DocumentFontSizeSelect } from './document-font-size-select';
import { BubbleMarkButtons, BubbleClearButton, BubbleTransformButtons } from './bubble-text-buttons';

// ----------------------------------------------------------------------

type BubbleToolbarProps = React.ComponentProps<typeof BubbleToolbarSurface> & {
  editor: Editor;
  allowMedia?: boolean;
  documentFormat?: boolean;
};

export function BubbleToolbar({
  editor,
  sx,
  allowMedia = true,
  documentFormat = false,
  ...other
}: BubbleToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const toolbarState = useToolbarState(editor);

  const chainCommands = () => editor.chain().focus();

  return (
    <BubbleMenu
      editor={editor}
      ref={(menu) => {
        if (menu) menu.style.zIndex = '5';
      }}
    >
      <BubbleToolbarSurface ref={toolbarRef} sx={sx} {...other}>
        {documentFormat && (
          <DocumentFontSizeSelect editor={editor} container={() => toolbarRef.current} />
        )}
        <BubbleMarkButtons
          isActive={(mark) => editor.isActive(mark)}
          onToggle={(mark) => chainCommands().toggleMark(mark).run()}
        />
        {documentFormat && (
          <>
            <Divider orientation="vertical" flexItem sx={{ height: 16, my: 'auto' }} />
            <TextAlignmentControls editor={editor} isAlign={toolbarState.isAlign} />
            <DocumentTextColors editor={editor} container={() => toolbarRef.current} />
          </>
        )}
        {allowMedia && (
          <LinkBlock
            editor={editor}
            active={toolbarState.isLink}
            linkIcon={toolbarIcons.link}
            unlinkIcon={toolbarIcons.unlink}
          />
        )}
        <BubbleTransformButtons
          isActive={toolbarState.isTextTransform}
          onToggle={(value) => chainCommands().toggleTextTransform(value).run()}
        />
        <Divider orientation="vertical" flexItem sx={{ height: 16, my: 'auto' }} />
        <BubbleClearButton onClear={() => chainCommands().clearNodes().unsetAllMarks().run()} />
      </BubbleToolbarSurface>
    </BubbleMenu>
  );
}
