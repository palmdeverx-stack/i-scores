import Box from '@mui/material/Box';

import { BackButton } from '../back-button/back-button';

type BackLinkProps = {
  href: string;
  label?: string;
};

export function BackLink({ href, label }: BackLinkProps) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      <BackButton href={href} label="กลับหน้าก่อนหน้า" />
      {label}
    </Box>
  );
}
