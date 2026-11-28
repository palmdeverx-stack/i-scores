'use client';

import type { IconButtonProps } from '@mui/material/IconButton';

import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';

import { RouterLink } from 'src/routes/components';

import { RiArrowLeftLine } from 'src/components/remix-icon';

type BackButtonProps = Pick<IconButtonProps, 'disabled' | 'sx'> & {
  label: string;
} & (
    | { href: string; onClick?: never }
    | { href?: never; onClick: NonNullable<IconButtonProps['onClick']> }
  );

export function BackButton({ href, label, onClick, disabled, sx }: BackButtonProps) {
  const props = {
    'aria-label': label,
    disabled,
    sx: [
      { border: 1, borderColor: 'divider', color: 'text.secondary', flexShrink: 0 },
      ...(Array.isArray(sx) ? sx : [sx]),
    ],
    children: <RiArrowLeftLine size={22} aria-hidden />,
  } satisfies IconButtonProps;

  return (
    <Tooltip title={disabled ? '' : label}>
      {href !== undefined ? (
        <IconButton {...props} component={RouterLink} href={href} />
      ) : (
        <IconButton {...props} type="button" onClick={onClick} />
      )}
    </Tooltip>
  );
}
