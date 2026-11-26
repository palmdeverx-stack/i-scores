import type { Editor } from '@tiptap/react';

import { useEditorState } from '@tiptap/react';

import Stack from '@mui/material/Stack';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import NativeSelect from '@mui/material/NativeSelect';
import OutlinedInput from '@mui/material/OutlinedInput';

import {
  DOCUMENT_FONT_SIZES,
  DOCUMENT_FONT_FAMILIES,
  DEFAULT_DOCUMENT_FONT_SIZE,
} from 'src/lib/document-text-format';

import { RiAddLine, RiSubtractLine } from 'src/components/remix-icon';

import { DocumentParagraphMenu } from './document-paragraph-menu';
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
  const selection = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      fontSize: current.getAttributes('documentTextFormat').fontSize ?? DEFAULT_DOCUMENT_FONT_SIZE,
      fontFamily: current.getAttributes('documentTextFormat').fontFamily ?? '',
    }),
  });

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
          setDocumentTextFormat(editor, {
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
        onChange={(event) =>
          setDocumentTextFormat(editor, { fontSize: Number(event.target.value) || null })
        }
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
    </Stack>
  );
}
