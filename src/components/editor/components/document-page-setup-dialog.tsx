import type { EditorProps, DocumentPageSetup } from '../types';
import type { DocumentMargin, DocumentPaperSize } from 'src/lib/document-paper';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Radio from '@mui/material/Radio';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import FormLabel from '@mui/material/FormLabel';
import TextField from '@mui/material/TextField';
import RadioGroup from '@mui/material/RadioGroup';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';

import {
  DOCUMENT_PAPER_SIZES,
  DOCUMENT_MARGIN_OPTIONS,
  DOCUMENT_PAPER_SIZE_OPTIONS,
  resolveDocumentVerticalMargins,
  MAX_DOCUMENT_VERTICAL_MARGIN_CM,
  resolveDocumentHorizontalMargins,
  MAX_DOCUMENT_HORIZONTAL_MARGIN_CM,
} from 'src/lib/document-paper';

const MARGIN_LABELS = {
  template: 'ขอบตามแม่แบบ',
  narrow: 'ขอบแคบ · 1.27 ซม.',
  normal: 'ขอบปกติ · 2.54 ซม.',
  wide: 'ขอบกว้าง · 3.18 ซม.',
};

const MARGIN_FIELDS = [
  { key: 'top', label: 'ด้านบน', max: MAX_DOCUMENT_VERTICAL_MARGIN_CM },
  { key: 'bottom', label: 'ด้านล่าง', max: MAX_DOCUMENT_VERTICAL_MARGIN_CM },
  { key: 'left', label: 'ด้านซ้าย', max: MAX_DOCUMENT_HORIZONTAL_MARGIN_CM },
  { key: 'right', label: 'ด้านขวา', max: MAX_DOCUMENT_HORIZONTAL_MARGIN_CM },
] as const;

function marginInputs(
  preset: DocumentMargin,
  vertical?: DocumentPageSetup['verticalMargins'],
  horizontal?: DocumentPageSetup['horizontalMargins']
) {
  const { top, bottom } = resolveDocumentVerticalMargins(preset, vertical);
  const { left, right } = resolveDocumentHorizontalMargins(preset, horizontal);
  return { top: String(top), bottom: String(bottom), left: String(left), right: String(right) };
}

export function DocumentPageSetupDialog({
  page,
  onClose,
}: {
  page: NonNullable<EditorProps['documentPage']>;
  onClose: () => void;
}) {
  const [orientation, setOrientation] = useState<DocumentPageSetup['orientation']>(
    page.landscape ? 'landscape' : 'portrait'
  );
  const [size, setSize] = useState<DocumentPaperSize>(page.size ?? 'A4');
  const [color, setColor] = useState(page.color ?? '#ffffff');
  const [preset, setPreset] = useState<DocumentMargin>(page.margin);
  const [custom, setCustom] = useState({
    vertical: Boolean(page.verticalMargins),
    horizontal: Boolean(page.horizontalMargins),
  });
  const [margins, setMargins] = useState(() =>
    marginInputs(page.margin, page.verticalMargins, page.horizontalMargins)
  );
  const isCustom = custom.vertical || custom.horizontal;
  const isInvalid = ({ key, max }: (typeof MARGIN_FIELDS)[number]) =>
    margins[key].trim() === '' ||
    !Number.isFinite(Number(margins[key])) ||
    Number(margins[key]) < 0 ||
    Number(margins[key]) > max;

  function selectPreset(next: DocumentMargin) {
    setPreset(next);
    setCustom({ vertical: false, horizontal: false });
    setMargins(marginInputs(next));
  }

  function reset() {
    setOrientation('portrait');
    setSize('A4');
    setColor('#ffffff');
    selectPreset('normal');
  }

  function apply() {
    if (MARGIN_FIELDS.some(isInvalid)) return;
    page.onPageSetup({
      orientation,
      size,
      color,
      margin: preset,
      verticalMargins: custom.vertical
        ? { top: Number(margins.top), bottom: Number(margins.bottom) }
        : undefined,
      horizontalMargins: custom.horizontal
        ? { left: Number(margins.left), right: Number(margins.right) }
        : undefined,
    });
    onClose();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="document-page-setup-title"
    >
      <DialogTitle id="document-page-setup-title">การตั้งค่าหน้ากระดาษ</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <FormControl component="fieldset">
            <FormLabel component="legend">แนวกระดาษ</FormLabel>
            <RadioGroup
              row
              value={orientation}
              onChange={(_, value) =>
                setOrientation(value === 'landscape' ? 'landscape' : 'portrait')
              }
            >
              <FormControlLabel value="portrait" control={<Radio />} label="แนวตั้ง" />
              <FormControlLabel value="landscape" control={<Radio />} label="แนวนอน" />
            </RadioGroup>
          </FormControl>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              select
              fullWidth
              label="ขนาดกระดาษ"
              value={size}
              onChange={(event) => {
                const next = DOCUMENT_PAPER_SIZE_OPTIONS.find(
                  (option) => option === event.target.value
                );
                if (next) setSize(next);
              }}
            >
              {DOCUMENT_PAPER_SIZE_OPTIONS.map((option) => {
                const paper = DOCUMENT_PAPER_SIZES[option];
                return (
                  <MenuItem value={option} key={option}>
                    {option} · {paper.width} × {paper.height} ซม.
                  </MenuItem>
                );
              })}
            </TextField>
            <TextField
              type="color"
              label="สีกระดาษ"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: { xs: '100%', sm: 112 }, flexShrink: 0 }}
            />
          </Stack>
          <TextField
            select
            label="รูปแบบขอบกระดาษ"
            value={isCustom ? 'custom' : preset}
            onChange={(event) => {
              const next = DOCUMENT_MARGIN_OPTIONS.find((option) => option === event.target.value);
              if (!next) return;
              selectPreset(next);
            }}
          >
            {isCustom && (
              <MenuItem value="custom" disabled>
                กำหนดเอง
              </MenuItem>
            )}
            {DOCUMENT_MARGIN_OPTIONS.map((option) => (
              <MenuItem key={option} value={option}>
                {MARGIN_LABELS[option]}
              </MenuItem>
            ))}
          </TextField>
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
              ระยะขอบ (ซม.)
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gap: 1.5,
                gridTemplateColumns: {
                  xs: 'repeat(2, minmax(0, 1fr))',
                  sm: 'repeat(4, minmax(0, 1fr))',
                },
              }}
            >
              {MARGIN_FIELDS.map((field) => (
                <TextField
                  key={field.key}
                  type="number"
                  size="small"
                  label={field.label}
                  value={margins[field.key]}
                  error={isInvalid(field)}
                  helperText={isInvalid(field) ? `0–${field.max} ซม.` : undefined}
                  slotProps={{ htmlInput: { min: 0, max: field.max, step: 'any' } }}
                  onChange={(event) => {
                    const axis =
                      field.key === 'top' || field.key === 'bottom' ? 'vertical' : 'horizontal';
                    setCustom((current) => ({ ...current, [axis]: true }));
                    setMargins((current) => ({ ...current, [field.key]: event.target.value }));
                  }}
                />
              ))}
            </Box>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={reset} sx={{ mr: 'auto' }}>
          รีเซ็ต
        </Button>
        <Button onClick={onClose}>ยกเลิก</Button>
        <Button variant="contained" disabled={MARGIN_FIELDS.some(isInvalid)} onClick={apply}>
          ตกลง
        </Button>
      </DialogActions>
    </Dialog>
  );
}
