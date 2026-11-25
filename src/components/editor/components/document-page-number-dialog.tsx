import type { DocumentPageNumber } from 'src/lib/document-paper';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Radio from '@mui/material/Radio';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import RadioGroup from '@mui/material/RadioGroup';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';

export function DocumentPageNumberDialog({
  value,
  enabled,
  onApply,
  onRemove,
  onClose,
}: {
  value: DocumentPageNumber;
  enabled: boolean;
  onApply: (value: DocumentPageNumber) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [position, setPosition] = useState(value.position);
  const [showFirstPage, setShowFirstPage] = useState(value.showFirstPage);
  const [start, setStart] = useState(String(value.start));
  const startNumber = Number(start);
  const validStart = /^\d+$/.test(start) && Number.isSafeInteger(startNumber);

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby="document-page-number-title"
    >
      <DialogTitle id="document-page-number-title">หมายเลขหน้า</DialogTitle>
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (validStart) onApply({ position, showFirstPage, start: startNumber });
        }}
      >
        <DialogContent sx={{ display: 'grid', gap: 2 }}>
          <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
            <Box component="legend" sx={{ typography: 'subtitle2' }}>
              ตำแหน่ง
            </Box>
            <RadioGroup
              value={position}
              onChange={(_, next) => setPosition(next === 'footer' ? 'footer' : 'header')}
            >
              <FormControlLabel value="header" control={<Radio />} label="ส่วนหัว" />
              <FormControlLabel value="footer" control={<Radio />} label="ส่วนท้าย" />
            </RadioGroup>
            <FormControlLabel
              control={
                <Checkbox
                  checked={showFirstPage}
                  onChange={(_, checked) => setShowFirstPage(checked)}
                />
              }
              label="แสดงในหน้าแรก"
            />
          </Box>
          <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
            <Box component="legend" sx={{ typography: 'subtitle2', mb: 1 }}>
              ลำดับตัวเลข
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <FormControlLabel control={<Radio checked readOnly />} label="เริ่มที่" />
              <TextField
                type="number"
                size="small"
                value={start}
                onChange={(event) => setStart(event.target.value)}
                error={!validStart}
                slotProps={{ htmlInput: { min: 0, step: 1, 'aria-label': 'เลขหน้าเริ่มต้น' } }}
                sx={{ width: 100 }}
              />
            </Box>
            <FormControlLabel disabled control={<Radio />} label="ต่อจากส่วนก่อนหน้า" />
          </Box>
        </DialogContent>
        <DialogActions>
          {enabled && (
            <Button color="error" sx={{ mr: 'auto' }} onClick={onRemove}>
              นำเลขหน้าออก
            </Button>
          )}
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button variant="contained" type="submit" disabled={!validStart}>
            ใช้
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
