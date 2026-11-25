import type { Editor } from '@tiptap/react';
import type { EditorProps } from '../types';
import type { DocumentFontFamily } from 'src/lib/document-text-format';

import { useState } from 'react';
import { useEditorState } from '@tiptap/react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Popover from '@mui/material/Popover';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import NativeSelect from '@mui/material/NativeSelect';
import OutlinedInput from '@mui/material/OutlinedInput';

import { DOCUMENT_MARGIN_OPTIONS } from 'src/lib/document-paper';
import {
  DOCUMENT_FONT_SIZES,
  DOCUMENT_FONT_FAMILIES,
  DEFAULT_DOCUMENT_FONT_SIZE,
} from 'src/lib/document-text-format';

import {
  RiAddLine,
  RiFontColor,
  RiEraserLine,
  RiDropperLine,
  RiMarkPenLine,
  RiSubtractLine,
} from 'src/components/remix-icon';

import { DocumentParagraphMenu } from './document-paragraph-menu';

const MARGIN_LABELS = {
  template: 'ขอบตามแม่แบบ',
  narrow: 'ขอบแคบ · 1.27 ซม.',
  normal: 'ขอบปกติ · 2.54 ซม.',
  wide: 'ขอบกว้าง · 3.18 ซม.',
};

const TEXT_COLOR_PALETTE = [
  '000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff',
  '980000 ff0000 ff9900 ffff00 00ff00 00ffff 4a86e8 0000ff 9900ff ff00ff',
  'e6b8af f4cccc fce5cd fff2cc d9ead3 d0e0e3 c9daf8 cfe2f3 d9d2e9 ead1dc',
  'dd7e6b ea9999 f9cb9c ffe599 b6d7a8 a2c4c9 a4c2f4 9fc5e8 b4a7d6 d5a6bd',
  'cc4125 e06666 f6b26b ffd966 93c47d 76a5af 6d9eeb 6fa8dc 8e7cc3 c27ba0',
  'a61c00 cc0000 e69138 f1c232 6aa84f 45818e 3c78d8 3d85c6 674ea7 a64d79',
  '85200c 990000 b45f06 bf9000 38761d 134f5c 1155cc 0b5394 351c75 741b47',
  '5b0f00 660000 783f04 7f6000 274e13 0c343d 1c4587 073763 20124d 4c1130',
].flatMap((row) => row.split(' ').map((color) => `#${color}`));

type ColorSamplerWindow = Window & {
  EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
};

export function DocumentFormatToolbar({
  editor,
  zoom,
  onZoomChange,
  documentPage,
  rulerUnit,
  onRulerUnitChange,
}: {
  editor: Editor;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  documentPage?: EditorProps['documentPage'];
  rulerUnit: 'cm' | 'in';
  onRulerUnitChange: (unit: 'cm' | 'in') => void;
}) {
  const selection = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      fontSize: current.getAttributes('documentTextFormat').fontSize ?? DEFAULT_DOCUMENT_FONT_SIZE,
      color: current.getAttributes('documentTextFormat').color ?? '',
      backgroundColor: current.getAttributes('documentTextFormat').backgroundColor ?? '',
      fontFamily: current.getAttributes('documentTextFormat').fontFamily ?? '',
    }),
  });

  const setTextFormat = (format: {
    fontSize?: number | null;
    color?: string | null;
    backgroundColor?: string | null;
    fontFamily?: DocumentFontFamily | null;
  }) => {
    if (editor.isDestroyed) return;
    const next = { ...editor.getAttributes('documentTextFormat'), ...format };
    const chain = editor.chain().focus();
    if (next.fontSize || next.color || next.backgroundColor || next.fontFamily) {
      chain.setMark('documentTextFormat', next).run();
    } else chain.unsetMark('documentTextFormat').run();
  };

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
      <Select
        size="small"
        displayEmpty
        value={selection.fontFamily}
        inputProps={{ 'aria-label': 'ฟอนต์' }}
        onChange={(event) =>
          setTextFormat({
            fontFamily: DOCUMENT_FONT_FAMILIES.find((font) => font === event.target.value) ?? null,
          })
        }
        sx={{ minWidth: 105 }}
      >
        <MenuItem value="">Default</MenuItem>
        {DOCUMENT_FONT_FAMILIES.map((font) => (
          <MenuItem key={font} value={font} sx={{ fontFamily: font }}>
            {font}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        value={selection.fontSize}
        inputProps={{ 'aria-label': 'ขนาดตัวอักษร' }}
        onChange={(event) => setTextFormat({ fontSize: Number(event.target.value) || null })}
      >
        {!DOCUMENT_FONT_SIZES.includes(selection.fontSize) && (
          <MenuItem value={selection.fontSize}>{selection.fontSize}</MenuItem>
        )}
        {DOCUMENT_FONT_SIZES.map((size) => (
          <MenuItem value={size} key={size}>
            {size}
          </MenuItem>
        ))}
      </Select>
      <DocumentParagraphMenu editor={editor} />
      {documentPage && (
        <Select
          size="small"
          value={documentPage.horizontalMargins ? 'custom' : documentPage.margin}
          inputProps={{ 'aria-label': 'ขอบกระดาษ' }}
          onChange={(event) => {
            const margin = DOCUMENT_MARGIN_OPTIONS.find((value) => value === event.target.value);
            if (margin) documentPage.onMarginChange(margin);
          }}
        >
          {documentPage.horizontalMargins && (
            <MenuItem value="custom" disabled>
              ขอบตามไม้บรรทัด
            </MenuItem>
          )}
          {DOCUMENT_MARGIN_OPTIONS.map((margin) => (
            <MenuItem value={margin} key={margin}>
              {MARGIN_LABELS[margin]}
            </MenuItem>
          ))}
        </Select>
      )}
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
      <DocumentColorPalette
        value={selection.color}
        onChange={(color) => setTextFormat({ color })}
      />
      <DocumentColorPalette
        highlight
        value={selection.backgroundColor}
        onChange={(backgroundColor) => setTextFormat({ backgroundColor })}
      />
    </Stack>
  );
}

function DocumentColorPalette({
  highlight = false,
  value,
  onChange,
}: {
  highlight?: boolean;
  value: string;
  onChange: (color: string | null) => void;
}) {
  const [colorAnchor, setColorAnchor] = useState<HTMLButtonElement | null>(null);
  const [customColor, setCustomColor] = useState<string | null>(null);
  const defaultColor = highlight ? '#ffff00' : '#000000';
  const currentColor = value || defaultColor;
  const label = highlight ? 'ไฮไลต์ข้อความ' : 'สีข้อความ';
  const validCustomColor = customColor !== null && /^#[0-9a-f]{6}$/i.test(customColor);

  function closeColorPalette() {
    setColorAnchor(null);
    setCustomColor(null);
  }

  function applyColor(color: string | null) {
    closeColorPalette();
    onChange(color);
  }

  async function sampleColor() {
    const EyeDropper = (window as ColorSamplerWindow).EyeDropper;
    if (!EyeDropper) {
      setCustomColor(currentColor);
      return;
    }
    try {
      const { sRGBHex } = await new EyeDropper().open();
      applyColor(sRGBHex.toLowerCase());
    } catch {
      // The native picker rejects when dismissed.
    }
  }

  return (
    <>
      <Tooltip title={colorAnchor ? '' : label} placement="top" disableInteractive>
        <IconButton
          size="small"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={Boolean(colorAnchor)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => setColorAnchor(event.currentTarget)}
          sx={{
            position: 'relative',
            borderRadius: 0.75,
            width: 32,
            height: 32,
            bgcolor: colorAnchor ? 'action.selected' : undefined,
            '&::after': {
              content: '""',
              position: 'absolute',
              width: 17,
              height: 3,
              bottom: 4,
              borderRadius: '1px',
              bgcolor: highlight && !value ? 'transparent' : currentColor,
            },
          }}
        >
          {highlight ? <RiMarkPenLine size={17} /> : <RiFontColor size={17} />}
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(colorAnchor)}
        anchorEl={colorAnchor}
        disableRestoreFocus
        onClose={closeColorPalette}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-label': highlight ? 'พาเลตไฮไลต์ข้อความ' : 'พาเลตสีข้อความ',
            sx: { p: 1.5, width: 340, maxWidth: 'calc(100vw - 32px)' },
          },
        }}
      >
        {highlight && (
          <Button
            color="inherit"
            startIcon={<RiEraserLine size={18} />}
            sx={{ mb: 1 }}
            onClick={() => applyColor(null)}
          >
            ไม่มี
          </Button>
        )}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 0.5 }}>
          {TEXT_COLOR_PALETTE.map((color) => (
            <Box
              component="button"
              key={color}
              type="button"
              aria-label={`สี ${color}`}
              aria-pressed={(value || (!highlight && defaultColor)) === color}
              onClick={() => applyColor(color)}
              sx={{
                width: '100%',
                aspectRatio: '1',
                p: 0,
                borderRadius: '50%',
                border: 1,
                borderColor: 'divider',
                bgcolor: color,
                cursor: 'pointer',
                outline:
                  (value || (!highlight && defaultColor)) === color ? '2px solid' : undefined,
                outlineColor: 'primary.main',
                outlineOffset: 1,
                '&:hover, &:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
              }}
            />
          ))}
        </Box>
        <Typography variant="subtitle2" sx={{ mt: 1.5 }}>
          กำหนดเอง
        </Typography>
        <Stack direction="row" spacing={0.5} alignItems="center">
          <IconButton
            size="small"
            aria-label="กำหนดสีเอง"
            onClick={() => setCustomColor(currentColor)}
          >
            <RiAddLine size={18} />
          </IconButton>
          <IconButton size="small" aria-label="ดูดสี" onClick={sampleColor}>
            <RiDropperLine size={18} />
          </IconButton>
          {!highlight && (
            <Button size="small" onClick={() => applyColor(null)} sx={{ ml: 'auto' }}>
              สีเริ่มต้น
            </Button>
          )}
        </Stack>
        {customColor !== null && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
            <Box
              component="input"
              type="color"
              aria-label="เลือกสีเอง"
              value={validCustomColor ? customColor : currentColor}
              onChange={(event) => {
                if (event.target instanceof HTMLInputElement) setCustomColor(event.target.value);
              }}
              sx={{ width: 36, height: 32, p: 0, border: 0, bgcolor: 'transparent' }}
            />
            <TextField
              size="small"
              value={customColor}
              onChange={(event) => setCustomColor(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && validCustomColor) {
                  event.preventDefault();
                  applyColor(customColor.toLowerCase());
                }
              }}
              slotProps={{ htmlInput: { 'aria-label': 'รหัสสี HEX', maxLength: 7 } }}
              sx={{ width: 112 }}
            />
            <Button
              size="small"
              disabled={!validCustomColor}
              onClick={() => applyColor(customColor.toLowerCase())}
            >
              ใช้สี
            </Button>
          </Stack>
        )}
      </Popover>
    </>
  );
}
