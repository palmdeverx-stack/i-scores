import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { BackButton } from 'src/components/back-button/back-button';

export function RegistrationPage({
  title,
  backPath,
  backLabel = 'กลับหน้ารายการ',
  description,
  titleAction,
  actions,
  children,
}: {
  title?: string;
  backPath: string;
  backLabel?: string;
  description?: string;
  titleAction?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, flex: '1 1 0', minWidth: 0 }}>
          <BackButton href={backPath} label={backLabel} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography
                component="h1"
                variant="h3"
                color={title?.trim() ? 'text.primary' : 'text.disabled'}
                noWrap
                title={title?.trim() || undefined}
                sx={{ minWidth: 0 }}
              >
                {title?.trim() || 'ไม่มีชื่อเอกสาร'}
              </Typography>
              {titleAction}
            </Box>
            {description && (
              <Typography color="text.secondary" noWrap title={description} sx={{ mt: 0.5 }}>
                {description}
              </Typography>
            )}
          </Box>
        </Box>
        {actions && (
          <Box
            sx={{
              display: 'flex',
              width: { xs: 1, md: 'auto' },
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: 1,
            }}
          >
            {actions}
          </Box>
        )}
      </Box>
      {children}
    </>
  );
}

export function RegistrationSections({
  children,
  withSidebar = false,
}: {
  children: ReactNode;
  withSidebar?: boolean;
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        alignItems: 'start',
        gap: 3,
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          lg: withSidebar ? 'minmax(0, 1fr) minmax(280px, 340px)' : 'repeat(2, minmax(0, 1fr))',
        },
      }}
    >
      {children}
    </Box>
  );
}

export function RegistrationSection({
  title,
  disabled,
  fullWidth,
  compact = false,
  children,
}: {
  title: string;
  disabled: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <Card variant="outlined" sx={{ minWidth: 0, gridColumn: fullWidth ? '1 / -1' : undefined }}>
      <CardHeader
        title={title}
        slotProps={{ title: { component: 'h2', variant: 'h6' } }}
        sx={compact ? { p: 2 } : undefined}
      />
      <CardContent sx={compact ? { p: 2, pt: 0, '&:last-child': { pb: 2 } } : undefined}>
        <Box
          component="fieldset"
          disabled={disabled}
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
            border: 0,
            p: 0,
            m: 0,
            minWidth: 0,
          }}
        >
          {children}
        </Box>
      </CardContent>
    </Card>
  );
}

export function RegistrationPreview({
  label,
  emptyMessage,
  children,
}: {
  label: string;
  emptyMessage?: string;
  children?: ReactNode;
}) {
  return (
    <Card
      variant="outlined"
      sx={{
        minWidth: 0,
        px: { xs: 1.5, sm: 2 },
        pt: { xs: 1.5, sm: 2 },
        pb: 4,
        bgcolor: 'background.neutral',
      }}
    >
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          A4 · {label}
        </Typography>
        {children || (
          <Box
            sx={{
              width: 1,
              maxWidth: '210mm',
              aspectRatio: '210 / 297',
              mx: 'auto',
              display: 'grid',
              placeItems: 'center',
              px: 2,
              bgcolor: 'common.white',
              boxShadow: '0 4px 18px rgba(0,0,0,0.06)',
            }}
          >
            <Typography variant="body2" color="text.secondary" align="center">
              {emptyMessage}
            </Typography>
          </Box>
        )}
      </Stack>
    </Card>
  );
}
