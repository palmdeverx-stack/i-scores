'use client';

import { z } from 'zod';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Menu from '@mui/material/Menu';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { Field } from 'src/components/hook-form';
import { RiAddLine, RemixIcon, RiMore2Line, RiPencilLine } from 'src/components/remix-icon';

import { listDocumentSigners } from '../document-actions';
import {
  MAX_INCOMING_REVIEWERS,
  IncomingReviewerIdsSchema,
  IncomingProposalSubjectSchema,
  MAX_INCOMING_PROPOSAL_SUBJECT_LENGTH,
} from '../incoming-registration-schema';

const proposalFormSchema = z.object({
  subject: IncomingProposalSubjectSchema.min(1, 'กรุณากรอกหัวข้อ'),
  reviewerIds: IncomingReviewerIdsSchema.min(1, 'กรุณาเลือกบุคลากรอย่างน้อย 1 คน'),
});

export function IncomingBookProposalCard({
  schoolId,
  reviewerIds,
  subject,
  onChange,
  disabled,
}: {
  schoolId?: string;
  reviewerIds: string[];
  subject: string;
  onChange: (ids: string[], subject: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const picker = useForm({
    resolver: zodResolver(proposalFormSchema),
    defaultValues: { subject: '', reviewerIds: [] },
  });
  const selectedReviewerIds = useWatch({ control: picker.control, name: 'reviewerIds' });
  const choosing = open && !disabled;
  const openDialog = () => {
    picker.reset({ subject, reviewerIds });
    setOpen(true);
  };
  const closeDialog = () => {
    setOpen(false);
    picker.reset();
  };
  const people = useQuery({
    queryKey: ['document-directive-assignees', schoolId],
    queryFn: ({ signal }) => listDocumentSigners(signal, { forWork: true }),
    enabled: Boolean(schoolId && (choosing || reviewerIds.length)),
  });
  const hasProposal = Boolean(subject || reviewerIds.length);
  const options = people.data ?? [];
  const peopleById = new Map(options.map((person) => [person.id, person]));

  return (
    <Card variant="outlined" sx={{ p: 2, minWidth: 0 }}>
      <Stack spacing={1.25}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography component="h2" variant="h6">
            การเสนอหนังสือ
          </Typography>
          {!disabled && !hasProposal && (
            <Button
              size="small"
              startIcon={<RiAddLine size={18} />}
              aria-haspopup="dialog"
              onClick={openDialog}
            >
              เพิ่ม
            </Button>
          )}
        </Stack>
        {hasProposal && (
          <Stack spacing={1} sx={{ p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="subtitle2" sx={{ flex: 1, overflowWrap: 'anywhere' }}>
                {subject || 'พิจารณาสั่งการ'}
              </Typography>
              {!disabled && (
                <IconButton
                  size="small"
                  aria-label="เมนูการเสนอหนังสือ"
                  aria-haspopup="menu"
                  aria-expanded={Boolean(menuAnchor)}
                  onClick={(event) => setMenuAnchor(event.currentTarget)}
                >
                  <RiMore2Line size={18} />
                </IconButton>
              )}
            </Stack>
            {reviewerIds.map((id) => (
              <Stack key={id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Avatar
                  src={peopleById.get(id)?.avatarUrl || undefined}
                  alt=""
                  aria-hidden
                  slotProps={{ img: { loading: 'lazy', referrerPolicy: 'no-referrer' } }}
                  sx={{ width: 24, height: 24 }}
                />
                <Typography variant="body2" sx={{ flex: 1, overflowWrap: 'anywhere' }}>
                  {peopleById.get(id)?.name ??
                    (people.isPending ? 'กำลังโหลดชื่อ…' : 'บุคลากรไม่พร้อมใช้งาน')}
                </Typography>
              </Stack>
            ))}
            {people.isError && (
              <Alert
                severity="error"
                action={<Button onClick={() => void people.refetch()}>ลองใหม่</Button>}
              >
                โหลดรายชื่อบุคลากรไม่สำเร็จ
              </Alert>
            )}
          </Stack>
        )}
      </Stack>
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor) && hasProposal && !disabled}
        onClose={() => setMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          onClick={() => {
            setMenuAnchor(null);
            openDialog();
          }}
        >
          <ListItemIcon>
            <RiPencilLine size={18} />
          </ListItemIcon>
          แก้ไข
        </MenuItem>
        <MenuItem
          sx={{ color: 'error.main' }}
          onClick={() => {
            setMenuAnchor(null);
            onChange([], '');
          }}
        >
          <ListItemIcon sx={{ color: 'inherit' }}>
            <RemixIcon icon="solar:trash-bin-trash-linear" width={18} />
          </ListItemIcon>
          ลบกลุ่ม
        </MenuItem>
      </Menu>
      <Dialog
        open={choosing}
        onClose={closeDialog}
        fullWidth
        maxWidth="sm"
        aria-labelledby="incoming-book-proposal-title"
      >
        <DialogTitle id="incoming-book-proposal-title">การเสนอหนังสือ</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} pt={1}>
            <FormProvider {...picker}>
              <Stack spacing={2}>
                <Field.Text
                  required
                  name="subject"
                  label="หัวข้อ"
                  slotProps={{ htmlInput: { maxLength: MAX_INCOMING_PROPOSAL_SUBJECT_LENGTH } }}
                />
                <Field.Autocomplete
                  name="reviewerIds"
                  label="เลือกบุคลากร"
                  multiple
                  required
                  options={options}
                  getOptionDisabled={({ id }) =>
                    selectedReviewerIds.length >= MAX_INCOMING_REVIEWERS &&
                    !selectedReviewerIds.includes(id)
                  }
                  onChange={(_, selectedIds: string[]) => {
                    const unavailableIds = picker
                      .getValues('reviewerIds')
                      .filter((id) => !peopleById.has(id));
                    picker.setValue('reviewerIds', [...unavailableIds, ...selectedIds], {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }}
                  loading={people.isPending}
                  loadingText="กำลังโหลดรายชื่อ…"
                  noOptionsText="ไม่พบรายชื่อบุคลากร"
                />
              </Stack>
            </FormProvider>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog}>ยกเลิก</Button>
          <Button
            variant="contained"
            disabled={
              disabled || people.isPending || people.isError || picker.formState.isSubmitting
            }
            onClick={picker.handleSubmit((values) => {
              onChange(values.reviewerIds, values.subject);
              closeDialog();
            })}
          >
            เสร็จ
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
