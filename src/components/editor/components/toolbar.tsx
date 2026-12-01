import type { StackProps } from '@mui/material/Stack';
import type { EditorToolbarProps } from '../types';

import { varAlpha } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import { styled } from '@mui/material/styles';

import { LinkBlock } from './link-block';
import { editorClasses } from '../classes';
import { ImageBlock } from './image-block';
import { ToolbarItem } from './toolbar-item';
import { HeadingBlock } from './heading-block';
import { toolbarIcons } from './toolbar-icons';
import { useToolbarState } from './use-toolbar-state';
import { DocumentTableFormat } from './document-table-format';
import { TextAlignmentControls } from './text-alignment-controls';
import { DocumentBulletListMenu } from './document-bullet-list-menu';
import { DocumentOrderedListMenu } from './document-ordered-list-menu';

// ----------------------------------------------------------------------

export function Toolbar({
  sx,
  editor,
  fullItem,
  allowMedia = true,
  formatControls,
  fullscreen,
  onToggleFullscreen,
  ...other
}: StackProps & EditorToolbarProps & { formatControls?: React.ReactNode }) {
  const toolbarState = useToolbarState(editor);

  const chainCommands = () => editor.chain().focus();
  const divider = <Divider orientation="vertical" flexItem sx={{ height: 16, my: 'auto' }} />;

  return (
    <ToolbarRoot
      className={editorClasses.toolbar.root}
      sx={[
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
        !!formatControls && {
          px: 1.25,
          py: 0.75,
          rowGap: 0.5,
          columnGap: 0.75,
          borderBottom: 0,
        },
      ]}
      {...other}
    >
      <Stack data-toolbar-row divider={divider} sx={{ display: 'contents' }}>
        <HeadingBlock editor={editor} isActive={toolbarState.isTextLevel} />
        {formatControls}

        {/* Text styles */}
        <ToolbarBlock>
          <ToolbarItem
            aria-label="Bold (⌘B)"
            active={toolbarState.isBold}
            className={editorClasses.toolbar.bold}
            onClick={() => chainCommands().toggleBold().run()}
            icon={toolbarIcons.bold}
          />
          <ToolbarItem
            aria-label="Italic (⌘I)"
            active={toolbarState.isItalic}
            className={editorClasses.toolbar.italic}
            onClick={() => chainCommands().toggleItalic().run()}
            icon={toolbarIcons.italic}
          />
          <ToolbarItem
            aria-label="Underline (⌘U)"
            active={toolbarState.isUnderline}
            className={editorClasses.toolbar.underline}
            onClick={() => chainCommands().toggleUnderline().run()}
            icon={toolbarIcons.underline}
          />
          <ToolbarItem
            aria-label="Strike (⌘S)"
            active={toolbarState.isStrike}
            className={editorClasses.toolbar.strike}
            onClick={() => chainCommands().toggleStrike().run()}
            icon={toolbarIcons.strike}
          />
        </ToolbarBlock>

        {/* Lists */}
        <ToolbarBlock>
          <ToolbarItem
            aria-label="Bullet list (⌘⇧8)"
            active={toolbarState.isBulletList}
            className={editorClasses.toolbar.bulletList}
            onClick={() => chainCommands().toggleBulletList().run()}
            icon={toolbarIcons.bulletList}
          />
          {formatControls && (
            <DocumentBulletListMenu editor={editor} active={toolbarState.isBulletList} />
          )}
          {formatControls ? (
            <DocumentOrderedListMenu editor={editor} active={toolbarState.isOrderedList} />
          ) : (
            <ToolbarItem
              aria-label="Ordered list (⌘⇧7)"
              active={toolbarState.isOrderedList}
              className={editorClasses.toolbar.orderedList}
              onClick={() => chainCommands().toggleOrderedList().run()}
              icon={toolbarIcons.orderedList}
            />
          )}
        </ToolbarBlock>
      </Stack>

      {formatControls ? (
        <Box data-toolbar-break aria-hidden sx={{ flexBasis: '100%', height: 0 }} />
      ) : (
        divider
      )}

      <Stack data-toolbar-row divider={divider} sx={{ display: 'contents' }}>
        {/* Text alignment */}
        <ToolbarBlock>
          <TextAlignmentControls editor={editor} isAlign={toolbarState.isAlign} />
        </ToolbarBlock>

        {/* Code - Code block */}
        {fullItem && (
          <ToolbarBlock>
            <ToolbarItem
              aria-label="Code (⌘E)"
              active={toolbarState.isCode}
              className={editorClasses.toolbar.code}
              onClick={() => chainCommands().toggleCode().run()}
              icon={toolbarIcons.code}
            />
            <ToolbarItem
              aria-label="Code block (⌘⌥C)"
              active={toolbarState.isCodeBlock}
              className={editorClasses.toolbar.codeBlock}
              onClick={() => chainCommands().toggleCodeBlock().run()}
              icon={toolbarIcons.codeBlock}
            />
          </ToolbarBlock>
        )}

        {/* Blockquote - Horizontal rule */}
        {fullItem && (
          <ToolbarBlock>
            <ToolbarItem
              aria-label="Blockquote (⌘⇧B)"
              active={toolbarState.isBlockquote}
              className={editorClasses.toolbar.blockquote}
              onClick={() => chainCommands().toggleBlockquote().run()}
              icon={toolbarIcons.blockquote}
            />
            <ToolbarItem
              aria-label="Horizontal rule"
              className={editorClasses.toolbar.hr}
              onClick={() => chainCommands().setHorizontalRule().run()}
              icon={toolbarIcons.horizontalRule}
            />
          </ToolbarBlock>
        )}

        {/* Link - Image */}
        {allowMedia && (
          <ToolbarBlock>
            <LinkBlock
              editor={editor}
              active={toolbarState.isLink}
              linkIcon={toolbarIcons.link}
              unlinkIcon={toolbarIcons.unlink}
            />
            <ImageBlock editor={editor} icon={toolbarIcons.image} />
          </ToolbarBlock>
        )}

        {/* Hard break - Clear format */}
        <ToolbarBlock>
          <ToolbarItem
            aria-label="Hard break (⇧Enter)"
            className={editorClasses.toolbar.hardBreak}
            onClick={() => chainCommands().setHardBreak().run()}
            icon={toolbarIcons.hardBreak}
          />
          <ToolbarItem
            aria-label="Clear format (⌘⇧X)"
            className={editorClasses.toolbar.clear}
            onClick={() => chainCommands().clearNodes().unsetAllMarks().run()}
            icon={toolbarIcons.clear}
          />
        </ToolbarBlock>

        {/* Undo - Redo */}
        {fullItem && (
          <ToolbarBlock>
            <ToolbarItem
              aria-label="Undo (⌘Z)"
              disabled={!toolbarState.canUndo}
              className={editorClasses.toolbar.undo}
              onClick={() => chainCommands().undo().run()}
              icon={toolbarIcons.undo}
            />
            <ToolbarItem
              aria-label="Redo (⌘⇧Z)"
              disabled={!toolbarState.canRedo}
              className={editorClasses.toolbar.redo}
              onClick={() => chainCommands().redo().run()}
              icon={toolbarIcons.redo}
            />
          </ToolbarBlock>
        )}

        {formatControls && toolbarState.isTable && <DocumentTableFormat editor={editor} />}

        {/* Fullscreen */}
        <ToolbarBlock>
          <ToolbarItem
            aria-label="Fullscreen"
            active={fullscreen}
            className={editorClasses.toolbar.fullscreen}
            onClick={onToggleFullscreen}
            icon={fullscreen ? toolbarIcons.fullscreen : toolbarIcons.exitFullscreen}
          />
        </ToolbarBlock>
      </Stack>
    </ToolbarRoot>
  );
}

// ----------------------------------------------------------------------

const ToolbarRoot = styled(Stack)(({ theme }) => ({
  flexWrap: 'wrap',
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(1),
  padding: theme.spacing(1.25),
  borderTopLeftRadius: 'inherit',
  borderTopRightRadius: 'inherit',
  backgroundColor: theme.vars.palette.background.paper,
  borderBottom: `solid 1px ${varAlpha(theme.vars.palette.grey['500Channel'], 0.2)}`,
}));

const ToolbarBlock = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
}));
