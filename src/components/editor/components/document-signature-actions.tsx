import type { Dayjs } from 'dayjs';
import type { Editor } from '@tiptap/react';
import type { DocumentSignatureActionTarget } from '../extension/document-signature-drag';

import dayjs from 'dayjs';
import { closeHistory } from '@tiptap/pm/history';
import { useId, useState, useEffect } from 'react';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { Menu, Stack } from '@mui/material';
import MenuItem from '@mui/material/MenuItem';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';

import { formatElectronicSignatureDate } from 'src/lib/document-electronic-signatures';
import { readDocumentBlockKey, readDocumentSignatureDate } from 'src/lib/document-signature-slot';

import { RiPencilLine, RiCalendarLine, RiDeleteBinLine } from 'src/components/remix-icon';

import { DOCUMENT_SIGNATURE_ACTION_EVENT } from '../extension/document-signature-drag';

export function DocumentSignatureActions({
  editor,
  canEditDirective,
  onEditDirective,
}: {
  editor: Editor;
  onEditDirective?: (id: string) => void;
  canEditDirective?: (id: string) => boolean;
}) {
  const id = useId();
  const [target, setTarget] = useState<DocumentSignatureActionTarget | null>(null);
  const [dateTarget, setDateTarget] = useState<DocumentSignatureActionTarget | null>(null);
  const [date, setDate] = useState<Dayjs | null>(null);

  useEffect(() => {
    const dom = editor.view.dom;
    const open = (event: Event) => {
      setTarget((event as CustomEvent<DocumentSignatureActionTarget>).detail);
    };
    dom.addEventListener(DOCUMENT_SIGNATURE_ACTION_EVENT, open);
    return () => dom.removeEventListener(DOCUMENT_SIGNATURE_ACTION_EVENT, open);
  }, [editor]);

  function findBlock(selection: DocumentSignatureActionTarget) {
    if (
      editor.isDestroyed ||
      (!editor.isEditable &&
        (selection.kind !== 'directive' || !canEditDirective?.(selection.slot)))
    )
      return null;
    const inside = selection.getPos();
    if (inside === undefined) return null;
    const position = inside - 1;
    const node = editor.state.doc.nodeAt(position);
    return node && readDocumentBlockKey(node.attrs) === selection.slot ? { node, position } : null;
  }

  function removeBlock() {
    if (!target) return;
    const block = findBlock(target);
    setTarget(null);
    if (!block) return;
    const { node, position } = block;
    editor.view.dispatch(closeHistory(editor.state.tr.delete(position, position + node.nodeSize)));
    editor.view.focus();
  }

  function openDatePicker() {
    if (!target) return;
    const block = findBlock(target);
    setTarget(null);
    if (!block) return;
    const previous = readDocumentSignatureDate(block.node.attrs.signatureDate);
    setDate(previous ? dayjs(previous) : null);
    setDateTarget(target);
  }

  const selectedDate = date?.isValid()
    ? readDocumentSignatureDate(date.format('YYYY-MM-DD'))
    : undefined;

  function insertDate() {
    if (!dateTarget || !selectedDate) return;
    const block = findBlock(dateTarget);
    setDateTarget(null);
    if (!block) return;

    const { node, position } = block;
    const { schema, tr } = editor.state;
    const previous = readDocumentSignatureDate(node.attrs.signatureDate);
    const oldLine = previous ? formatElectronicSignatureDate(previous) : '';
    const newLine = formatElectronicSignatureDate(selectedDate);
    const end = position + node.nodeSize - 1;
    const lastLine = node.textBetween(0, node.content.size, '\n', '\n').split('\n').at(-1);
    if (oldLine && lastLine === oldLine) {
      tr.insertText(newLine, end - oldLine.length, end);
    } else {
      tr.insert(end, [schema.nodes.hardBreak.create(), schema.text(newLine)]);
    }
    tr.setNodeMarkup(position, undefined, { ...node.attrs, signatureDate: selectedDate });
    editor.view.dispatch(closeHistory(tr));
    editor.view.focus();
  }

  return (
    <>
      <Menu
        open={Boolean(target)}
        anchorEl={target?.anchor}
        onClose={() => setTarget(null)}
        slotProps={{
          list: { sx: { '& .MuiMenuItem-root .MuiListItemIcon-root': { minWidth: 26 } } },
        }}
      >
        {target?.kind === 'directive' && onEditDirective && (
          <MenuItem
            onClick={() => {
              if (!findBlock(target)) return;
              setTarget(null);
              onEditDirective(target.slot);
            }}
          >
            <ListItemIcon>
              <RiPencilLine size={18} />
            </ListItemIcon>
            แก้ไขการเกษียน
          </MenuItem>
        )}
        <MenuItem onClick={openDatePicker}>
          <ListItemIcon>
            <RiCalendarLine size={18} />
          </ListItemIcon>
          เลือกวันที่
        </MenuItem>
        <MenuItem onClick={removeBlock} sx={{ color: 'error.main' }}>
          <ListItemIcon sx={{ color: 'inherit' }}>
            <RiDeleteBinLine size={18} />
          </ListItemIcon>
          {target?.kind === 'directive' ? 'ลบบล็อกเกษียน' : 'ลบบล็อกลงนาม'}
        </MenuItem>
      </Menu>
      {dateTarget && (
        <Dialog
          open
          onClose={() => setDateTarget(null)}
          fullWidth
          maxWidth="xs"
          aria-labelledby={id}
        >
          <DialogTitle id={id}>เลือกวันที่</DialogTitle>
          <DialogContent dividers>
            <Stack py={2}>
              <DatePicker
                label="วันที่"
                value={date}
                onChange={setDate}
                format="DD/MM/YYYY"
                slotProps={{ textField: { fullWidth: true } }}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDateTarget(null)}>ยกเลิก</Button>
            <Button variant="contained" onClick={insertDate} disabled={!selectedDate}>
              แทรกวันที่
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
