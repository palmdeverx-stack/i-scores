import type { Editor } from '@tiptap/react';

import { useId, useState } from 'react';
import { useEditorState } from '@tiptap/react';

import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import NativeSelect from '@mui/material/NativeSelect';
import OutlinedInput from '@mui/material/OutlinedInput';

import {
  DOCUMENT_FONT_FAMILIES,
  DEFAULT_DOCUMENT_FONT_FAMILY,
} from 'src/lib/document-text-format';

import {
  RiAddLine,
  RiSubtractLine,
  RiSparkling2Line,
} from 'src/components/remix-icon';

import { DocumentParagraphMenu } from './document-paragraph-menu';
import { DocumentFontSizeSelect } from './document-font-size-select';
import { DocumentFontMenuControl } from './document-font-menu-control';
import { DocumentTextColors, setDocumentTextFormat } from './document-text-colors';

export function DocumentFormatToolbar({
  editor,
  zoom,
  onZoomChange,
  rulerUnit,
  onRulerUnitChange,
}: {
  editor: Editor;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  rulerUnit: 'cm' | 'in';
  onRulerUnitChange: (unit: 'cm' | 'in') => void;
}) {
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 1,
        '& .MuiOutlinedInput-root': { height: 32, boxSizing: 'border-box', borderRadius: 0.75 },
        '& .MuiSelect-select': { display: 'flex', alignItems: 'center' },
        '& .MuiOutlinedInput-input': {
          py: 0,
          pl: 1,
          fontSize: '0.8125rem',
          pr: '28px !important',
        },
        '& .MuiNativeSelect-icon': { right: 4 },
      }}
    >
      <DocumentFontMenu editor={editor} />
      <DocumentFontSizeSelect editor={editor} />
      <DocumentParagraphMenu editor={editor} />
      <Stack
        direction="row"
        alignItems="center"
        sx={{
          height: 32,
          boxSizing: 'border-box',
          px: 0.25,
          border: 1,
          borderColor: 'divider',
          borderRadius: 0.75,
        }}
      >
        <IconButton
          type="button"
          size="small"
          aria-label="ย่อพื้นที่เขียน"
          disabled={zoom <= 75}
          onClick={() => onZoomChange(zoom - 25)}
        >
          <RiSubtractLine size={16} />
        </IconButton>
        <Typography aria-live="polite" variant="caption" sx={{ minWidth: 39, textAlign: 'center' }}>
          {zoom}%
        </Typography>
        <IconButton
          type="button"
          size="small"
          aria-label="ขยายพื้นที่เขียน"
          disabled={zoom >= 150}
          onClick={() => onZoomChange(zoom + 25)}
        >
          <RiAddLine size={16} />
        </IconButton>
      </Stack>
      <NativeSelect
        input={<OutlinedInput size="small" />}
        value={rulerUnit}
        inputProps={{ 'aria-label': 'หน่วยไม้บรรทัด' }}
        onChange={(event) => onRulerUnitChange(event.target.value === 'in' ? 'in' : 'cm')}
      >
        <option value="cm">ซม.</option>
        <option value="in">นิ้ว</option>
      </NativeSelect>
      <DocumentTextColors editor={editor} />
      <DocumentQuickToolsMenu editor={editor} />
    </Stack>
  );
}

function DocumentQuickToolsMenu({ editor }: { editor: Editor }) {
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  return (
    <>
      <Tooltip title="เครื่องมือข้อความ">
        <IconButton
          type="button"
          size="small"
          aria-label="เครื่องมือข้อความ"
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          aria-controls={anchor ? menuId : undefined}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <RiSparkling2Line size={18} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        slotProps={{ list: { id: menuId, 'aria-label': 'เครื่องมือข้อความ' } }}
      >
        {(
          [
            { label: 'ตัวพิมพ์ใหญ่', transform: 'uppercase' },
            { label: 'ตัวพิมพ์เล็ก', transform: 'lowercase' },
            { label: 'ขึ้นต้นคำด้วยตัวพิมพ์ใหญ่', transform: 'capitalize' },
          ] as const
        ).map(({ label, transform }) => (
          <MenuItem
            key={transform}
            onClick={() => {
              setAnchor(null);
              editor.chain().focus().toggleTextTransform(transform).run();
            }}
          >
            {label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function DocumentFontMenu({ editor }: { editor: Editor }) {
  const { family, weight } = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const format = current.getAttributes('documentTextFormat');
      return {
        family:
          DOCUMENT_FONT_FAMILIES.find((font) => font === format.fontFamily) ??
          DEFAULT_DOCUMENT_FONT_FAMILY,
        weight: current.isActive('bold') ? 700 : (format.fontWeight ?? 400),
      };
    },
  });

  return (
    <DocumentFontMenuControl
      family={family}
      weight={weight}
      onChange={(fontFamily, fontWeight) => setDocumentTextFormat(editor, { fontFamily, fontWeight })}
    />
  );
}
