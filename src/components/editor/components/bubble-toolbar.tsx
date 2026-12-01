import type { Editor } from '@tiptap/react';

import { useRef } from 'react';
import { BubbleMenu } from '@tiptap/react/menus';

import Divider from '@mui/material/Divider';
import { useTheme } from '@mui/material/styles';

import {
  INCOMING_DIRECTIVE_FONT_SIZE,
  INCOMING_DIRECTIVE_FONT_FAMILY,
} from 'src/lib/document-directive-block';

import { LinkBlock } from './link-block';
import { editorClasses } from '../classes';
import { toolbarIcons } from './toolbar-icons';
import { useToolbarState } from './use-toolbar-state';
import { DocumentTextColors } from './document-text-colors';
import { BubbleToolbarSurface } from './bubble-toolbar-surface';
import { DocumentFontMenu } from './document-font-menu-control';
import { TextAlignmentControls } from './text-alignment-controls';
import { DocumentFontSizeSelect } from './document-font-size-select';
import {
  BubbleMarkButtons,
  BubbleClearButton,
  BubbleTransformButtons,
} from './bubble-text-buttons';

// ----------------------------------------------------------------------

type BubbleToolbarProps = React.ComponentProps<typeof BubbleToolbarSurface> & {
  editor: Editor;
  allowMedia?: boolean;
  documentFormat?: boolean;
  showFontMenu?: boolean;
};

export function BubbleToolbar({
  editor,
  sx,
  allowMedia = true,
  documentFormat = false,
  showFontMenu = false,
  ...other
}: BubbleToolbarProps) {
  const theme = useTheme();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const toolbarState = useToolbarState(editor);
  const floating = documentFormat || showFontMenu;

  const chainCommands = () => editor.chain().focus();

  return (
    <BubbleMenu
      editor={editor}
      appendTo={
        floating
          ? () =>
              editor.view.dom.closest<HTMLElement>(
                `.${editorClasses.state.fullscreen}, .MuiModal-root`
              ) ?? document.body
          : undefined
      }
      options={
        floating
          ? {
              strategy: 'fixed',
              flip: { padding: 12 },
              shift: { padding: 12 },
            }
          : undefined
      }
      ref={(menu) => {
        if (menu) menu.style.zIndex = String(floating ? theme.zIndex.appBar + 1 : 5);
      }}
    >
      <BubbleToolbarSurface
        ref={toolbarRef}
        sx={sx}
        data-document-inline-toolbar={showFontMenu ? '' : undefined}
        {...other}
      >
        {documentFormat && showFontMenu && (
          <DocumentFontMenu
            editor={editor}
            container={() => toolbarRef.current}
            defaultFontFamily={INCOMING_DIRECTIVE_FONT_FAMILY}
          />
        )}
        {documentFormat && (
          <DocumentFontSizeSelect
            editor={editor}
            container={() => toolbarRef.current}
            defaultFontSize={showFontMenu ? INCOMING_DIRECTIVE_FONT_SIZE : undefined}
          />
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
