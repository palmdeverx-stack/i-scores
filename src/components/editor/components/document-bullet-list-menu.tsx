import type { Editor } from '@tiptap/react';
import type { DocumentBulletStyle } from 'src/lib/document-bullets';

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';

import { DOCUMENT_BULLET_STYLES } from 'src/lib/document-bullets';

import { RiArrowDownSLine } from 'src/components/remix-icon';

export function DocumentBulletListMenu({ editor, active }: { editor: Editor; active: boolean }) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const format = editor.getAttributes('bulletList').bulletStyle ?? 'classic';

  function choose(style: DocumentBulletStyle['value']) {
    setAnchor(null);
    const chain = editor.chain().focus();
    if (!editor.isActive('bulletList')) chain.toggleBulletList();
    chain.updateAttributes('bulletList', { bulletStyle: style }).run();
  }

  return (
    <>
      <Tooltip title={anchor ? '' : 'รูปแบบรายการหัวข้อย่อย'} placement="top" disableInteractive>
        <Button
          type="button"
          size="small"
          color="inherit"
          aria-label="เลือกรูปแบบรายการหัวข้อย่อย"
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          aria-controls={anchor ? id : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
          sx={{ minWidth: 0, height: 28, px: 0.25, ...(active && { bgcolor: 'action.selected' }) }}
        >
          <RiArrowDownSLine size={16} />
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
            id,
            'aria-label': 'รูปแบบรายการหัวข้อย่อย',
            sx: {
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 0.75,
              p: 1,
            },
          },
        }}
      >
        {DOCUMENT_BULLET_STYLES.map(({ value, label, markers }) => (
          <MenuItem
            key={value}
            role="menuitemradio"
            aria-label={label}
            aria-checked={active && value === format}
            selected={active && value === format}
            onClick={() => choose(value)}
            sx={{
              width: { xs: 69, sm: 86 },
              p: 0.75,
              border: 1,
              borderColor: 'divider',
              borderRadius: 0.75,
            }}
          >
            <Box aria-hidden sx={{ display: 'grid', gap: 0.25, width: '100%' }}>
              {[0, 1, 1, 2, 0].map((depth, index) => (
                <Box
                  key={index}
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pl: depth * 1.25 }}
                >
                  <Box
                    component="span"
                    sx={{ fontSize: 13, lineHeight: 1.1, width: 13, flexShrink: 0 }}
                  >
                    {markers[depth]}
                  </Box>
                  <Box sx={{ flex: 1, height: 2, bgcolor: 'divider', borderRadius: 1 }} />
                </Box>
              ))}
            </Box>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
