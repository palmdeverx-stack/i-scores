'use client';

import type { DocumentField } from 'src/lib/document-fields';

import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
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
import TablePagination from '@mui/material/TablePagination';
import FormControlLabel from '@mui/material/FormControlLabel';

import {
  documentFieldSchema,
  DEFAULT_DOCUMENT_FIELDS,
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
import { SplashScreen } from 'src/components/loading-screen';
import { RiAddLine, RemixIcon } from 'src/components/remix-icon';

import { DocumentLayout } from 'src/sections/documents/components/document-layout';

import { useAuthContext } from 'src/auth/hooks';

import { saveDocumentField, listDocumentFields, deleteDocumentField } from '../document-field-actions';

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
  const [editing, setEditing] = useState<DocumentField | null>(null);
  const [deleting, setDeleting] = useState<DocumentField | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const Layout = allowCreate ? DocumentLayout : Container;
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
    mutationFn: (field: DocumentField) => saveDocumentField(field, Boolean(editing)),
    onSuccess: () => {
      setAdding(false);
      setEditing(null);
      toast.success(editing ? 'แก้ไขช่องข้อมูลแล้ว' : 'เพิ่มช่องข้อมูลแล้ว');
      void client.invalidateQueries({ queryKey: [DOCUMENT_FIELDS_QUERY_KEY] });
    },
    onError: (error) => toast.error(error.message),
  });
  const removal = useMutation({
    mutationFn: deleteDocumentField,
    onSuccess: () => {
      setDeleting(null);
      toast.success('ลบช่องข้อมูลแล้ว');
      void client.invalidateQueries({ queryKey: [DOCUMENT_FIELDS_QUERY_KEY] });
    },
    onError: (error) => toast.error(error.message),
  });

  function openEditDialog(field: DocumentField) {
    methods.reset({
      ...field,
      presentation: getDocumentFieldPresentation(field),
      prompt: field.prompt ?? '',
      dateDisplay: field.dateDisplay ?? 'full',
      optionSource: optionSourceFor(field),
    });
    setEditing(field);
    setAdding(true);
  }

  function openCreateDialog() {
    setEditing(null);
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

  if (allowCreate && query.isLoading) {
    return <SplashScreen role="status" aria-label="กำลังโหลดช่องข้อมูลเอกสาร" />;
  }

  const term = search.trim().toLowerCase();
  const preset = DEFAULT_DOCUMENT_FIELDS.find(({ key }) => key === editing?.key);
  const filteredFields = (query.data ?? []).filter((field) =>
    field.label.toLowerCase().includes(term)
  );
  const activePage = Math.min(page, Math.max(0, Math.ceil(filteredFields.length / rowsPerPage) - 1));
  const visibleFields = filteredFields.slice(
    activePage * rowsPerPage,
    (activePage + 1) * rowsPerPage
  );

  return (
    <Layout {...(!allowCreate && { maxWidth: false as const, sx: { pb: 5 } })}>
      <Box
        sx={{
          mb: 3,
          gap: 2,
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography component="h1" variant="h3">
            ช่องข้อมูลเอกสาร
          </Typography>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>
            ดูช่องข้อมูลที่ใช้ในฟอร์มเอกสาร
          </Typography>
        </Box>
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
      </Box>

      <Card>
        {!allowCreate && (
          <Box sx={{ p: 2.5 }}>
            <TextField
              fullWidth
              size="small"
              value={search}
              placeholder="ค้นหาช่องข้อมูลเอกสาร"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
              slotProps={{
                input: { startAdornment: <RemixIcon icon="solar:magnifer-linear" /> },
                htmlInput: { 'aria-label': 'ค้นหาช่องข้อมูลเอกสาร' },
              }}
            />
          </Box>
        )}
        {query.isError && (
          <Alert
            severity="error"
            sx={{ mx: 2.5, mb: 2 }}
            action={<Button onClick={() => void query.refetch()}>ลองใหม่</Button>}
          >
            {query.error.message}
          </Alert>
        )}
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>ชื่อช่อง</TableCell>
                <TableCell>ประเภทข้อมูล</TableCell>
                <TableCell>การแสดงช่องกรอก</TableCell>
                <TableCell align="center">สถานะ</TableCell>
                {canCreate && <TableCell align="right">จัดการ</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleFields.map((field) => (
                <TableRow key={field.key} hover>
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
                  <TableCell>{presentationLabels[getDocumentFieldPresentation(field)]}</TableCell>
                  <TableCell align="center">
                    <Chip
                      size="small"
                      label={field.active ? 'ใช้งาน' : 'ปิดใช้งาน'}
                      color={field.active ? 'success' : 'default'}
                      variant="soft"
                    />
                  </TableCell>
                  {canCreate && (
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Button size="small" aria-label={`แก้ไข ${field.label}`} onClick={() => openEditDialog(field)}>
                        แก้ไข
                      </Button>
                      <Button size="small" color="error" aria-label={`ลบ ${field.label}`} onClick={() => setDeleting(field)}>
                        ลบ
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {!query.isError && !visibleFields.length && (
                <TableRow>
                  <TableCell colSpan={canCreate ? 5 : 4} align="center">
                    {query.isPending ? 'กำลังโหลด…' : term ? 'ไม่พบช่องข้อมูล' : 'ยังไม่มีช่องข้อมูล'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={filteredFields.length}
          page={activePage}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[10, 25, 50]}
          onPageChange={(_, nextPage) => setPage(nextPage)}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(Number(event.target.value));
            setPage(0);
          }}
        />
      </Card>
      {canCreate && adding && (
        <Dialog
          open
          onClose={mutation.isPending ? undefined : () => setAdding(false)}
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle>{editing ? 'แก้ไขช่องข้อมูล' : 'เพิ่มช่องข้อมูล'}</DialogTitle>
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
                      <Field.Select name="kind" label="ประเภท" disabled={Boolean(preset)}>
                        {preset && !kinds.some(({ kind }) => kind === preset.kind) && (
                          <MenuItem value={preset.kind}>Field.Text</MenuItem>
                        )}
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
                  {editing && <Field.Switch name="active" label="เปิดใช้งาน" />}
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
      {canCreate && deleting && (
        <Dialog
          open
          maxWidth="xs"
          fullWidth
          aria-labelledby="delete-document-field-title"
          onClose={removal.isPending ? undefined : () => setDeleting(null)}
        >
          <DialogTitle id="delete-document-field-title">ลบช่องข้อมูล</DialogTitle>
          <DialogContent dividers>
            ช่อง “{deleting.label}” จะถูกนำออกจากรายการตัวเลือก ข้อมูลที่บันทึกไว้ในเอกสารเดิมจะยังอยู่
          </DialogContent>
          <DialogActions>
            <Button disabled={removal.isPending} onClick={() => setDeleting(null)}>ยกเลิก</Button>
            <Button color="error" variant="contained" loading={removal.isPending} onClick={() => removal.mutate(deleting.key)}>
              ลบ
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Layout>
  );
}
