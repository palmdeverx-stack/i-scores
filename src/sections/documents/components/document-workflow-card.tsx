'use client';

import type { ComponentProps } from 'react';

import { useId, useState } from 'react';

import Card from '@mui/material/Card';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { RemixIcon } from 'src/components/remix-icon';

import { DocumentWorkflowTimeline } from './document-workflow-timeline';

export function DocumentWorkflowCard({
  onOpen,
  loading,
  ...props
}: ComponentProps<typeof DocumentWorkflowTimeline> & {
  onOpen?: () => void;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <Card variant="outlined">
        <Button
          type="button"
          fullWidth
          aria-haspopup="dialog"
          onClick={() => {
            onOpen?.();
            setOpen(true);
          }}
          endIcon={<RemixIcon icon="eva:chevron-right-fill" />}
          sx={{
            justifyContent: 'space-between',
            px: 2,
            py: 1.5,
            color: 'text.primary',
            typography: 'h6',
          }}
        >
          เส้นทางเอกสาร
        </Button>
      </Card>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        aria-labelledby={titleId}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle id={titleId}>เส้นทางเอกสาร</DialogTitle>
        <DialogContent dividers>
          {loading ? (
            <Typography role="status">กำลังโหลดเส้นทางเอกสาร…</Typography>
          ) : (
            <DocumentWorkflowTimeline {...props} />
          )}
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={() => setOpen(false)}>
            ปิด
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
