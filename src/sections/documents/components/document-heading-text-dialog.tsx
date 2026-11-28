'use client';

import type { DocumentFieldOptionSource } from 'src/lib/document-fields';

import { z } from 'zod';
import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';

import { DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY } from 'src/lib/document-contact-groups';

import { Field } from 'src/components/hook-form';

import { listDocumentContactGroupOptions } from 'src/sections/document-master/document-contact-group-actions';

import { DocumentMasterFieldInput } from './document-master-field-input';

const labels = {
  references: {
    title: 'ระบุหนังสือที่อ้างถึง',
    field: 'หนังสือที่อ้างถึง',
    remove: 'เอาหนังสืออ้างถึงออก',
    apply: 'ใช้ข้อความนี้',
    maxLength: 2000,
  },
  phone: {
    title: 'ระบุหมายเลขโทรศัพท์',
    field: 'หมายเลขโทรศัพท์',
    remove: 'เอาหมายเลขโทรศัพท์ออก',
    apply: 'ใช้หมายเลขนี้',
    maxLength: 100,
  },
  recipient: {
    title: 'เลือกผู้รับหนังสือ',
    field: 'เรียน / ผู้รับหนังสือ',
    remove: 'เอาผู้รับออก',
    apply: 'ใช้ผู้รับนี้',
    maxLength: 300,
  },
  department: {
    title: 'เลือกส่วนราชการเจ้าของเรื่อง',
    field: 'ส่วนราชการเจ้าของเรื่อง',
    remove: 'เอาส่วนราชการออก',
    apply: 'ใช้ส่วนราชการนี้',
    maxLength: 300,
  },
};

const createSchema = (maxLength: number) =>
  z.object({
    value: z.string().trim().max(maxLength, `กรอกได้ไม่เกิน ${maxLength} ตัวอักษร`),
  });

export function DocumentHeadingTextDialog({
  field,
  prompt,
  source,
  value,
  schoolId,
  schoolName,
  canListDepartments,
  readOnly,
  onClose,
  onApply,
}: {
  field: keyof typeof labels;
  prompt?: string;
  source?: DocumentFieldOptionSource;
  value: string;
  schoolId: string;
  schoolName: string;
  canListDepartments: boolean;
  readOnly: boolean;
  onClose: () => void;
  onApply: (value: string) => void;
}) {
  const titleId = useId();
  const label = labels[field];
  const { maxLength } = label;
  const methods = useForm<z.infer<ReturnType<typeof createSchema>>>({
    resolver: zodResolver(createSchema(maxLength)),
    defaultValues: { value },
  });
  const selectedValue = useWatch({ control: methods.control, name: 'value' });
  const options = useQuery({
    queryKey:
      field === 'recipient'
        ? [...DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY, schoolId]
        : ['document-heading-departments', schoolId],
    queryFn: async ({ signal }) => {
      if (field === 'recipient') return listDocumentContactGroupOptions(signal);
      const response = await fetch('/api/documents/department-options', { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('โหลดรายชื่อหน่วยงานไม่สำเร็จ');
      const { items }: { items: { id: string; name: string }[] } = await response.json();
      return items;
    },
    enabled: Boolean(
      schoolId &&
      !readOnly &&
      (field === 'recipient' || (field === 'department' && canListDepartments))
    ),
  });
  const choices =
    field === 'department' && schoolName && !options.data?.some(({ name }) => name === schoolName)
      ? [{ id: schoolId, name: schoolName }, ...(options.data ?? [])]
      : (options.data ?? []);
  const submit = methods.handleSubmit(({ value: selected }) => {
    if (!readOnly && selected) onApply(selected);
  });

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby={titleId} onClose={onClose}>
      <DialogTitle id={titleId}>{prompt ?? label.title}</DialogTitle>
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
            <Stack sx={{ py: 2 }}>
              <DocumentMasterFieldInput
                name="value"
                label={prompt ?? label.field}
                source={source}
                schoolId={schoolId}
                disabled={readOnly}
                autoFocus={!readOnly}
              >
                {field === 'phone' || field === 'references' || source === 'manual' ? (
                  <Field.Text
                    name="value"
                    label={prompt ?? label.field}
                    type={field === 'phone' ? 'tel' : 'text'}
                    autoFocus={!readOnly}
                    disabled={readOnly}
                    slotProps={{ htmlInput: { maxLength } }}
                  />
                ) : (
                  <Field.Autocomplete
                    name="value"
                    label={prompt ?? label.field}
                    freeSoloText
                    forcePopupIcon
                    disabled={readOnly}
                    loading={options.isFetching}
                    loadingText="กำลังโหลดรายการ…"
                    options={choices}
                    slotProps={{ textfield: { autoFocus: !readOnly } }}
                  />
                )}
              </DocumentMasterFieldInput>
            </Stack>
          </DialogContent>
          <DialogActions>
            {!readOnly && value.trim() && (
              <Button type="button" color="error" sx={{ mr: 'auto' }} onClick={() => onApply('')}>
                {label.remove}
              </Button>
            )}
            <Button type="button" onClick={onClose}>
              {readOnly ? 'ปิด' : 'ยกเลิก'}
            </Button>
            {!readOnly && (
              <Button type="submit" variant="contained" disabled={!selectedValue.trim()}>
                {label.apply}
              </Button>
            )}
          </DialogActions>
        </Stack>
      </FormProvider>
    </Dialog>
  );
}
