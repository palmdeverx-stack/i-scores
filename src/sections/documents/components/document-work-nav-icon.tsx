'use client';

import Badge from '@mui/material/Badge';

import { RiTaskLine } from 'src/components/remix-icon';

import { useDocumentWorkCounts } from '../use-document-work-counts';

export function DocumentWorkNavIcon() {
  const { data } = useDocumentWorkCounts();
  const pending = data?.pending ?? 0;

  return (
    <Badge
      color="error"
      badgeContent={pending}
      aria-label={pending > 0 ? `ต้องทำ ${pending} งาน` : undefined}
      sx={{ '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16, px: 0.5 } }}
    >
      <RiTaskLine />
    </Badge>
  );
}
