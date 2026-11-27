'use client';

import type { DocumentField } from 'src/lib/document-fields';

import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import FormGroup from '@mui/material/FormGroup';
import FormLabel from '@mui/material/FormLabel';
import TableHead from '@mui/material/TableHead';
import TableCell from '@mui/material/TableCell';
import TableBody from '@mui/material/TableBody';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TableContainer from '@mui/material/TableContainer';
import FormControlLabel from '@mui/material/FormControlLabel';

import { DashboardContent } from 'src/layouts/dashboard';
import {
  documentFieldSchema,
  isCustomDocumentField,
  DOCUMENT_FIELD_DATE_PARTS,
  getDocumentFieldDateParts,
  DOCUMENT_FIELDS_QUERY_KEY,
  requiresDocumentFieldSource,
  DOCUMENT_CUSTOM_FIELD_LABELS,
  getDocumentFieldPresentation,
  DOCUMENT_FIELD_OPTION_SOURCES,
  documentFieldDateDisplaySchema,
  supportsDocumentFieldOptionSource,
} from 'src/lib/document-fields';

import { toast } from 'src/components/snackbar';
import { Field } from 'src/components/hook-form';
import { RiAddLine, RiPencilLine, RiDeleteBinLine } from 'src/components/remix-icon';

import { useDocumentMasterOptions } from 'src/sections/documents/components/document-master-field-input';

import { useAuthContext } from 'src/auth/hooks';

import { saveDocumentField, listDocumentFields } from '../document-field-actions';

const presentationLabels = {
  dialog: 'เปิด dialog',
  details: 'แสดงในข้อมูลเอกสาร',
  both: 'แสดงทั้งคู่',
};

const kinds = Object.entries(DOCUMENT_CUSTOM_FIELD_LABELS).map(([kind, label]) => ({
  kind,
  label,
}));

function optionSourceFor(field: DocumentField) {
  if (field.optionSource) return field.optionSource;
  if (field.kind === 'recipient') return 'contact-groups';
  if (field.kind === 'department') return 'departments';
  return 'manual';
}

export function DocumentFieldListView() {
  const { user } = useAuthContext();
  const client = useQueryClient();
  const [editing, setEditing] = useState<{ field: DocumentField; existing: boolean } | null>(null);
  const [removing, setRemoving] = useState<DocumentField | null>(null);
  const query = useQuery({
    queryKey: [DOCUMENT_FIELDS_QUERY_KEY, user?.school_id ?? 'system', 'manage'],
    queryFn: ({ signal }) => listDocumentFields(true, signal),
  });
  const methods = useForm<DocumentField>({ resolver: zodResolver(documentFieldSchema) });
  const fieldKind = useWatch({ control: methods.control, name: 'kind' });
  const requiresSource = requiresDocumentFieldSource(fieldKind ?? '');
  const optionSource = useWatch({ control: methods.control, name: 'optionSource' });
  const selectedKind =
    fieldKind === 'text' && editing && !isCustomDocumentField(editing.field.kind)
      ? editing.field.kind
      : fieldKind;
  const showSource = selectedKind && supportsDocumentFieldOptionSource(selectedKind);
  const schoolId = user?.school_id ?? '';
  const sourcePreview = useDocumentMasterOptions(
    showSource ? optionSource : undefined,
    schoolId,
    !editing
  );
  const sampleOptions = sourcePreview.data?.slice(0, 5) ?? [];
  const dateDisplay = useWatch({ control: methods.control, name: 'dateDisplay' });
  const selectedDateParts = getDocumentFieldDateParts(dateDisplay);
  const mutation = useMutation({
    mutationFn: ({ field, remove }: { field: DocumentField; remove: boolean }) =>
      saveDocumentField(field, remove),
    onSuccess: (_, { remove }) => {
      setEditing(null);
      setRemoving(null);
      toast.success(remove ? 'ลบช่องข้อมูลแล้ว' : 'บันทึกช่องข้อมูลแล้ว');
      void client.invalidateQueries({ queryKey: [DOCUMENT_FIELDS_QUERY_KEY] });
    },
    onError: (error) => toast.error(error.message),
  });

  function openEditor(field?: DocumentField) {
    const initial: DocumentField = field ?? {
      key: crypto.randomUUID(),
      label: '',
      kind: 'text',
      active: true,
    };
    methods.reset({
      ...initial,
      kind: isCustomDocumentField(initial.kind) ? initial.kind : 'text',
      presentation: getDocumentFieldPresentation(initial),
      prompt: initial.prompt ?? '',
      dateDisplay: initial.dateDisplay ?? 'full',
      optionSource: optionSourceFor(initial),
    });
    setEditing({ field: initial, existing: Boolean(field) });
  }

  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2}>
          <Typography variant="h4" component="h1">
            ช่องข้อมูลเอกสาร
          </Typography>
          <Button
            variant="contained"
            startIcon={<RiAddLine />}
            disabled={query.isError}
            onClick={() => openEditor()}
          >
            เพิ่มช่องข้อมูล
          </Button>
        </Stack>
        {query.isError ? (
          <Alert
            severity="error"
            action={<Button onClick={() => void query.refetch()}>ลองใหม่</Button>}
          >
            {query.error.message}
          </Alert>
        ) : (
          <Card>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>ชื่อช่อง</TableCell>
                    <TableCell>ประเภทข้อมูล</TableCell>
                    <TableCell>การแสดงช่องกรอก</TableCell>
                    <TableCell>สถานะ</TableCell>
                    <TableCell align="right">จัดการ</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(query.data ?? []).map((field) => (
                    <TableRow key={field.key}>
                      <TableCell>{field.label}</TableCell>
                      <TableCell>
                        {kinds.find(({ kind }) => kind === field.kind)?.label ?? 'Field.Text'}
                        {supportsDocumentFieldOptionSource(field.kind) && (
                          <Typography component="div" variant="caption" color="text.secondary">
                            {
                              Object.entries(DOCUMENT_FIELD_OPTION_SOURCES).find(
                                ([key]) => key === optionSourceFor(field)
                              )?.[1]
                            }
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {presentationLabels[getDocumentFieldPresentation(field)]}
                      </TableCell>
                      <TableCell>{field.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}</TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          startIcon={<RiPencilLine />}
                          onClick={() => openEditor(field)}
                        >
                          แก้ไข
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          startIcon={<RiDeleteBinLine />}
                          onClick={() => setRemoving(field)}
                        >
                          ลบ
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!query.data?.length && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        {query.isPending ? 'กำลังโหลด…' : 'ยังไม่มีช่องข้อมูล'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        )}
      </Stack>
      {editing && (
        <Dialog
          open
          onClose={mutation.isPending ? undefined : () => setEditing(null)}
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle>{editing.existing ? 'แก้ไขช่องข้อมูล' : 'เพิ่มช่องข้อมูล'}</DialogTitle>
          <FormProvider {...methods}>
            <Stack
              component="form"
              noValidate
              onSubmit={methods.handleSubmit((field) => {
                const originalKind = editing.field.kind;
                const kind =
                  field.kind === 'text' && !isCustomDocumentField(originalKind)
                    ? originalKind
                    : field.kind;
                mutation.mutate({
                  field: {
                    ...field,
                    kind,
                    dateDisplay: kind === 'date' ? field.dateDisplay : undefined,
                    optionSource: supportsDocumentFieldOptionSource(kind)
                      ? field.optionSource
                      : undefined,
                  },
                  remove: false,
                });
              })}
            >
              <DialogContent dividers>
                <Stack pt={0.5} spacing={3}>
                  <Stack spacing={1.5}>
                    <Typography variant="subtitle2">ชื่อช่อง</Typography>
                    <Field.Text name="label" label="ชื่อบนกระดาษและในเมนู @" required autoFocus />
                    <Field.Text
                      name="prompt"
                      label="ชื่อที่แสดงตอนกรอก"
                      helperText="เว้นว่างเพื่อใช้ชื่อบนกระดาษ"
                    />
                  </Stack>
                  <Stack spacing={1.5}>
                    <Typography variant="subtitle2">ช่องกรอก</Typography>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                          xs: 'minmax(0, 1fr)',
                          sm: 'minmax(0, 2fr) minmax(0, 3fr)',
                        },
                        gap: 1.5,
                      }}
                    >
                      <Field.Select name="kind" label="ประเภท">
                        {kinds.map(({ kind, label }) => (
                          <MenuItem key={kind} value={kind}>
                            {label}
                          </MenuItem>
                        ))}
                      </Field.Select>
                      <Field.Select name="presentation" label="แสดงที่">
                        <MenuItem value="dialog">Dialog</MenuItem>
                        <MenuItem value="details">ข้อมูลเอกสาร</MenuItem>
                        <MenuItem value="both">Dialog และข้อมูลเอกสาร</MenuItem>
                      </Field.Select>
                    </Box>
                  </Stack>
                  {showSource && (
                    <Stack
                      spacing={1.5}
                      sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1.5 }}
                    >
                      <Typography variant="subtitle2">ชุดข้อมูลสำหรับเลือก</Typography>
                      <Field.Select
                        name="optionSource"
                        label="แหล่งข้อมูล"
                        required={requiresSource}
                      >
                        {Object.entries(DOCUMENT_FIELD_OPTION_SOURCES).map(([source, label]) => (
                          <MenuItem
                            key={source}
                            value={source}
                            disabled={requiresSource && source === 'manual'}
                          >
                            {requiresSource && source === 'manual' ? 'เลือกชุด Master' : label}
                          </MenuItem>
                        ))}
                      </Field.Select>
                      {optionSource && optionSource !== 'manual' && (
                        <Stack spacing={0.75}>
                          <Typography
                            variant="caption"
                            color={sourcePreview.isError ? 'error.main' : 'text.secondary'}
                          >
                            {!schoolId
                              ? 'ตัวเลือกจะอิงตามโรงเรียนที่นำช่องนี้ไปใช้'
                              : sourcePreview.isError
                                ? 'โหลดตัวอย่างรายการไม่สำเร็จ'
                                : sourcePreview.isFetching
                                  ? 'กำลังโหลดตัวอย่าง…'
                                  : sourcePreview.data?.length
                                    ? `ตัวอย่างจาก ${sourcePreview.data.length} รายการ`
                                    : 'ชุดข้อมูลนี้ยังไม่มีรายการ'}
                          </Typography>
                          {sampleOptions.length > 0 && (
                            <Stack direction="row" gap={0.5} flexWrap="wrap">
                              {sampleOptions.map(({ id, name }) => (
                                <Chip
                                  key={id}
                                  size="small"
                                  label={name}
                                  sx={{ maxWidth: '100%' }}
                                />
                              ))}
                            </Stack>
                          )}
                        </Stack>
                      )}
                    </Stack>
                  )}
                  {fieldKind === 'date' && (
                    <FormControl component="fieldset">
                      <FormLabel component="legend">วันที่ที่แสดงบนกระดาษ</FormLabel>
                      <FormGroup row>
                        {DOCUMENT_FIELD_DATE_PARTS.map((part) => {
                          const checked = selectedDateParts.includes(part);
                          return (
                            <FormControlLabel
                              key={part}
                              label={{ day: 'วัน', month: 'เดือน', year: 'ปี' }[part]}
                              control={
                                <Checkbox
                                  checked={checked}
                                  disabled={checked && selectedDateParts.length === 1}
                                  onChange={(_, enabled) => {
                                    const parts = DOCUMENT_FIELD_DATE_PARTS.filter((item) =>
                                      item === part ? enabled : selectedDateParts.includes(item)
                                    );
                                    const display = documentFieldDateDisplaySchema.parse(
                                      parts.length === 3 ? 'full' : parts.join('-')
                                    );
                                    methods.setValue('dateDisplay', display, { shouldDirty: true });
                                  }}
                                />
                              }
                            />
                          );
                        })}
                      </FormGroup>
                    </FormControl>
                  )}
                  <Field.Switch name="active" label="เปิดใช้งานช่องนี้" />
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => setEditing(null)}
                >
                  ยกเลิก
                </Button>
                <Button type="submit" variant="contained" loading={mutation.isPending}>
                  บันทึก
                </Button>
              </DialogActions>
            </Stack>
          </FormProvider>
        </Dialog>
      )}
      {removing && (
        <Dialog
          open
          onClose={mutation.isPending ? undefined : () => setRemoving(null)}
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle>ลบช่องข้อมูล</DialogTitle>
          <DialogContent>ลบช่อง “{removing.label}” จากรายการแทรกหรือไม่</DialogContent>
          <DialogActions>
            <Button disabled={mutation.isPending} onClick={() => setRemoving(null)}>
              ยกเลิก
            </Button>
            <Button
              color="error"
              variant="contained"
              loading={mutation.isPending}
              onClick={() => mutation.mutate({ field: removing, remove: true })}
            >
              ลบ
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </DashboardContent>
  );
}
