import type { ReactNode } from 'react';
import type { UserDocument, UserDocumentStatus } from '../document-actions';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Link from '@mui/material/Link';
import Avatar from '@mui/material/Avatar';

import { RouterLink } from 'src/routes/components';

import { RemixIcon } from 'src/components/remix-icon';

import { getLatestDocumentDecisions, getDocumentForwardingStatus, DOCUMENT_WORKFLOW_REJECTED_LABEL } from '../document-workflow-decisions';

export const DOCUMENT_CARD_STATUS: Record<
  UserDocumentStatus,
  { label: string; color: 'default' | 'info' | 'success' | 'warning' }
> = {
  reserved: { label: 'จองเลขแล้ว', color: 'info' },
  draft: { label: 'ฉบับร่าง', color: 'warning' },
  submitted: { label: 'ส่งดำเนินการแล้ว', color: 'info' },
  ready: { label: 'พร้อมใช้งาน', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'default' },
};

export function getDocumentCardStatus(
  document: Pick<UserDocument, 'status' | 'archive_location' | 'incoming_registration' |
    'returned_reviews' | 'workflow_rejected' | 'workflow' | 'forwarding_status'>
) {
  if (document.archive_location) return { label: 'จัดเก็บแล้ว', color: 'success' } as const;
  if (document.incoming_registration?.returnedToOriginAt) {
    return { label: 'ส่งคืนต้นทาง', color: 'error' } as const;
  }
  if (document.status === 'submitted' && document.incoming_registration && document.returned_reviews?.length) {
    return { label: 'ไม่รับพิจารณา', color: 'error' } as const;
  }
  const rejected = document.workflow_rejected ??
    getLatestDocumentDecisions([...(document.workflow ?? [])].reverse()).some(({ result }) => result === 'rejected');
  if (document.status === 'submitted' && rejected) {
    return { label: DOCUMENT_WORKFLOW_REJECTED_LABEL, color: 'error' } as const;
  }
  if (document.status === 'ready') {
    const forwarding = document.forwarding_status ?? getDocumentForwardingStatus(document.workflow ?? []);
    if (forwarding === 'completed') return { label: 'เสร็จสิ้น', color: 'success' } as const;
    if (forwarding === 'pending') return { label: 'รอผลการส่งต่อ', color: 'info' } as const;
  }
  return DOCUMENT_CARD_STATUS[document.status];
}

export const documentCardMenuButtonSx = {
  flexShrink: 0,
  width: 40,
  height: 40,
  color: 'primary.dark',
  bgcolor: 'primary.lighter',
} as const;

export function DocumentListCard({
  title,
  href,
  onOpen,
  logoUrl,
  logoAlt = 'โลโก้โรงเรียน',
  badge,
  children,
  footer,
  actions,
}: {
  title: string;
  logoUrl?: string | null;
  logoAlt?: string;
  badge: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  actions: ReactNode;
} & ({ href: string; onOpen?: never } | { href?: never; onOpen: () => void })) {
  return (
    <Card variant="outlined" sx={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ pt: 1.5, px: 1.5, bgcolor: 'primary.lighter' }}>
        <Box
          sx={{
            p: 1.5,
            minHeight: 164,
            borderTopLeftRadius: 1,
            borderTopRightRadius: 1,
            bgcolor: 'background.paper',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
            <Avatar
              variant="square"
              src={logoUrl || undefined}
              alt={logoAlt}
              slotProps={{
                img: { loading: 'lazy', referrerPolicy: 'no-referrer' },
              }}
              sx={{
                width: 42,
                height: 42,
                bgcolor: 'transparent',
                color: 'primary.main',
                '& .MuiAvatar-img': { objectFit: 'contain' },
              }}
            >
              <RemixIcon icon="solar:file-text-bold-duotone" width={32} />
            </Avatar>
            {badge}
          </Box>
          <Box
            aria-hidden
            sx={{
              mt: 3,
              mb: 1.5,
              p: 1,
              border: 1,
              borderColor: 'divider',
              borderRadius: 0.75,
              display: 'grid',
              placeItems: 'center',
              gap: 0.75,
            }}
          >
            <Box
              sx={{
                width: '65%',
                height: 5,
                borderRadius: 1,
                bgcolor: 'primary.lighter',
              }}
            />
            <Box
              sx={{
                width: '80%',
                height: 5,
                borderRadius: 1,
                bgcolor: 'primary.lighter',
              }}
            />
          </Box>
          <Box
            aria-hidden
            sx={{
              width: '30%',
              height: 5,
              borderRadius: 1,
              bgcolor: 'primary.lighter',
            }}
          />
        </Box>
      </Box>
      <Box sx={{ p: 2, flexGrow: 1, overflowWrap: 'anywhere' }}>
        {onOpen ? (
          <Link
            component="button"
            type="button"
            onClick={onOpen}
            variant="subtitle1"
            color="text.primary"
            underline="hover"
            sx={{ textAlign: 'left', overflowWrap: 'anywhere' }}
          >
            {title}
          </Link>
        ) : (
          <Link
            component={RouterLink}
            href={href}
            variant="subtitle1"
            color="text.primary"
            underline="hover"
          >
            {title}
          </Link>
        )}
        {children}
      </Box>
      <Box
        sx={{
          px: 2,
          pb: 2,
          gap: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {footer}
        <Box sx={{ ml: 'auto' }}>{actions}</Box>
      </Box>
    </Card>
  );
}
