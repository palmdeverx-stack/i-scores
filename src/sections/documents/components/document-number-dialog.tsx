'use client';

import type { UserDocumentStatus } from '../document-actions';

import { z } from 'zod';
import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';

import { toThaiDigits } from 'src/lib/document-numbering';

import { Field } from 'src/components/hook-form';

import { useDocumentMasterOptions } from './document-master-field-input';
import { useDocumentNumberPermission } from '../use-document-number-permission';
import { getDocumentIssueStatus, DOCUMENT_ISSUE_STATUSES } from '../document-issue-status';

const schema = z
  .object({
    number: z.string().trim().max(130, 'เลขที่หนังสือต้องไม่เกิน 130 ตัวอักษร'),
    issuance: z.enum(['later', 'onSave', 'department']),
    unit: z.union([z.uuid(), z.literal('')]),
  })
  .refine(({ issuance, unit }) => issuance !== 'department' || Boolean(unit), {
    path: ['unit'],
    message: 'กรุณาเลือกฝ่าย',
  });

type NumberValues = z.infer<typeof schema>;

export function DocumentNumberDialog({
  number,
  prompt,
  issueNumber,
  issueDepartmentId,
  departmentId,
  schoolId,
  officialOrder = false,
  templateMode,
  readOnly,
  status,
  onClose,
  onApply,
}: {
  number: string;
  prompt?: string;
  issueNumber: boolean;
  issueDepartmentId?: string;
  departmentId?: string;
  schoolId: string;
  officialOrder?: boolean;
  templateMode: boolean;
  readOnly: boolean;
  status?: UserDocumentStatus;
  onClose: () => void;
  onApply: (values: NumberValues) => void;
}) {
  const titleId = useId();
  const permission = useDocumentNumberPermission();
  const canTypeNumber = templateMode && !readOnly;
  const canChooseIssuance = !templateMode && !readOnly && !number && permission.data === true;
  const canClear = canTypeNumber
    ? Boolean(number.trim())
    : !templateMode && !readOnly && !number && issueNumber;
  const canApply = canTypeNumber || canChooseIssuance;
  const methods = useForm<NumberValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      number,
      issuance: issueNumber ? (issueDepartmentId ? 'department' : 'onSave') : 'later',
      unit: issueDepartmentId || departmentId || '',
    },
  });
  const [issuance, unit] = useWatch({ control: methods.control, name: ['issuance', 'unit'] });
  const departments = useDocumentMasterOptions('departments', schoolId, !canChooseIssuance);
  const validUnit = departments.data?.some(({ id }) => id === unit);
  const shouldPreview = canChooseIssuance && (issuance !== 'department' || validUnit);
  const isIssuing = issuance !== 'later';
  const previewUnit = issuance === 'department' ? unit : '';
  const preview = useQuery({
    queryKey: ['document-number-preview', schoolId, previewUnit, officialOrder],
    enabled: Boolean(shouldPreview),
    queryFn: async ({ signal }) => {
      const query = new URLSearchParams();
      if (previewUnit) query.set('department', previewUnit);
      if (officialOrder) query.set('series', 'order');
      const response = await fetch(`/api/documents/numbering-preview?${query}`, {
        signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('โหลดเลขที่คาดว่าจะออกไม่สำเร็จ');
      return (await response.json()) as { current: string | null; next: string | null };
    },
  });
  const exhausted = Boolean(isIssuing && shouldPreview && preview.data && !preview.data.next);
  const submit = methods.handleSubmit((values) => {
    if (canApply && !exhausted && (values.issuance !== 'department' || validUnit)) onApply(values);
  });

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby={titleId} onClose={onClose}>
      <DialogTitle id={titleId}>{officialOrder ? 'เลือกเลขที่คำสั่ง' : prompt ?? 'เลือกเลขที่หนังสือ'}</DialogTitle>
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
              {canTypeNumber ? (
                <Field.Text name="number" label={prompt ?? 'เลขที่หนังสือ'} autoFocus />
              ) : canChooseIssuance ? (
                <Stack spacing={2}>
                  <Field.RadioGroup
                    name="issuance"
                    label="การออกเลข"
                    options={[
                      { value: 'later', label: 'ยังไม่ออกเลข' },
                      { value: 'onSave', label: officialOrder ? 'ออกเลขคำสั่งเมื่อบันทึก' : 'ออกเลขกลางเมื่อบันทึก' },
                      { value: 'department', label: 'รันเลขตามฝ่ายเมื่อบันทึก' },
                    ]}
                  />
                  {issuance === 'department' && (
                    <Field.Select
                      name="unit"
                      label="ฝ่ายที่ใช้ออกเลข"
                      required
                      disabled={departments.isFetching}
                      helperText={
                        departments.isError
                          ? 'โหลดรายชื่อฝ่ายไม่สำเร็จ'
                          : 'เลขจะรันแยกตามฝ่ายที่เลือก'
                      }
                    >
                      <MenuItem value="">เลือกฝ่าย</MenuItem>
                      {unit && !validUnit && (
                        <MenuItem value={unit} disabled>
                          ฝ่ายเดิม
                        </MenuItem>
                      )}
                      {(departments.data ?? []).map(({ id, name }) => (
                        <MenuItem key={id} value={id}>
                          {name}
                        </MenuItem>
                      ))}
                    </Field.Select>
                  )}
                  {shouldPreview && (
                    <Stack
                      spacing={0.5}
                      aria-live="polite"
                      sx={{ p: 1.5, borderRadius: 1, bgcolor: 'background.neutral' }}
                    >
                      {preview.isFetching ? (
                        <Typography variant="body2" color="text.secondary">
                          กำลังโหลดเลขหนังสือ…
                        </Typography>
                      ) : preview.isError ? (
                        <Typography variant="body2" color="error.main">
                          {preview.error.message}
                        </Typography>
                      ) : (
                        preview.data && (
                          <>
                            <Typography variant="caption" color="text.secondary">
                              {issuance === 'department' ? 'เลขที่หนังสือล่าสุดของฝ่าย' : 'เลขที่หนังสือกลางล่าสุด'}
                            </Typography>
                            <Typography variant="subtitle2">
                              {preview.data.current == null
                                ? 'ยังไม่มีเลข'
                                : toThaiDigits(preview.data.current)}
                            </Typography>
                            {isIssuing && (
                              <Typography variant="body2">
                                {preview.data.next
                                  ? `คาดว่าจะออกเลข ${toThaiDigits(preview.data.next)}`
                                  : 'ชุดเลขนี้เต็มแล้ว'}
                              </Typography>
                            )}
                            {isIssuing && preview.data.next && (
                              <Typography variant="caption" color="text.secondary">
                                เลขจริงอาจเปลี่ยนหากมีการออกเลขก่อนบันทึก
                              </Typography>
                            )}
                          </>
                        )
                      )}
                    </Stack>
                  )}
                </Stack>
              ) : (
                <TextField
                  label={prompt ?? 'เลขที่หนังสือ'}
                  value={number}
                  helperText={
                    !readOnly && !templateMode && !number && permission.isSuccess
                      ? 'ติดต่อผู้ดูแลเพื่อขอสิทธิ์ออกเลข'
                      : DOCUMENT_ISSUE_STATUSES[getDocumentIssueStatus(number, status, issueNumber)]
                  }
                  slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }}
                />
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            {canClear && (
              <Button
                type="button"
                color="error"
                sx={{ mr: 'auto' }}
                onClick={() => onApply({ number: '', issuance: 'later', unit: '' })}
              >
                {canTypeNumber ? 'เอาเลขออก' : 'ยกเลิกการออกเลข'}
              </Button>
            )}
            <Button type="button" onClick={onClose}>
              {canApply ? 'ยกเลิก' : 'ปิด'}
            </Button>
            {canApply && (
              <Button
                type="submit"
                variant="contained"
                disabled={exhausted || (issuance === 'department' && !validUnit)}
              >
                {canTypeNumber ? 'ใช้เลขนี้' : 'ใช้ตัวเลือกนี้'}
              </Button>
            )}
          </DialogActions>
        </Stack>
      </FormProvider>
    </Dialog>
  );
}
