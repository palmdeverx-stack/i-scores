import type { Editor } from '@tiptap/react';
import type { DocumentFontFamily } from 'src/lib/document-text-format';

import { useId, useState } from 'react';

import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import NativeSelect from '@mui/material/NativeSelect';
import OutlinedInput from '@mui/material/OutlinedInput';

import { RiAddLine, RiSubtractLine, RiSparkling2Line } from 'src/components/remix-icon';

import { DocumentTextColors } from './document-text-colors';
import { DocumentFontMenu } from './document-font-menu-control';
import { DocumentParagraphMenu } from './document-paragraph-menu';
import { DocumentFontSizeSelect } from './document-font-size-select';

export function DocumentFormatToolbar({
  editor,
  defaultFontFamily,
  defaultFontSize,
  zoom,
  minZoom = 75,
  onZoomChange,
  rulerUnit,
  onRulerUnitChange,
}: {
  editor: Editor;
  defaultFontFamily?: DocumentFontFamily;
  defaultFontSize?: number;
  zoom: number;
  minZoom?: number;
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
      <DocumentFontMenu editor={editor} defaultFontFamily={defaultFontFamily} />
      <DocumentFontSizeSelect editor={editor} defaultFontSize={defaultFontSize} />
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
          disabled={zoom <= minZoom}
          onClick={() => onZoomChange(Math.max(minZoom, zoom - 25))}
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
          onClick={() => onZoomChange(Math.min(150, zoom + 25))}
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
