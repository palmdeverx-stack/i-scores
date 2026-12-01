import type { ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type { DocumentImageTarget } from './document-image-dialog';

import Image from 'next/image';
import { useId, useState, useEffect } from 'react';
import { Selection, NodeSelection } from '@tiptap/pm/state';
import { addRow, TableMap, findTable, selectedRect, CellSelection } from '@tiptap/pm/tables';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import { Stack } from '@mui/material';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { CM_TO_POINTS } from 'src/lib/document-paper';
import { CSS_PX_TO_POINTS } from 'src/lib/document-text-format';
import {
  DOCUMENT_OBEC_LOGO_ALT,
  readDocumentImageSource,
  DOCUMENT_BODY_HTML_LIMIT,
  DOCUMENT_SCHOOL_LOGO_ALT,
  DOCUMENT_GARUDA_IMAGE_ALT,
} from 'src/lib/document-image';

import {
  RiMenuLine,
  RiTableLine,
  RiImageLine,
  RiDeleteRow,
  RiDeleteColumn,
  RiInsertRowTop,
  RiDeleteBinLine,
  RiInsertRowBottom,
  RiLayoutColumnLine,
  RiInsertColumnLeft,
  RiInsertColumnRight,
  RiMergeCellsHorizontal,
  RiSplitCellsHorizontal,
} from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { DocumentImageDialog } from './document-image-dialog';

type Action = { label: string; icon: ReactNode; run: () => void; disabled?: boolean };
type ImageSizeTarget = DocumentImageTarget & { width: number; height: number };
const pixelsPerCm = CM_TO_POINTS / CSS_PX_TO_POINTS;

const GARUDA_IMAGES = [
  { file: 'gazette', label: 'แบบราชกิจจานุเบกษา', width: 226, height: 240 },
  { file: 'official', label: 'แบบหัวหนังสือราชการ 1', width: 221, height: 240 },
  { file: 'official-alt', label: 'แบบหัวหนังสือราชการ 2', width: 240, height: 240 },
  { file: 'broad-wings', label: 'แบบปีกครุฑกว้าง', width: 240, height: 188 },
  { file: 'royal-warrant', label: 'ตราตั้งห้างแบบสี', width: 240, height: 214 },
] as const;

type PresetImage = {
  src: string;
  alt: string;
  label: string;
  ratio?: number;
};

const garudaPresets: PresetImage[] = GARUDA_IMAGES.map(({ file, label, width, height }) => ({
  src: `/assets/documents/garuda/${file}.png`,
  alt: `${DOCUMENT_GARUDA_IMAGE_ALT} ${label}`,
  label,
  ratio: width / height,
}));

const obecPreset: PresetImage = {
  src: '/assets/documents/obec-logo.png',
  alt: DOCUMENT_OBEC_LOGO_ALT,
  label: 'โลโก้ สพฐ.',
  ratio: 208 / 300,
};

function PresetImageDialog({
  editor,
  target,
  mode,
  schoolId,
  onClose,
}: {
  editor: Editor;
  target: ImageSizeTarget;
  mode: 'garuda' | 'logo';
  schoolId?: string | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const [selected, setSelected] = useState<PresetImage>();
  const title = mode === 'garuda' ? 'เลือกตราครุฑ' : 'เลือกโลโก้';
  const schoolPreset = schoolId
    ? {
        src: `/api/schools/${encodeURIComponent(schoolId)}/logo`,
        alt: DOCUMENT_SCHOOL_LOGO_ALT,
        label: 'โลโก้โรงเรียน',
      }
    : null;
  const logoPresets = schoolPreset ? [schoolPreset, obecPreset] : [obecPreset];
  const presets = mode === 'garuda' ? garudaPresets : logoPresets;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function replaceImage() {
    if (!selected || pending) return;
    setPending(true);
    setError('');
    try {
      const response = await fetch(selected.src);
      if (!response.ok) throw new Error(`โหลด${selected.label}ไม่สำเร็จ`);
      const blob = await response.blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const src = readDocumentImageSource(
        `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`
      );
      if (!src) throw new Error('ไม่สามารถอ่านรูปภาพได้');

      let ratio = selected.ratio;
      if (!ratio) {
        const bitmap = await createImageBitmap(blob);
        ratio = bitmap.width / bitmap.height;
        bitmap.close();
      }
      const node = editor.isDestroyed ? null : editor.state.doc.nodeAt(target.position);
      if (!editor.isEditable || node?.type.name !== 'image' || node.attrs.src !== target.src) {
        throw new Error('ไม่พบรูปภาพเดิมในตำแหน่งนี้');
      }
      if (
        editor.getHTML().length - target.src.length + src.length + 128 >
        DOCUMENT_BODY_HTML_LIMIT
      ) {
        throw new Error('พื้นที่เอกสารไม่พอสำหรับรูปนี้');
      }
      const height = Math.min(
        999,
        Math.floor(999 / ratio),
        Number(node.attrs.height) || target.height || 113
      );
      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(target.position, undefined, {
          ...node.attrs,
          src,
          alt: selected.alt,
          width: Math.max(1, Math.round(height * ratio)),
          height,
        })
      );
      onClose();
      editor.commands.focus();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'แทนที่รูปภาพไม่สำเร็จ');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      aria-labelledby={titleId}
      onClose={pending ? undefined : onClose}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              sm: 'repeat(3, minmax(0, 1fr))',
            },
          }}
        >
          {presets.map((item) => (
            <Button
              key={item.src}
              type="button"
              variant="outlined"
              color={selected?.src === item.src ? 'primary' : 'inherit'}
              aria-pressed={selected?.src === item.src}
              disabled={pending}
              onClick={() => setSelected(item)}
              sx={{
                flexDirection: 'column',
                gap: 1,
                p: 1.5,
                minWidth: 0,
                bgcolor: selected?.src === item.src ? 'action.selected' : undefined,
              }}
            >
              <Image
                src={item.src}
                alt=""
                unoptimized
                width={100}
                height={100}
                style={{ objectFit: 'contain', maxWidth: '100%' }}
              />
              {item.label}
            </Button>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button type="button" color="inherit" disabled={pending} onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          type="button"
          variant="contained"
          loading={pending}
          disabled={!selected}
          onClick={replaceImage}
        >
          {mode === 'garuda' ? 'ใช้ตราครุฑนี้' : 'ใช้โลโก้นี้'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function DocumentTableContextMenu({ editor }: { editor: Editor }) {
  const { user } = useAuthContext();
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    image?: ImageSizeTarget;
  } | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<DocumentImageTarget | null>(null);
  const [presetTarget, setPresetTarget] = useState<{
    image: ImageSizeTarget;
    mode: 'garuda' | 'logo';
  } | null>(null);
  const [sizeTarget, setSizeTarget] = useState<ImageSizeTarget | null>(null);
  const [heightCm, setHeightCm] = useState('');
  const view = editor.view;

  useEffect(() => {
    if (editor.isDestroyed) return undefined;
    const dom = view.dom;
    const open = (event: MouseEvent) => {
      const target = event.target;
      if (!editor.isEditable || !(target instanceof Element)) return;
      const leftClick = event.type === 'click';
      if (leftClick && (event.button !== 0 || !target.matches('img'))) return;
      const image = target.closest('[data-resize-container][data-node="image"]');
      if (image && dom.contains(image) && image.parentNode) {
        const offset = Array.from(image.parentNode.childNodes).indexOf(image);
        const imagePosition = view.posAtDOM(image.parentNode, offset);
        const node = view.state.doc.nodeAt(imagePosition);
        if (node?.type.name !== 'image' || typeof node.attrs.src !== 'string') return;

        event.preventDefault();
        view.dispatch(
          view.state.tr.setSelection(NodeSelection.create(view.state.doc, imagePosition))
        );
        const img = image.querySelector('img');
        const bounds = (img ?? image).getBoundingClientRect();
        setPosition({
          left: leftClick ? bounds.left : event.clientX || bounds.left,
          top: leftClick ? bounds.bottom : event.clientY || bounds.bottom,
          image: {
            position: imagePosition,
            src: node.attrs.src,
            width: Number(node.attrs.width) || img?.offsetWidth || 0,
            height: Number(node.attrs.height) || img?.offsetHeight || 0,
          },
        });
        return;
      }
      if (leftClick) return;
      const cell = target.closest('td, th');
      if (!cell || !dom.contains(cell) || cell.closest('.document-page-spacer')) return;

      const cellPosition = view.posAtDOM(cell, 0) - 1;
      const cellNode = view.state.doc.nodeAt(cellPosition);
      if (!cellNode || !['tableCell', 'tableHeader'].includes(cellNode.type.name)) return;

      event.preventDefault();
      const { selection } = view.state;
      const preserve =
        selection instanceof CellSelection && cell.classList.contains('selectedCell');
      if (!preserve) {
        const point = view.state.doc.resolve(cellPosition + 1);
        view.dispatch(view.state.tr.setSelection(Selection.near(point, 1)));
      }

      const bounds = cell.getBoundingClientRect();
      setPosition({
        left: event.clientX || bounds.left,
        top: event.clientY || bounds.bottom,
      });
    };

    dom.addEventListener('contextmenu', open);
    dom.addEventListener('click', open);
    return () => {
      dom.removeEventListener('contextmenu', open);
      dom.removeEventListener('click', open);
    };
  }, [editor, view]);

  const table = position && findTable(editor.state.selection.$from);
  const headerRow =
    table?.node.firstChild?.childCount &&
    Array.from({ length: table.node.firstChild.childCount }, (_, index) =>
      table.node.firstChild!.child(index)
    ).every((cell) => cell.type.name === 'tableHeader');
  const chain = () => editor.chain().focus();
  const selectionRect = table ? selectedRect(editor.state) : null;
  const selectedRowCount = selectionRect ? selectionRect.bottom - selectionRect.top : 1;
  const rowCountLabel = selectedRowCount > 1 ? ` (${selectedRowCount} แถว)` : '';

  function insertRows(direction: 'above' | 'below') {
    if (editor.isDestroyed || !editor.isEditable) return;
    const { state } = editor;
    if (!findTable(state.selection.$from)) return;

    const rect = selectedRect(state);
    const count = rect.bottom - rect.top;
    const boundary = direction === 'above' ? rect.top : rect.bottom;
    const transaction = state.tr;
    for (let index = 0; index < count; index += 1) {
      const currentTable = transaction.doc.nodeAt(rect.tableStart - 1);
      if (!currentTable) return;
      addRow(
        transaction,
        { ...rect, table: currentTable, map: TableMap.get(currentTable) },
        boundary + index
      );
    }
    if (transaction.docChanged) editor.view.dispatch(transaction);
    editor.commands.focus();
  }

  function equalizeColumns() {
    const current = findTable(editor.state.selection.$from);
    if (!current) return;
    const transaction = editor.state.tr;
    current.node.descendants((node, relative) => {
      if (!['tableCell', 'tableHeader'].includes(node.type.name)) return true;
      if (!node.attrs.colwidth) return false;
      transaction.setNodeMarkup(current.start + relative, undefined, {
        ...node.attrs,
        colwidth: null,
      });
      return false;
    });
    if (transaction.docChanged) editor.view.dispatch(transaction);
    editor.commands.focus();
  }

  const image = position?.image;
  const heightPx = Math.round(Number(heightCm) * pixelsPerCm);
  const widthPx = sizeTarget ? Math.round(heightPx * (sizeTarget.width / sizeTarget.height)) : 0;
  const validSize = heightPx >= 1 && heightPx <= 999 && widthPx >= 1 && widthPx <= 999;
  const groups: Action[][] = image
    ? [
        [
          {
            label: 'แทนที่รูปภาพ',
            icon: <RiImageLine size={18} />,
            run: () => setReplaceTarget(image),
          },
          {
            label: 'เลือกตราครุฑ',
            icon: <RiImageLine size={18} />,
            run: () => setPresetTarget({ image, mode: 'garuda' }),
          },
          {
            label: 'เลือกโลโก้',
            icon: <RiImageLine size={18} />,
            run: () => setPresetTarget({ image, mode: 'logo' }),
          },
          {
            label:
              image.width && image.height
                ? `ขนาดรูปภาพ · ${(image.width / pixelsPerCm).toFixed(2)} × ${(image.height / pixelsPerCm).toFixed(2)} ซม.`
                : 'ขนาดรูปภาพ',
            icon: <RiMenuLine size={18} />,
            disabled: !image.width || !image.height,
            run: () => {
              setSizeTarget(image);
              setHeightCm((image.height / pixelsPerCm).toFixed(2));
            },
          },
        ],
      ]
    : position
      ? [
          [
            {
              label: `แทรกแถวด้านบน${rowCountLabel}`,
              icon: <RiInsertRowTop size={18} />,
              run: () => insertRows('above'),
            },
            {
              label: `แทรกแถวด้านล่าง${rowCountLabel}`,
              icon: <RiInsertRowBottom size={18} />,
              run: () => insertRows('below'),
            },
            {
              label: 'แทรกคอลัมน์ทางซ้าย',
              icon: <RiInsertColumnLeft size={18} />,
              run: () => chain().addColumnBefore().run(),
            },
            {
              label: 'แทรกคอลัมน์ทางขวา',
              icon: <RiInsertColumnRight size={18} />,
              run: () => chain().addColumnAfter().run(),
            },
          ],
          [
            {
              label: 'ลบแถว',
              icon: <RiDeleteRow size={18} />,
              run: () => chain().deleteRow().run(),
            },
            {
              label: 'ลบคอลัมน์',
              icon: <RiDeleteColumn size={18} />,
              run: () => chain().deleteColumn().run(),
            },
            {
              label: 'ลบตาราง',
              icon: <RiDeleteBinLine size={18} />,
              run: () => chain().deleteTable().run(),
            },
          ],
          [
            {
              label: headerRow ? 'ยกเลิกแถวหัวตาราง' : 'ตั้งแถวแรกเป็นหัวตาราง',
              icon: <RiTableLine size={18} />,
              run: () => chain().toggleHeaderRow().run(),
            },
            {
              label: 'รวมเซลล์',
              icon: <RiMergeCellsHorizontal size={18} />,
              run: () => chain().mergeCells().run(),
              disabled: !editor.can().mergeCells(),
            },
            {
              label: 'แยกเซลล์',
              icon: <RiSplitCellsHorizontal size={18} />,
              run: () => chain().splitCell().run(),
              disabled: !editor.can().splitCell(),
            },
            {
              label: 'จัดคอลัมน์ให้กว้างเท่ากัน',
              icon: <RiLayoutColumnLine size={18} />,
              run: equalizeColumns,
            },
          ],
        ]
      : [];

  return (
    <>
      <Menu
        open={Boolean(position)}
        anchorReference="anchorPosition"
        anchorPosition={position ?? undefined}
        disableRestoreFocus
        onClose={() => {
          setPosition(null);
          editor.commands.focus();
        }}
        slotProps={{
          list: { 'aria-label': image ? 'คำสั่งรูปภาพ' : 'คำสั่งตาราง' },
          paper: { sx: { minWidth: 230 } },
        }}
      >
        {groups.flatMap((group, index) => [
          ...(index ? [<Divider key={`separator-${index}`} />] : []),
          ...group.map(({ label, icon, run, disabled }) => (
            <MenuItem
              key={label}
              disabled={disabled}
              onClick={() => {
                setPosition(null);
                run();
              }}
            >
              <ListItemIcon>{icon}</ListItemIcon>
              <ListItemText slotProps={{ primary: { sx: { fontWeight: 'fontWeightRegular' } } }}>
                {label}
              </ListItemText>
            </MenuItem>
          )),
        ])}
      </Menu>
      {replaceTarget && (
        <DocumentImageDialog
          editor={editor}
          replaceTarget={replaceTarget}
          onClose={() => setReplaceTarget(null)}
        />
      )}
      {presetTarget && (
        <PresetImageDialog
          editor={editor}
          target={presetTarget.image}
          mode={presetTarget.mode}
          schoolId={user?.school_id}
          onClose={() => setPresetTarget(null)}
        />
      )}
      {sizeTarget && (
        <Dialog open fullWidth maxWidth="xs" onClose={() => setSizeTarget(null)}>
          <DialogTitle>ขนาดรูปภาพ</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} py={2}>
              <TextField
                autoFocus
                fullWidth
                type="number"
                label="ความสูง (ซม.)"
                value={heightCm}
                onChange={(event) => setHeightCm(event.target.value)}
                error={Boolean(heightCm) && !validSize}
                helperText={heightCm && !validSize ? 'ขนาดนี้เกินช่วงที่เอกสารรองรับ' : undefined}
                slotProps={{ htmlInput: { min: 0.03, step: 0.01 } }}
              />
              <TextField
                fullWidth
                label="ความกว้าง (ซม.)"
                value={validSize ? (widthPx / pixelsPerCm).toFixed(2) : ''}
                helperText="คำนวณตามสัดส่วนของรูป"
                slotProps={{ input: { readOnly: true } }}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button type="button" onClick={() => setSizeTarget(null)}>
              ยกเลิก
            </Button>
            <Button
              type="button"
              variant="contained"
              disabled={!validSize}
              onClick={() => {
                if (editor.isDestroyed || !editor.isEditable || !validSize) return;
                const node = editor.state.doc.nodeAt(sizeTarget.position);
                if (node?.type.name === 'image' && node.attrs.src === sizeTarget.src) {
                  editor.view.dispatch(
                    editor.state.tr.setNodeMarkup(sizeTarget.position, undefined, {
                      ...node.attrs,
                      width: widthPx,
                      height: heightPx,
                    })
                  );
                }
                setSizeTarget(null);
              }}
            >
              ใช้ขนาดนี้
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
