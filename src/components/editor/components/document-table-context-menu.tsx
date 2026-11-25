import type { ReactNode } from 'react';
import type { Editor } from '@tiptap/react';

import { useState, useEffect } from 'react';
import { Selection } from '@tiptap/pm/state';
import { findTable, CellSelection } from '@tiptap/pm/tables';

import Menu from '@mui/material/Menu';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';

import {
  RiTableLine,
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

type Action = { label: string; icon: ReactNode; run: () => void; disabled?: boolean };

export function DocumentTableContextMenu({ editor }: { editor: Editor }) {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const view = editor.view;

  useEffect(() => {
    if (editor.isDestroyed) return undefined;
    const dom = view.dom;
    const open = (event: MouseEvent) => {
      const target = event.target;
      if (!editor.isEditable || !(target instanceof Element)) return;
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
    return () => dom.removeEventListener('contextmenu', open);
  }, [editor, view]);

  const table = position && findTable(editor.state.selection.$from);
  const headerRow =
    table?.node.firstChild?.childCount &&
    Array.from({ length: table.node.firstChild.childCount }, (_, index) =>
      table.node.firstChild!.child(index)
    ).every((cell) => cell.type.name === 'tableHeader');
  const chain = () => editor.chain().focus();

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

  const groups: Action[][] = position
    ? [
        [
          {
            label: 'แทรกแถวด้านบน',
            icon: <RiInsertRowTop size={18} />,
            run: () => chain().addRowBefore().run(),
          },
          {
            label: 'แทรกแถวด้านล่าง',
            icon: <RiInsertRowBottom size={18} />,
            run: () => chain().addRowAfter().run(),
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
          { label: 'ลบแถว', icon: <RiDeleteRow size={18} />, run: () => chain().deleteRow().run() },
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
    <Menu
      open={Boolean(position)}
      anchorReference="anchorPosition"
      anchorPosition={position ?? undefined}
      disableRestoreFocus
      onClose={() => {
        setPosition(null);
        editor.commands.focus();
      }}
      slotProps={{ list: { 'aria-label': 'คำสั่งตาราง' }, paper: { sx: { minWidth: 230 } } }}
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
            <ListItemText>{label}</ListItemText>
          </MenuItem>
        )),
      ])}
    </Menu>
  );
}
