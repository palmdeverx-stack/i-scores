import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';

import { BackButton } from 'src/components/back-button/back-button';

export function DocumentEditorHeading({
  backPath,
  backLabel,
  action,
  title,
  description,
  onTitleClick,
  titleDisabled,
  loading = false,
}: {
  backPath: string;
  backLabel: string;
  action?: ReactNode;
  title?: string;
  description?: string;
  onTitleClick?: () => void;
  titleDisabled?: boolean;
  loading?: boolean;
}) {
  return (
    <Box
      sx={{
        minWidth: 0,
        display: 'grid',
        alignItems: 'center',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        gap: 1,
      }}
    >
      <BackButton href={backPath} label={backLabel} />
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography
          component="h1"
          variant="h3"
          color={title?.trim() ? 'text.primary' : 'text.disabled'}
          sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
        >
          {onTitleClick ? (
            <ButtonBase
              type="button"
              aria-haspopup="dialog"
              disabled={titleDisabled}
              onClick={onTitleClick}
              sx={{
                display: 'inline',
                font: 'inherit',
                color: 'inherit',
                textAlign: 'start',
                overflowWrap: 'inherit',
                '&.Mui-focusVisible': { bgcolor: 'action.focus' },
              }}
            >
              {title?.trim() || 'ไม่มีชื่อเอกสาร'}
            </ButtonBase>
          ) : (
            title?.trim() || (loading ? 'กำลังโหลดเอกสาร…' : 'ไม่มีชื่อเอกสาร')
          )}
        </Typography>
        {action}
      </Box>
      <Typography
        color={description?.trim() ? 'text.secondary' : 'text.disabled'}
        noWrap
        title={description?.trim() || undefined}
        sx={{ gridColumn: 2, minWidth: 0 }}
      >
        {description?.trim() || 'รายละเอียดเอกสาร'}
      </Typography>
    </Box>
  );
}
