import type { Editor } from '@tiptap/react';

import { useEditorState } from '@tiptap/react';

import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';

import {
  CSS_PX_TO_POINTS,
  DEFAULT_DOCUMENT_FONT_SIZE,
  DOCUMENT_HEADING_FONT_SIZES,
} from 'src/lib/document-text-format';

import { setDocumentTextFormat } from './document-text-colors';

const FONT_SIZES_PT = [6, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 29, 30, 36, 48, 60, 72];

export function DocumentFontSizeSelect({
  editor,
  container,
  defaultFontSize = DEFAULT_DOCUMENT_FONT_SIZE,
}: {
  editor: Editor;
  defaultFontSize?: number;
  container?: () => HTMLElement | null;
}) {
  const fontSizePx = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { fontSize: explicitSize } = current.getAttributes('documentTextFormat');
      const { level } = current.getAttributes('heading');
      return explicitSize ?? DOCUMENT_HEADING_FONT_SIZES[level - 1] ?? defaultFontSize;
    },
  });
  return (
    <DocumentFontSizeControl
      fontSizePx={fontSizePx}
      onChange={(fontSize) => setDocumentTextFormat(editor, { fontSize })}
      container={container}
    />
  );
}

export function DocumentFontSizeControl({
  fontSizePx,
  onChange,
  container,
}: {
  fontSizePx: number;
  onChange: (size: number) => void;
  container?: () => HTMLElement | null;
}) {
  const fontSizePt = Number((fontSizePx * CSS_PX_TO_POINTS).toFixed(2));

  return (
    <Select
      size="small"
      value={fontSizePt}
      inputProps={{ 'aria-label': 'ขนาดตัวอักษร (pt)' }}
      onChange={(event) =>
        onChange(Number((Number(event.target.value) / CSS_PX_TO_POINTS).toFixed(2)))
      }
      MenuProps={container ? { container, disableRestoreFocus: true } : undefined}
      sx={
        container
          ? {
              height: 28,
              width: 86,
              flexShrink: 0,
              '& .MuiSelect-select': { py: 0.25, pl: 0.75, fontSize: '0.8125rem' },
            }
          : { width: 86, flexShrink: 0 }
      }
    >
      {!FONT_SIZES_PT.includes(fontSizePt) && (
        <MenuItem value={fontSizePt}>{fontSizePt} pt</MenuItem>
      )}
      {FONT_SIZES_PT.map((size) => (
        <MenuItem value={size} key={size}>
          {size} pt
        </MenuItem>
      ))}
    </Select>
  );
}
