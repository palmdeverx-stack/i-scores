import type { Editor } from '@tiptap/react';
import type { DocumentTableCellFormat } from 'src/lib/document-table';

import { useId, useState } from 'react';
import { useEditorState } from '@tiptap/react';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';

import { DOCUMENT_TABLE_BORDER_WIDTHS, DOCUMENT_TABLE_BORDER_STYLES } from 'src/lib/document-table';

import {
  RiMenuLine,
  RiPaintFill,
  RiSeparator,
  RiPencilLine,
  RiArrowDownSLine,
} from 'src/components/remix-icon';

const COLORS = [
  { value: '', label: 'ตามธีม' },
  { value: '#ffffff', label: 'ขาว' },
  { value: '#111111', label: 'ดำ' },
  { value: '#dbeafe', label: 'ฟ้าอ่อน' },
  { value: '#dcfce7', label: 'เขียวอ่อน' },
  { value: '#fef3c7', label: 'เหลืองอ่อน' },
  { value: '#fee2e2', label: 'แดงอ่อน' },
  { value: '#e5e7eb', label: 'เทาอ่อน' },
  { value: '#2563eb', label: 'น้ำเงิน' },
];

const STROKE_LABELS = { solid: 'เส้นทึบ', dashed: 'เส้นประ', dotted: 'เส้นจุด' };
const CONTROLS = [
  { name: 'cellFill', label: 'สีพื้นเซลล์', Icon: RiPaintFill },
  { name: 'cellBorderColor', label: 'สีเส้นขอบ', Icon: RiPencilLine },
  { name: 'cellBorderWidth', label: 'ความหนาเส้นขอบ', Icon: RiMenuLine },
  { name: 'cellBorderStyle', label: 'รูปแบบเส้นขอบ', Icon: RiSeparator },
] as const;

export function DocumentTableFormat({ editor }: { editor: Editor }) {
  const id = useId();
  const [menu, setMenu] = useState<{ name: DocumentTableCellFormat; anchor: HTMLElement } | null>(
    null
  );
  const current = useEditorState({
    editor,
    selector: ({ editor: active }) => {
      const attrs = active.getAttributes(
        active.isActive('tableHeader') ? 'tableHeader' : 'tableCell'
      );
      return {
        cellFill: String(attrs.cellFill ?? ''),
        cellBorderColor: String(attrs.cellBorderColor ?? ''),
        cellBorderWidth: Number(attrs.cellBorderWidth ?? 1),
        cellBorderStyle: String(attrs.cellBorderStyle ?? 'solid'),
      };
    },
  });
  const options =
    menu?.name === 'cellBorderWidth'
      ? DOCUMENT_TABLE_BORDER_WIDTHS.map((value) => ({
          value,
          label: value ? `${value} px` : 'ไม่มีเส้นขอบ',
        }))
      : menu?.name === 'cellBorderStyle'
        ? DOCUMENT_TABLE_BORDER_STYLES.map((value) => ({ value, label: STROKE_LABELS[value] }))
        : COLORS;
  const label = CONTROLS.find((control) => control.name === menu?.name)?.label;

  return (
    <Box sx={{ display: 'flex', gap: 0.25 }}>
      {CONTROLS.map(({ name, label: controlLabel, Icon }) => (
        <Tooltip key={name} title={menu ? '' : controlLabel} placement="top" disableInteractive>
          <Button
            type="button"
            size="small"
            color="inherit"
            aria-label={controlLabel}
            aria-haspopup="menu"
            aria-expanded={menu?.name === name}
            aria-controls={menu?.name === name ? id : undefined}
            onClick={(event) => setMenu({ name, anchor: event.currentTarget })}
            sx={{ minWidth: 0, height: 28, px: 0.5, gap: 0.25 }}
          >
            <Icon size={17} />
            <RiArrowDownSLine size={13} />
          </Button>
        </Tooltip>
      ))}
      <Menu
        open={Boolean(menu)}
        anchorEl={menu?.anchor}
        disableRestoreFocus
        onClose={() => {
          menu?.anchor.focus();
          setMenu(null);
        }}
        slotProps={{ list: { id, 'aria-label': label } }}
      >
        {menu &&
          options.map(({ value, label: optionLabel }) => (
            <MenuItem
              key={value}
              selected={current[menu.name] === value}
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .setCellAttribute(menu.name, value === '' ? null : value)
                  .run();
                setMenu(null);
              }}
            >
              <ListItemIcon>
                {menu.name === 'cellFill' || menu.name === 'cellBorderColor' ? (
                  <Box
                    sx={{
                      width: 16,
                      height: 16,
                      border: 1,
                      borderColor: 'divider',
                      bgcolor: value || 'transparent',
                    }}
                  />
                ) : (
                  <Box
                    sx={{
                      width: 18,
                      borderTopWidth: menu.name === 'cellBorderWidth' ? `${value}px` : '2px',
                      borderTopStyle: menu.name === 'cellBorderStyle' ? value : 'solid',
                      borderColor: 'text.primary',
                    }}
                  />
                )}
              </ListItemIcon>
              {optionLabel}
            </MenuItem>
          ))}
      </Menu>
    </Box>
  );
}
