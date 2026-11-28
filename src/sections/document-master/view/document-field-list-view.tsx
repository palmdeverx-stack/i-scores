'use client';

import type { DocumentField } from 'src/lib/document-fields';

import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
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
import { RiAddLine } from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { listDocumentFields, createDocumentField } from '../document-field-actions';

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

export function DocumentFieldListView({ allowCreate = false }: { allowCreate?: boolean }) {
  const { user } = useAuthContext();
  const client = useQueryClient();
  const canCreate = allowCreate && user?.role === 'master_admin' && !user.school_id;
  const [adding, setAdding] = useState(false);
  const query = useQuery({
    queryKey: [DOCUMENT_FIELDS_QUERY_KEY, user?.school_id ?? 'system', 'catalog', canCreate],
    queryFn: ({ signal }) => listDocumentFields(canCreate, signal),
  });
  const methods = useForm<DocumentField>({ resolver: zodResolver(documentFieldSchema) });
  const fieldKind = useWatch({ control: methods.control, name: 'kind' });
  const requiresSource = requiresDocumentFieldSource(fieldKind ?? '');
  const optionSource = useWatch({ control: methods.control, name: 'optionSource' });
  const showSource = fieldKind && supportsDocumentFieldOptionSource(fieldKind);
  const dateDisplay = useWatch({ control: methods.control, name: 'dateDisplay' });
  const selectedDateParts = getDocumentFieldDateParts(dateDisplay);
  const mutation = useMutation({
    mutationFn: createDocumentField,
    onSuccess: () => {
      setAdding(false);
      toast.success('เพิ่มช่องข้อมูลแล้ว');
      void client.invalidateQueries({ queryKey: [DOCUMENT_FIELDS_QUERY_KEY] });
    },
    onError: (error) => toast.error(error.message),
  });

  function openCreateDialog() {
    methods.reset({
      key: crypto.randomUUID(),
      label: '',
      kind: 'text',
      active: true,
      presentation: 'details',
      prompt: '',
      dateDisplay: 'full',
      optionSource: 'manual',
    });
    setAdding(true);
  }

  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2}>
          <Typography variant="h4" component="h1">
            ช่องข้อมูลเอกสาร
          </Typography>
          {canCreate && (
            <Button
              variant="contained"
              startIcon={<RiAddLine />}
              disabled={query.isError}
              onClick={openCreateDialog}
            >
              เพิ่มช่องข้อมูล
            </Button>
          )}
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
                    </TableRow>
                  ))}
                  {!query.data?.length && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">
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
      {canCreate && adding && (
        <Dialog
          open
          onClose={mutation.isPending ? undefined : () => setAdding(false)}
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle>เพิ่มช่องข้อมูล</DialogTitle>
          <FormProvider {...methods}>
            <Stack
              component="form"
              noValidate
              onSubmit={methods.handleSubmit((field) => mutation.mutate(field))}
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
                        <Typography variant="caption" color="text.secondary">
                          ตัวเลือกจะอิงตามโรงเรียนหรือพื้นที่ทำงานที่นำช่องนี้ไปใช้
                        </Typography>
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
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => setAdding(false)}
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
    </DashboardContent>
  );
}
