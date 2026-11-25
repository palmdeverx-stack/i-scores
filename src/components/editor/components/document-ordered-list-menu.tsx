import type { Editor } from '@tiptap/react';
import type { DocumentNumbering } from 'src/lib/document-numbering';

import { useId, useState } from 'react';

import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';

import { formatDocumentListNumber, DOCUMENT_NUMBERING_OPTIONS } from 'src/lib/document-numbering';

import { RiListOrdered2, RiArrowDownSLine } from 'src/components/remix-icon';

export function DocumentOrderedListMenu({ editor, active }: { editor: Editor; active: boolean }) {
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const format = editor.getAttributes('orderedList').numbering as DocumentNumbering | undefined;

  function choose(numbering: DocumentNumbering) {
    setAnchor(null);
    const chain = editor.chain().focus();
    if (!editor.isActive('orderedList')) chain.toggleOrderedList();
    chain.updateAttributes('orderedList', { numbering }).run();
  }

  return (
    <>
      <Tooltip title={anchor ? '' : 'รายการลำดับเลข'} placement="top" disableInteractive>
        <Button
          type="button"
          size="small"
          color="inherit"
          aria-label="เลือกรูปแบบรายการลำดับเลข"
          aria-haspopup="menu"
          aria-expanded={anchor ? true : undefined}
          aria-controls={anchor ? menuId : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
          sx={{
            minWidth: 0,
            height: 28,
            gap: 0.5,
            px: 0.5,
            ...(active && { bgcolor: 'action.selected' }),
          }}
        >
          <RiListOrdered2 size={17} />
          <RiArrowDownSLine size={15} />
        </Button>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        disableRestoreFocus
        onClose={() => {
          anchor?.focus();
          setAnchor(null);
        }}
        slotProps={{
          list: {
            id: menuId,
            'aria-label': 'รูปแบบรายการลำดับเลข',
            sx: { p: 0.5, minWidth: 112 },
          },
        }}
      >
        {DOCUMENT_NUMBERING_OPTIONS.map(({ value, label }) => (
          <MenuItem
            key={value}
            role="menuitemradio"
            aria-label={label}
            aria-checked={active && (format ?? 'decimal') === value}
            selected={active && (format ?? 'decimal') === value}
            onClick={() => choose(value)}
            sx={{ borderRadius: 0.75, minHeight: 32, mb: 0.25, border: 1, borderColor: 'divider' }}
          >
            {[1, 2, 3].map((number) => `${formatDocumentListNumber(number, value)}.`).join(' ')}
          </MenuItem>
        ))}
        {active && (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              editor.chain().focus().toggleOrderedList().run();
            }}
          >
            ยกเลิกลำดับเลข
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
