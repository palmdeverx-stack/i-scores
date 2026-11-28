import type { KeyboardEvent } from 'react';
import type { Editor } from '@tiptap/react';
import type { DocumentFontFamily } from 'src/lib/document-text-format';

import { useId, useState } from 'react';
import { useEditorState } from '@tiptap/react';

import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import ListItemIcon from '@mui/material/ListItemIcon';

import {
  DOCUMENT_FONT_FACES,
  DOCUMENT_FONT_WEIGHTS,
  DOCUMENT_FONT_FAMILIES,
  DEFAULT_DOCUMENT_FONT_FAMILY,
} from 'src/lib/document-text-format';

import { RiCheckLine, RiArrowDownSLine, RiArrowRightSLine } from 'src/components/remix-icon';

import { setDocumentTextFormat } from './document-text-colors';

export function DocumentFontMenuControl({
  family,
  weight,
  onChange,
  container,
}: {
  family: DocumentFontFamily;
  weight: number;
  onChange: (family: DocumentFontFamily, weight: number) => void;
  container?: () => HTMLElement | null;
}) {
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [submenu, setSubmenu] = useState<{
    font: (typeof DOCUMENT_FONT_FAMILIES)[number];
    anchor: HTMLElement;
  } | null>(null);
  const close = () => {
    setSubmenu(null);
    setAnchor(null);
  };

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        aria-label={`ฟอนต์ ${family}`}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-controls={anchor ? menuId : undefined}
        endIcon={<RiArrowDownSLine size={16} />}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{
          height: 32,
          width: 156,
          flexShrink: 0,
          justifyContent: 'space-between',
          borderColor: 'divider',
          borderRadius: 0.75,
          px: 1,
          fontSize: '0.8125rem',
          fontWeight: 400,
          textTransform: 'none',
        }}
      >
        <Typography component="span" noWrap sx={{ minWidth: 0, font: 'inherit' }}>
          {family}
        </Typography>
      </Button>
      <Menu
        container={container}
        anchorEl={anchor}
        open={!!anchor}
        onClose={close}
        disableRestoreFocus
        slotProps={{ list: { id: menuId, 'aria-label': 'ตระกูลฟอนต์' } }}
      >
        {DOCUMENT_FONT_FAMILIES.map((font) => (
          <MenuItem
            key={font}
            selected={family === font}
            aria-haspopup="menu"
            aria-expanded={submenu?.font === font}
            onClick={(event) => setSubmenu({ font, anchor: event.currentTarget })}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') {
                event.preventDefault();
                setSubmenu({ font, anchor: event.currentTarget });
              }
            }}
            sx={{ gap: 1, fontFamily: font, fontWeight: 400 }}
          >
            <ListItemIcon sx={{ minWidth: '20px !important' }}>
              {family === font && <RiCheckLine size={16} />}
            </ListItemIcon>
            {font}
            <RiArrowRightSLine size={16} style={{ marginInlineStart: 'auto' }} />
          </MenuItem>
        ))}
      </Menu>
      <Menu
        container={container}
        anchorEl={submenu?.anchor}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        open={!!submenu}
        onClose={(_, reason) => (reason === 'escapeKeyDown' ? setSubmenu(null) : close())}
        slotProps={{
          list: {
            'aria-label': 'น้ำหนักฟอนต์',
            onKeyDown: (event: KeyboardEvent) => {
              if (event.key === 'ArrowLeft') setSubmenu(null);
            },
          },
        }}
      >
        {submenu &&
          DOCUMENT_FONT_FACES[submenu.font].weights.map((value) => {
            const selected = family === submenu.font && weight === value;
            return (
              <MenuItem
                key={value}
                selected={selected}
                sx={{ fontFamily: submenu.font, fontWeight: value }}
                onClick={() => {
                  onChange(submenu.font, value);
                  close();
                }}
              >
                <ListItemIcon sx={{ minWidth: '24px !important' }}>
                  {selected && <RiCheckLine size={16} />}
                </ListItemIcon>
                {DOCUMENT_FONT_WEIGHTS[value].label}
              </MenuItem>
            );
          })}
      </Menu>
    </>
  );
}

export function DocumentFontMenu({
  editor,
  container,
  defaultFontFamily = DEFAULT_DOCUMENT_FONT_FAMILY,
}: {
  editor: Editor;
  defaultFontFamily?: DocumentFontFamily;
  container?: () => HTMLElement | null;
}) {
  const { family, weight } = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const format = current.getAttributes('documentTextFormat');
      return {
        family:
          DOCUMENT_FONT_FAMILIES.find((font) => font === format.fontFamily) ?? defaultFontFamily,
        weight: current.isActive('bold') ? 700 : (format.fontWeight ?? 400),
      };
    },
  });

  return (
    <DocumentFontMenuControl
      container={container}
      family={family}
      weight={weight}
      onChange={(fontFamily, fontWeight) =>
        setDocumentTextFormat(editor, { fontFamily, fontWeight })
      }
    />
  );
}
