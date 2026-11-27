'use client';

import type {
  DocumentField,
  CustomDocumentFieldKind,
  DocumentFieldOptionSource,
} from 'src/lib/document-fields';

import { z } from 'zod';
import { useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Stack from '@mui/material/Stack';
import Dialog from '@mui/material/Dialog';
import Button from '@mui/material/Button';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';

import { DocumentCustomFieldInput } from './document-custom-field-input';

const textSchema = z.object({ value: z.string().trim().max(2000) });

export function DocumentCustomFieldDialog({
  title,
  label,
  kind,
  source,
  dateDisplay,
  schoolId,
  value,
  onApply,
  onClose,
}: {
  title: string;
  label: string;
  kind: CustomDocumentFieldKind;
  source?: DocumentFieldOptionSource;
  dateDisplay?: DocumentField['dateDisplay'];
  schoolId: string;
  value: string;
  onApply: (value: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const [invalidDate, setInvalidDate] = useState(false);
  const methods = useForm<z.infer<typeof textSchema>>({
    resolver: zodResolver(textSchema),
    defaultValues: { value },
  });
  const selected = useWatch({ control: methods.control, name: 'value' });
  const submit = methods.handleSubmit(({ value: entry }) => {
    if (!invalidDate && entry) onApply(entry);
  });

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby={titleId} onClose={onClose}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <FormProvider {...methods}>
        <Stack
          component="form"
          noValidate
          onSubmit={(event) => {
            event.stopPropagation();
            void submit(event);
          }}
        >
          <DialogContent dividers>
            <Stack py={2}>
              <DocumentCustomFieldInput
                name="value"
                label={label}
                kind={kind}
                source={source}
                dateDisplay={dateDisplay}
                schoolId={schoolId}
                autoFocus
                onDateError={setInvalidDate}
                onDateChange={(date) => methods.setValue('value', date)}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            {value && (
              <Button type="button" color="error" sx={{ mr: 'auto' }} onClick={() => onApply('')}>
                เอาค่าออก
              </Button>
            )}
            <Button type="button" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" variant="contained" disabled={!selected.trim() || invalidDate}>
              ใช้ค่านี้
            </Button>
          </DialogActions>
        </Stack>
      </FormProvider>
    </Dialog>
  );
}
