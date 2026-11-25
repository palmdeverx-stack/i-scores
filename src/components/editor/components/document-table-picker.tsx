import { useState } from 'react';

import Box from '@mui/material/Box';
import Popover from '@mui/material/Popover';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';

const ROWS = 8;
const COLUMNS = 10;

export function DocumentTablePicker({
  anchor,
  onClose,
  onSelect,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  onSelect: (rows: number, columns: number) => void;
}) {
  const [selected, setSelected] = useState({ row: 1, column: 1 });
  const [focus, setFocus] = useState({ row: 1, column: 1 });

  return (
    <Popover
      open={Boolean(anchor)}
      anchorEl={anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{ paper: { sx: { p: 1.5, ml: 0.5, maxWidth: 'calc(100vw - 32px)' } } }}
    >
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        แทรกตาราง
      </Typography>
      <Box
        role="group"
        aria-label="เลือกจำนวนแถวและคอลัมน์"
        onKeyDown={(event) => {
          const direction = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
          }[event.key];
          if (!direction) return;
          event.preventDefault();
          const row = Math.min(ROWS, Math.max(1, focus.row + direction[0]));
          const column = Math.min(COLUMNS, Math.max(1, focus.column + direction[1]));
          event.currentTarget
            .querySelector<HTMLButtonElement>(`[data-cell="${row}-${column}"]`)
            ?.focus();
        }}
        sx={{ display: 'grid', gridTemplateColumns: `repeat(${COLUMNS}, 18px)`, gap: 0.5 }}
      >
        {Array.from({ length: ROWS * COLUMNS }, (_, index) => {
          const row = Math.floor(index / COLUMNS) + 1;
          const column = (index % COLUMNS) + 1;
          const highlighted = row <= selected.row && column <= selected.column;
          return (
            <ButtonBase
              key={index}
              type="button"
              autoFocus={index === 0}
              data-cell={`${row}-${column}`}
              aria-label={`${column} คอลัมน์ ${row} แถว`}
              tabIndex={row === focus.row && column === focus.column ? 0 : -1}
              onPointerEnter={() => setSelected({ row, column })}
              onFocus={() => {
                setFocus({ row, column });
                setSelected({ row, column });
              }}
              onClick={() => onSelect(row, column)}
              sx={{
                width: 18,
                height: 18,
                border: 1,
                borderColor: highlighted ? 'primary.main' : 'divider',
                bgcolor: highlighted ? 'primary.lighter' : 'background.paper',
                '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
              }}
            />
          );
        })}
      </Box>
      <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', mt: 1 }}>
        {selected.column} × {selected.row}
      </Typography>
    </Popover>
  );
}
