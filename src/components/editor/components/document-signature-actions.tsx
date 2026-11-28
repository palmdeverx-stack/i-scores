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

export function DocumentBlockMenu({
  anchor,
  onClose,
  onEdit,
  onEditText,
  onDate,
  onRemove,
  kind,
}: {
  anchor?: HTMLElement | null;
  onClose: () => void;
  onEdit?: () => void;
  onEditText?: () => void;
  onDate: () => void;
  onRemove: () => void;
  kind: 'directive' | 'signature';
}) {
  return (
    <Menu
      open={Boolean(anchor)}
      anchorEl={anchor}
      onClose={onClose}
      slotProps={{
        list: { sx: { '& .MuiMenuItem-root .MuiListItemIcon-root': { minWidth: 26 } } },
      }}
    >
      {kind === 'directive' && onEdit && (
        <MenuItem onClick={onEdit}>
          <ListItemIcon>
            <RiPencilLine size={18} />
          </ListItemIcon>
          แก้ไขการเกษียน
        </MenuItem>
      )}
      {kind === 'directive' && onEditText && (
        <MenuItem onClick={onEditText}>
          <ListItemIcon>
            <RiPencilLine size={18} />
          </ListItemIcon>
          แก้ข้อความและรูปแบบ
        </MenuItem>
      )}
      <MenuItem onClick={onDate}>
        <ListItemIcon>
          <RiCalendarLine size={18} />
        </ListItemIcon>
        เลือกวันที่
      </MenuItem>
      <MenuItem onClick={onRemove} sx={{ color: 'error.main' }}>
        <ListItemIcon sx={{ color: 'inherit' }}>
          <RiDeleteBinLine size={18} />
        </ListItemIcon>
        {kind === 'directive' ? 'ลบบล็อกเกษียน' : 'ลบบล็อกลงนาม'}
      </MenuItem>
    </Menu>
  );
}

export function DocumentBlockDateDialog({
  initialDate,
  onClose,
  onInsert,
  onRemoveDate,
}: {
  initialDate?: string;
  onClose: () => void;
  onInsert: (date: string) => void;
  onRemoveDate?: () => void;
}) {
  const id = useId();
  const [date, setDate] = useState<Dayjs | null>(() => (initialDate ? dayjs(initialDate) : null));
  const selectedDate = date?.isValid()
    ? readDocumentSignatureDate(date.format('YYYY-MM-DD'))
    : undefined;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={id}>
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
        {initialDate && onRemoveDate && (
          <Button color="error" onClick={onRemoveDate} sx={{ mr: 'auto' }}>
            ลบวันที่
          </Button>
        )}
        <Button onClick={onClose}>ยกเลิก</Button>
        <Button
          variant="contained"
          onClick={() => {
            if (selectedDate) onInsert(selectedDate);
          }}
          disabled={!selectedDate}
        >
          แทรกวันที่
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function DocumentSignatureActions({
  editor,
  canEditDirective,
  onEditDirective,
}: {
  editor: Editor;
  onEditDirective?: (id: string) => void;
  canEditDirective?: (id: string) => boolean;
}) {
  const [target, setTarget] = useState<DocumentSignatureActionTarget | null>(null);
  const [dateTarget, setDateTarget] = useState<{
    selection: DocumentSignatureActionTarget;
    initialDate?: string;
  } | null>(null);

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
    setDateTarget({
      selection: target,
      initialDate: readDocumentSignatureDate(block.node.attrs.signatureDate),
    });
  }

  function updateDate(selectedDate?: string) {
    if (!dateTarget) return;
    const block = findBlock(dateTarget.selection);
    setDateTarget(null);
    if (!block) return;

    const { node, position } = block;
    const { schema, tr } = editor.state;
    const previous = readDocumentSignatureDate(node.attrs.signatureDate);
    const oldLine = previous ? formatElectronicSignatureDate(previous) : '';
    const newLine = selectedDate ? formatElectronicSignatureDate(selectedDate) : '';
    const end = position + node.nodeSize - 1;
    const lastLine = node.textBetween(0, node.content.size, '\n', '\n').split('\n').at(-1);
    if (oldLine && lastLine === oldLine) {
      const start = end - oldLine.length;
      if (newLine) tr.insertText(newLine, start, end);
      else {
        const precedingNode = editor.state.doc.resolve(start).nodeBefore;
        tr.delete(
          precedingNode?.type === schema.nodes.hardBreak ? start - precedingNode.nodeSize : start,
          end
        );
      }
    } else if (newLine) {
      tr.insert(end, [schema.nodes.hardBreak.create(), schema.text(newLine)]);
    }
    tr.setNodeMarkup(position, undefined, { ...node.attrs, signatureDate: selectedDate ?? null });
    editor.view.dispatch(closeHistory(tr));
    editor.view.focus();
  }

  return (
    <>
      <DocumentBlockMenu
        anchor={target?.anchor}
        kind={target?.kind ?? 'signature'}
        onClose={() => setTarget(null)}
        onEdit={
          target?.kind === 'directive' && onEditDirective
            ? () => {
                if (!findBlock(target)) return;
                setTarget(null);
                onEditDirective(target.slot);
              }
            : undefined
        }
        onDate={openDatePicker}
        onRemove={removeBlock}
      />
      {dateTarget && (
        <DocumentBlockDateDialog
          initialDate={dateTarget.initialDate}
          onClose={() => setDateTarget(null)}
          onInsert={updateDate}
          onRemoveDate={() => updateDate()}
        />
      )}
    </>
  );
}
