'use client';

import type { UseFormReturn } from 'react-hook-form';
import type { UseQueryResult } from '@tanstack/react-query';
import type { DocumentDirectiveType } from 'src/lib/document-directive-types';

import { useId } from 'react';
import { useWatch, FormProvider } from 'react-hook-form';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import {
  MAX_DOCUMENT_DIRECTIVE_DETAILS_LENGTH,
  MAX_DOCUMENT_DIRECTIVE_ADDRESSEE_LENGTH,
} from 'src/lib/document-directive-plan';

import { Field } from 'src/components/hook-form';

export type DocumentDirectiveForm = {
  directiveType: Pick<DocumentDirectiveType, 'id' | 'code' | 'name'> | null;
  assigneeIds: string[];
  addressee: string;
  details: string;
};

type Props = {
  open: boolean;
  title: string;
  confirmLabel: string;
  picker: UseFormReturn<DocumentDirectiveForm>;
  types: UseQueryResult<NonNullable<DocumentDirectiveForm['directiveType']>[]>;
  people: Pick<UseQueryResult, 'isPending' | 'isError'>;
  assigneeOptions: { id: string; name: string }[];
  disabled?: boolean;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
};

export function DocumentDirectiveDialog({
  open,
  title,
  confirmLabel,
  picker,
  types,
  people,
  assigneeOptions,
  disabled: readOnly,
  busy,
  error,
  onClose,
  onConfirm,
}: Props) {
  const titleId = useId();
  const disabled = readOnly || busy;
  const [directiveType, assigneeIds] = useWatch({
    control: picker.control,
    name: ['directiveType', 'assigneeIds'],
  });
  const selectedType = types.data?.find(({ id }) => id === directiveType?.id);

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} pt={1}>
          {error && <Alert severity="error">{error}</Alert>}
          <FormProvider {...picker}>
            <Field.Text
              name="addressee"
              label="เรียน / เสนอถึง"
              disabled={disabled}
              slotProps={{ htmlInput: { maxLength: MAX_DOCUMENT_DIRECTIVE_ADDRESSEE_LENGTH } }}
            />
            <Field.Autocomplete
              fullWidth
              required
              name="directiveType"
              label="เกษียน / สั่งการ"
              options={types.data ?? []}
              loading={types.isPending}
              loadingText="กำลังโหลดประเภทการเกษียน…"
              noOptionsText="ไม่พบประเภทการเกษียน"
              disabled={disabled || types.isError}
              helperText={types.isError ? 'โหลดประเภทการเกษียนไม่สำเร็จ' : undefined}
            />
            <Field.Autocomplete
              fullWidth
              multiple
              required
              filterSelectedOptions
              tagsProps={{ limitTags: 2 }}
              name="assigneeIds"
              label="ผู้รับผิดชอบ"
              options={assigneeOptions}
              loading={people.isPending}
              loadingText="กำลังโหลดรายชื่อบุคลากร…"
              noOptionsText="ไม่พบรายชื่อบุคลากร"
              disabled={disabled || !selectedType || people.isError}
              helperText={people.isError ? 'โหลดรายชื่อบุคลากรไม่สำเร็จ' : undefined}
            />
            <Field.Text
              name="details"
              label="รายละเอียด"
              multiline
              minRows={3}
              disabled={disabled}
              slotProps={{ htmlInput: { maxLength: MAX_DOCUMENT_DIRECTIVE_DETAILS_LENGTH } }}
            />
          </FormProvider>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button type="button" color="inherit" disabled={busy} onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          type="button"
          variant="contained"
          disabled={disabled || !selectedType || !assigneeIds.length}
          loading={busy}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
