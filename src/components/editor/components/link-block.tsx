import type { Editor } from '@tiptap/react';
import type { EditorToolbarItemProps } from '../types';

import { useId, useState } from 'react';
import { usePopover } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Popover from '@mui/material/Popover';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { editorClasses } from '../classes';
import { ToolbarItem } from './toolbar-item';

// ----------------------------------------------------------------------

type LinkBlockProps = {
  editor: Editor;
  active: boolean;
  linkIcon: EditorToolbarItemProps['icon'];
  unlinkIcon: EditorToolbarItemProps['icon'];
};

export function LinkBlock({ editor, linkIcon, unlinkIcon, active }: LinkBlockProps) {
  return (
    <LinkControls
      active={active}
      linkIcon={linkIcon}
      unlinkIcon={unlinkIcon}
      getUrl={() => editor.getAttributes('link').href ?? ''}
      onApply={(url) => {
        const chain = editor.chain().focus().extendMarkRange('link');
        if (url) chain.setLink({ href: url }).run();
        else chain.unsetLink().run();
      }}
      onRemove={() => editor.chain().focus().unsetLink().run()}
    />
  );
}

export function LinkControls({
  active,
  linkIcon,
  unlinkIcon,
  getUrl,
  onApply,
  onRemove,
  isValidUrl,
  container,
}: Omit<LinkBlockProps, 'editor'> & {
  getUrl: () => string;
  onApply: (url: string) => void;
  onRemove: () => void;
  isValidUrl?: (url: string) => boolean;
  container?: () => HTMLElement | null;
}) {
  const id = useId();
  const [linkUrl, setLinkUrl] = useState('');
  const { anchorEl, open, onOpen, onClose } = usePopover();
  const popoverId = open ? id : undefined;
  const invalidUrl = Boolean(linkUrl && isValidUrl && !isValidUrl(linkUrl));

  return (
    <>
      <ToolbarItem
        aria-describedby={popoverId}
        aria-label="Insert link"
        active={active}
        className={editorClasses.toolbar.link}
        onClick={(event) => {
          onOpen(event);
          setLinkUrl(getUrl());
        }}
        icon={linkIcon}
      />

      <ToolbarItem
        aria-label="Remove link"
        disabled={!active}
        className={editorClasses.toolbar.unlink}
        onClick={onRemove}
        icon={unlinkIcon}
      />

      <Popover
        id={popoverId}
        open={open}
        anchorEl={anchorEl}
        container={container}
        onClose={onClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              p: 2.5,
              gap: 1.25,
              width: 1,
              maxWidth: 320,
              display: 'flex',
              flexDirection: 'column',
            },
          },
        }}
      >
        <Typography variant="subtitle2">Link URL</Typography>

        <Box sx={{ gap: 1, display: 'flex', alignItems: 'center' }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Enter URL"
            value={linkUrl}
            error={invalidUrl}
            helperText={invalidUrl ? 'URL ไม่ถูกต้อง' : undefined}
            onChange={(event) => setLinkUrl(event.target.value)}
          />
          <Button
            variant="contained"
            disabled={!linkUrl || invalidUrl}
            onClick={() => {
              onClose();
              onApply(linkUrl);
            }}
          >
            Apply
          </Button>
        </Box>
      </Popover>
    </>
  );
}
