import type { IncomingReceiptStampPosition } from '../incoming-registration-schema';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import {
  formatIncomingReceiptDate,
  DEFAULT_RECEIPT_STAMP_POSITION,
} from '../incoming-registration-schema';

export function ReceiptStampCard({
  schoolName,
  registrationNumber,
  receivedDate,
  receivedTime,
  color,
  position,
  disabled,
  hint,
  onChange,
}: {
  schoolName: string;
  registrationNumber: string;
  receivedDate: string;
  receivedTime: string;
  color: string;
  position?: IncomingReceiptStampPosition | null;
  disabled?: boolean;
  hint?: string;
  onChange?: (position: IncomingReceiptStampPosition | null, color?: string) => void;
}) {
  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Typography component="h2" variant="h6">
          ปั๊มตรารับเข้า
        </Typography>
        <Box
          sx={{
            border: '2px solid',
            borderColor: 'currentColor',
            color,
            bgcolor: 'background.paper',
            p: 1.5,
            display: 'grid',
            gap: 0.75,
            overflowWrap: 'anywhere',
          }}
        >
          <Typography variant="subtitle2" align="center" sx={{ mb: 0.5 }}>
            {schoolName}
          </Typography>
          {[
            ['รับเลขที่', registrationNumber],
            ['วันที่', receivedDate ? formatIncomingReceiptDate(receivedDate) : undefined],
            ['เวลา', receivedTime],
          ].map(([label, value]) => (
            <Box key={label} sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
              <Typography variant="body2" sx={{ flexShrink: 0 }}>
                {label}
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  flex: 1,
                  minWidth: 0,
                  fontWeight: 'fontWeightBold',
                  borderBottom: '1px dotted',
                }}
              >
                {value || '—'}
              </Typography>
            </Box>
          ))}
        </Box>
        {onChange && (
          <Stack
            direction="row"
            useFlexGap
            sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'stretch' }}
          >
            {position && (
              <Box
                component="label"
                sx={{
                  display: 'inline-flex',
                  position: 'relative',
                  alignItems: 'center',
                  gap: 1,
                  px: 1.25,
                  py: 0.75,
                  minHeight: 40,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  '&:focus-within': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                  },
                }}
              >
                <Box
                  component="span"
                  aria-hidden
                  sx={{
                    width: 20,
                    height: 20,
                    flexShrink: 0,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 0.5,
                    bgcolor: color,
                  }}
                />
                <Typography component="span" variant="body2" color="text.secondary">
                  สีตรารับเข้า
                </Typography>
                <Box
                  component="input"
                  type="color"
                  value={color}
                  disabled={disabled}
                  onChange={(event) => onChange(position, event.target.value)}
                  sx={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0,
                    cursor: 'pointer',
                  }}
                />
              </Box>
            )}
            <Button
              type="button"
              color={position ? 'inherit' : 'primary'}
              variant={position ? 'outlined' : 'contained'}
              disabled={disabled}
              onClick={() => onChange(position ? null : DEFAULT_RECEIPT_STAMP_POSITION)}
              sx={{ flex: position ? '1 0 auto' : 1 }}
            >
              {position ? 'เอาตราออก' : 'ประทับลงเอกสาร'}
            </Button>
          </Stack>
        )}
        {hint && (
          <Typography variant="caption" color="text.secondary" role="status">
            {hint}
          </Typography>
        )}
      </Stack>
    </Card>
  );
}
