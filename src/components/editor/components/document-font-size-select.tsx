import type { Editor } from '@tiptap/react';

import { useEditorState } from '@tiptap/react';

import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';

import {
  DOCUMENT_FONT_SIZES,
  DEFAULT_DOCUMENT_FONT_SIZE,
  DOCUMENT_HEADING_FONT_SIZES,
} from 'src/lib/document-text-format';

import { setDocumentTextFormat } from './document-text-colors';

export function DocumentFontSizeSelect({
  editor,
  container,
}: {
  editor: Editor;
  container?: () => HTMLElement | null;
}) {
  const fontSize = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { fontSize: explicitSize } = current.getAttributes('documentTextFormat');
      const { level } = current.getAttributes('heading');
      return explicitSize ?? DOCUMENT_HEADING_FONT_SIZES[level - 1] ?? DEFAULT_DOCUMENT_FONT_SIZE;
    },
  });

  return (
    <Select
      size="small"
      value={fontSize}
      inputProps={{ 'aria-label': 'ขนาดตัวอักษร' }}
      onChange={(event) =>
        setDocumentTextFormat(editor, { fontSize: Number(event.target.value) || null })
      }
      MenuProps={container ? { container, disableRestoreFocus: true } : undefined}
      sx={
        container
          ? {
              height: 28,
              minWidth: 58,
              '& .MuiSelect-select': { py: 0.25, pl: 0.75, fontSize: '0.8125rem' },
            }
          : undefined
      }
    >
      {!DOCUMENT_FONT_SIZES.includes(fontSize) && <MenuItem value={fontSize}>{fontSize}</MenuItem>}
      {DOCUMENT_FONT_SIZES.map((size) => (
        <MenuItem value={size} key={size}>
          {size}
        </MenuItem>
      ))}
    </Select>
  );
}
