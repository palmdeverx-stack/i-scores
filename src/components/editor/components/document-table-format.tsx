import type { Editor } from '@tiptap/react';

import { useId, useState } from 'react';
import { useEditorState } from '@tiptap/react';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';

import { DOCUMENT_TABLE_BORDER_WIDTHS, DOCUMENT_TABLE_BORDER_STYLES } from 'src/lib/document-table';

import {
  RiMenuLine,
  RiAlignTop,
  RiPaintFill,
  RiSeparator,
  RiPencilLine,
  RiAlignBottom,
  RiArrowDownSLine,
  RiAlignVertically,
} from 'src/components/remix-icon';

import { DocumentColorPalette } from './document-text-colors';

const COLOR_CONTROLS = [
  { name: 'cellFill', label: 'สีพื้นเซลล์', Icon: RiPaintFill },
  { name: 'cellBorderColor', label: 'สีเส้นขอบ', Icon: RiPencilLine },
] as const;

const STROKE_LABELS = { solid: 'เส้นทึบ', dashed: 'เส้นประ', dotted: 'เส้นจุด' };
const VERTICAL_ALIGNMENTS = [
  { value: 'top', label: 'จัดชิดบน', Icon: RiAlignTop },
  { value: 'middle', label: 'จัดกึ่งกลางแนวตั้ง', Icon: RiAlignVertically },
  { value: 'bottom', label: 'จัดชิดล่าง', Icon: RiAlignBottom },
] as const;
const CONTROLS = [
  { name: 'cellBorderWidth', label: 'ความหนาเส้นขอบ', Icon: RiMenuLine },
  { name: 'cellBorderStyle', label: 'รูปแบบเส้นขอบ', Icon: RiSeparator },
] as const;

export function DocumentTableFormat({ editor }: { editor: Editor }) {
  const id = useId();
  const [menu, setMenu] = useState<{
    name: (typeof CONTROLS)[number]['name'];
    anchor: HTMLElement;
  } | null>(null);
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
        cellVerticalAlign: String(attrs.cellVerticalAlign ?? 'top'),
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
        : [];
  const label = CONTROLS.find((control) => control.name === menu?.name)?.label;

  return (
    <Box sx={{ display: 'flex', gap: 0.25 }}>
      <Box role="group" aria-label="จัดแนวตั้งในเซลล์" sx={{ display: 'flex' }}>
        {VERTICAL_ALIGNMENTS.map(({ value, label: alignmentLabel, Icon }) => (
          <Tooltip key={value} title={alignmentLabel}>
            <IconButton
              type="button"
              size="small"
              aria-label={alignmentLabel}
              aria-pressed={current.cellVerticalAlign === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() =>
                editor.chain().focus().setCellAttribute('cellVerticalAlign', value).run()
              }
              sx={{
                borderRadius: 0.75,
                '&[aria-pressed="true"]': { bgcolor: 'action.selected' },
              }}
            >
              <Icon size={17} />
            </IconButton>
          </Tooltip>
        ))}
      </Box>
      {COLOR_CONTROLS.map(({ name, label: colorLabel, Icon }) => (
        <DocumentColorPalette
          key={name}
          label={colorLabel}
          icon={<Icon size={17} />}
          defaultColor={null}
          value={current[name]}
          onChange={(color) => editor.chain().focus().setCellAttribute(name, color).run()}
        />
      ))}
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
                editor.chain().focus().setCellAttribute(menu.name, value).run();
                setMenu(null);
              }}
            >
              <ListItemIcon>
                <Box
                  sx={{
                    width: 18,
                    borderTopWidth: menu.name === 'cellBorderWidth' ? `${value}px` : '2px',
                    borderTopStyle: menu.name === 'cellBorderStyle' ? value : 'solid',
                    borderColor: 'text.primary',
                  }}
                />
              </ListItemIcon>
              {optionLabel}
            </MenuItem>
          ))}
      </Menu>
    </Box>
  );
}
