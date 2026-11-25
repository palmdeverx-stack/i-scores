import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import CardHeader from '@mui/material/CardHeader';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { RouterLink } from 'src/routes/components';

import { RiArrowLeftLine } from 'src/components/remix-icon';

export function RegistrationPage({
  title,
  backPath,
  children,
}: {
  title: string;
  backPath: string;
  children: ReactNode;
}) {
  return (
    <>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 3 }}>
        <Tooltip title="กลับหน้ารายการ">
          <IconButton
            component={RouterLink}
            href={backPath}
            aria-label="กลับหน้ารายการ"
            sx={{ border: 1, borderColor: 'divider' }}
          >
            <RiArrowLeftLine size={22} />
          </IconButton>
        </Tooltip>
        <Typography component="h1" variant="h3">
          {title}
        </Typography>
      </Box>
      {children}
    </>
  );
}

export function RegistrationSections({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' },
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
  children,
}: {
  title: string;
  disabled: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}) {
  return (
    <Card variant="outlined" sx={{ minWidth: 0, gridColumn: fullWidth ? '1 / -1' : undefined }}>
      <CardHeader title={title} slotProps={{ title: { component: 'h2', variant: 'h6' } }} />
      <CardContent>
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

export function RegistrationActions({
  backPath,
  label,
  saving,
  disabled,
}: {
  backPath: string;
  label: string;
  saving: boolean;
  disabled?: boolean;
}) {
  return (
    <Card
      variant="outlined"
      sx={{
        p: 2,
        position: 'sticky',
        bottom: 16,
        zIndex: 5,
        boxShadow: (theme) => theme.vars.customShadows.z8,
      }}
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 1 }}>
        <Button component={RouterLink} href={backPath} color="inherit" disabled={saving}>
          ยกเลิก
        </Button>
        <Button type="submit" variant="contained" loading={saving} disabled={disabled}>
          {label}
        </Button>
      </Box>
    </Card>
  );
}
