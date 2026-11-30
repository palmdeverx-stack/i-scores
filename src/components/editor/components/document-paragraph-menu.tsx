import type { Editor } from '@tiptap/react';
import type {
  DOCUMENT_PARAGRAPH_FLAGS} from 'src/lib/document-text-format';

import { useId, useState } from 'react';
import { useEditorState } from '@tiptap/react';

import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { readDocumentSignatureSlot, DOCUMENT_SIGNATURE_LINE_HEIGHT } from 'src/lib/document-signature-slot';
import {
  isDocumentLineHeight,
  DOCUMENT_LINE_HEIGHTS,
  isDocumentParagraphSpacing,
  DEFAULT_DOCUMENT_LINE_HEIGHT,
  DEFAULT_DOCUMENT_PARAGRAPH_AFTER,
} from 'src/lib/document-text-format';

import { RiCheckLine, RiLineHeight, RiArrowDownSLine } from 'src/components/remix-icon';

const LABELS: Record<number, string> = { 1: 'เว้นบรรทัดเดียว', 2: 'เว้นสองบรรทัด' };
const FLAGS: { key: keyof typeof DOCUMENT_PARAGRAPH_FLAGS; label: string }[] = [
  { key: 'keepNext', label: 'รวมไว้กับย่อหน้าถัดไป' },
  { key: 'keepTogether', label: 'รวมทุกบรรทัดไว้ด้วยกัน' },
  { key: 'allowOrphans', label: 'ป้องกันไม่ให้มีบรรทัดแยกเดี่ยว' },
  { key: 'pageBreakBefore', label: 'เพิ่มตัวแบ่งหน้าก่อน' },
];

export function DocumentParagraphMenu({ editor }: { editor: Editor }) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [custom, setCustom] = useState<{
    lineHeight: string;
    before: string;
    after: string;
  } | null>(null);
  const paragraph = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const attrs = current.getAttributes(current.isActive('heading') ? 'heading' : 'paragraph');
      return {
        lineHeight:
          attrs.lineHeight ??
          (readDocumentSignatureSlot(attrs.signatureSlot)
            ? DOCUMENT_SIGNATURE_LINE_HEIGHT
            : DEFAULT_DOCUMENT_LINE_HEIGHT),
        before: attrs.marginBefore ?? 0,
        after: attrs.marginAfter ?? DEFAULT_DOCUMENT_PARAGRAPH_AFTER,
        keepNext: attrs.keepNext === true,
        keepTogether: attrs.keepTogether === true,
        allowOrphans: attrs.allowOrphans === true,
        pageBreakBefore: attrs.pageBreakBefore === true,
      };
    },
  });

  function apply(attrs: Record<string, number | boolean>) {
    setAnchor(null);
    setCustom(null);
    editor
      .chain()
      .focus()
      .updateAttributes('paragraph', attrs)
      .updateAttributes('heading', attrs)
      .run();
  }

  function openCustom() {
    setAnchor(null);
    setCustom({
      lineHeight: String(paragraph.lineHeight),
      before: String(paragraph.before),
      after: String(paragraph.after),
    });
  }

  const customValid = Boolean(
    custom?.lineHeight &&
    custom.before &&
    custom.after &&
    isDocumentLineHeight(Number(custom.lineHeight)) &&
    isDocumentParagraphSpacing(Number(custom.before)) &&
    isDocumentParagraphSpacing(Number(custom.after))
  );

  return (
    <>
      <Tooltip title={anchor ? '' : 'ระยะห่างบรรทัด'} placement="top" disableInteractive>
        <Button
          type="button"
          variant="outlined"
          color="inherit"
          aria-label="ระยะห่างบรรทัดและย่อหน้า"
          aria-haspopup="menu"
          aria-controls={anchor ? id : undefined}
          aria-expanded={anchor ? true : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
          sx={{
            minWidth: 0,
            height: 32,
            minHeight: 0,
            boxSizing: 'border-box',
            borderRadius: 0.75,
            px: 0.75,
            py: 0,
            gap: 0.25,
            borderColor: 'divider',
          }}
        >
          <RiLineHeight size={17} />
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
        slotProps={{ list: { id, 'aria-label': 'ระยะห่างบรรทัดและย่อหน้า' } }}
      >
        {DOCUMENT_LINE_HEIGHTS.map((height) => (
          <MenuItem
            key={height}
            role="menuitemradio"
            aria-checked={paragraph.lineHeight === height}
            onClick={() => apply({ lineHeight: height })}
          >
            <ListItemIcon>
              {paragraph.lineHeight === height && <RiCheckLine size={16} />}
            </ListItemIcon>
            {LABELS[height] ?? height}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={() => apply({ marginBefore: paragraph.before ? 0 : 12 })}>
          {paragraph.before ? 'ลบ' : 'เพิ่ม'}ช่องว่างด้านหน้าของย่อหน้า
        </MenuItem>
        <MenuItem
          onClick={() =>
            apply({ marginAfter: paragraph.after > DEFAULT_DOCUMENT_PARAGRAPH_AFTER ? 0 : 12 })
          }
        >
          {paragraph.after > DEFAULT_DOCUMENT_PARAGRAPH_AFTER ? 'ลบ' : 'เพิ่ม'}
          ช่องว่างด้านหลังย่อหน้า
        </MenuItem>
        <Divider />
        <MenuItem onClick={openCustom}>กำหนดระยะห่างเอง</MenuItem>
        <Divider />
        {FLAGS.map(({ key, label }) => {
          const checked = key === 'allowOrphans' ? !paragraph.allowOrphans : paragraph[key];
          return (
            <MenuItem
              key={key}
              role="menuitemcheckbox"
              aria-checked={checked}
              onClick={() => apply({ [key]: !paragraph[key] })}
            >
              <ListItemIcon>{checked && <RiCheckLine size={16} />}</ListItemIcon>
              {label}
            </MenuItem>
          );
        })}
      </Menu>
      <Dialog
        open={Boolean(custom)}
        onClose={() => setCustom(null)}
        aria-labelledby={`${id}-title`}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle id={`${id}-title`}>กำหนดระยะห่างเอง</DialogTitle>
        {custom && (
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                autoFocus
                type="number"
                label="ระยะห่างบรรทัด"
                helperText="0.5–4 เท่า"
                value={custom.lineHeight}
                slotProps={{ htmlInput: { min: 0.5, max: 4, step: 0.01 } }}
                onChange={(event) => setCustom({ ...custom, lineHeight: event.target.value })}
              />
              <TextField
                type="number"
                label="ก่อนย่อหน้า (px)"
                value={custom.before}
                slotProps={{ htmlInput: { min: 0, max: 96, step: 1 } }}
                onChange={(event) => setCustom({ ...custom, before: event.target.value })}
              />
              <TextField
                type="number"
                label="หลังย่อหน้า (px)"
                value={custom.after}
                slotProps={{ htmlInput: { min: 0, max: 96, step: 1 } }}
                onChange={(event) => setCustom({ ...custom, after: event.target.value })}
              />
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button type="button" color="inherit" onClick={() => setCustom(null)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="contained"
            disabled={!customValid}
            onClick={() => {
              if (custom && customValid) {
                apply({
                  lineHeight: Number(custom.lineHeight),
                  marginBefore: Number(custom.before),
                  marginAfter: Number(custom.after),
                });
              }
            }}
          >
            ใช้ระยะห่าง
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
