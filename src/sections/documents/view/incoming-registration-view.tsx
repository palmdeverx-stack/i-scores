'use client';

import type { Dayjs } from 'dayjs';
import type { IncomingRegistration } from '../incoming-registration-schema';

import { z } from 'zod';
import dayjs from 'dayjs';
import dynamic from 'next/dynamic';
import { useId, useState, useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { allowsExternalOrganizations } from 'src/lib/document-types';
import { DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY } from 'src/lib/document-contact-groups';

import { toast } from 'src/components/snackbar';
import { RiAddLine } from 'src/components/remix-icon';
import { Form, Field } from 'src/components/hook-form';
import { useFilePreview } from 'src/components/file-thumbnail';

import { getSchool } from 'src/sections/school/school-actions';
import { listDocumentContactGroupOptions } from 'src/sections/document-master/document-contact-group-actions';

import { useAuthContext } from 'src/auth/hooks';

import { ReceiptStampCard } from '../components/receipt-stamp-card';
import { ReceiptStampOverlay } from '../components/receipt-stamp-overlay';
import { IncomingBookProposalCard } from '../components/incoming-book-proposal-card';
import { DocumentPerson, documentPersonCardSx } from '../components/document-person';
import { listDocumentTypeOptions, listExternalOrganizationOptions } from '../document-actions';
import {
  RegistrationPage,
  RegistrationSection,
  RegistrationSections,
} from '../components/registration-layout';
import {
  INCOMING_URGENCY,
  INCOMING_CHANNELS,
  RECEIPT_STAMP_COLOR,
  INCOMING_DOCUMENT_TYPES,
  INCOMING_CONFIDENTIALITY,
  INCOMING_DOCUMENT_MAX_BYTES,
  DEFAULT_RECEIPT_STAMP_POSITION,
  IncomingRegistrationCreateSchema,
} from '../incoming-registration-schema';

const IncomingPdfPages = dynamic(
  () =>
    import('src/components/pdf-document-preview/pdf-document-preview').then(
      ({ PdfPages }) => PdfPages
    ),
  {
    ssr: false,
    loading: () => (
      <Typography role="status" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
        กำลังเปิดพรีวิวเอกสาร…
      </Typography>
    ),
  }
);

const backPath = paths.admin.documents.externalCorrespondence;
const endpoint = '/api/documents/incoming-registration';
const registrationPreviewKey = 'incoming-registration-number-preview';
const fileHint = 'PDF, JPG หรือ PNG ขนาดไม่เกิน 4 MB';
const formSchema = IncomingRegistrationCreateSchema.extend({
  documentFile: z
    .file()
    .min(1)
    .max(INCOMING_DOCUMENT_MAX_BYTES)
    .mime([...INCOMING_DOCUMENT_TYPES])
    .nullable()
    .refine((file) => file !== null, { message: 'กรุณาแนบไฟล์หนังสือต้นฉบับ' }),
});

const defaults: z.input<typeof IncomingRegistrationCreateSchema> = {
  receivedDate: '',
  receivedTime: '',
  documentNumber: '',
  documentDate: '',
  senderOrganizationId: '',
  recipient: '',
  subject: '',
  documentTypeId: '',
  urgencyLevel: 'normal',
  confidentialityLevel: 'normal',
  receivedChannel: 'hand',
  description: '',
  referenceDocuments: '',
  attachments: '',
  dueDate: '',
  remark: '',
};

const registrationFields = [
  'receivedDate',
  'receivedTime',
  'documentTypeId',
  'receivedChannel',
  'urgencyLevel',
  'confidentialityLevel',
  'description',
  'referenceDocuments',
  'attachments',
  'dueDate',
  'remark',
] as const;

const fullRow = { gridColumn: '1 / -1' };

function SelectOptions({ values }: { values: Record<string, string> }) {
  return Object.entries(values).map(([value, label]) => (
    <MenuItem key={value} value={value}>
      {label}
    </MenuItem>
  ));
}

export function IncomingRegistrationView({ id }: { id?: string }) {
  const { user } = useAuthContext();
  const router = useRouter();
  const client = useQueryClient();
  const [proposalSubject, setProposalSubject] = useState('');
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [receiptStampColor, setReceiptStampColor] = useState(RECEIPT_STAMP_COLOR);
  const [receiptStampPosition, setReceiptStampPosition] = useState<{ x: number; y: number } | null>(
    DEFAULT_RECEIPT_STAMP_POSITION
  );
  const registrationDialogTitle = useId();
  const [requestId] = useState(() => crypto.randomUUID());
  const readOnly = Boolean(id);
  const schoolId = user?.school_id;

  const existing = useQuery({
    queryKey: ['incoming-registration', schoolId, user?.id, id],
    queryFn: async (): Promise<IncomingRegistration> => {
      const response = await fetch(`${endpoint}?id=${id}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('ไม่พบทะเบียนหนังสือรับ');
      const { registration: record } = await response.json();
      return record;
    },
    enabled: readOnly && Boolean(schoolId),
  });
  const registration = existing.data;
  const types = useQuery({
    queryKey: ['document-type-options', schoolId, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    enabled: !readOnly && Boolean(schoolId),
  });
  const organizations = useQuery({
    queryKey: ['external-organization-options', schoolId],
    queryFn: listExternalOrganizationOptions,
    enabled: !readOnly && Boolean(schoolId),
  });
  const recipients = useQuery({
    queryKey: [...DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY, schoolId],
    queryFn: ({ signal }) => listDocumentContactGroupOptions(signal),
    enabled: !readOnly && Boolean(schoolId),
  });

  const methods = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ...defaults,
      receivedDate: dayjs().format('YYYY-MM-DD'),
      receivedTime: dayjs().format('HH:mm'),
      documentFile: null,
    },
  });
  const { reset, getValues, setValue, setError, clearErrors } = methods;
  const subject = useWatch({ control: methods.control, name: 'subject' });
  const receivedDate = useWatch({ control: methods.control, name: 'receivedDate' });
  const receivedTime = useWatch({ control: methods.control, name: 'receivedTime' });
  const selectedDocumentTypeId = useWatch({ control: methods.control, name: 'documentTypeId' });
  const selectedFile = useWatch({ control: methods.control, name: 'documentFile' });
  const school = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => getSchool(schoolId!),
    enabled: Boolean(schoolId && selectedFile && !readOnly),
  });
  const { previewUrl } = useFilePreview(selectedFile);
  const validDate = IncomingRegistrationCreateSchema.shape.receivedDate.safeParse(receivedDate);
  const receivedYear = validDate.data?.slice(0, 4);
  const canPreviewNumber = !readOnly && Boolean(schoolId && receivedYear);
  const numberPreview = useQuery({
    queryKey: [registrationPreviewKey, schoolId, receivedYear],
    queryFn: async ({ signal }): Promise<string> => {
      const params = new URLSearchParams({ previewYear: receivedYear ?? '' });
      const response = await fetch(`${endpoint}?${params}`, { cache: 'no-store', signal });
      if (!response.ok) throw new Error('โหลดเลขทะเบียนรับถัดไปไม่สำเร็จ');
      const { registrationNumber } = await response.json();
      return registrationNumber;
    },
    enabled: canPreviewNumber,
  });

  useEffect(() => {
    if (registration) reset({ ...registration, documentFile: null });
  }, [registration, reset]);

  const incomingTypeId = types.data?.find(
    (type) =>
      type.name.trim() === 'หนังสือรับภายนอก' && allowsExternalOrganizations(type.source_rule)
  )?.id;
  useEffect(() => {
    if (incomingTypeId && !readOnly && !getValues('documentTypeId')) {
      setValue('documentTypeId', incomingTypeId);
    }
  }, [getValues, incomingTypeId, readOnly, setValue]);

  const save = useMutation({
    mutationFn: async ({
      values: { documentFile, ...values },
      returnToOrigin,
    }: {
      values: z.output<typeof formSchema>;
      returnToOrigin: boolean;
    }) => {
      const form = new FormData();
      form.set('id', requestId);
      form.set(
        'registration',
        JSON.stringify({
          ...values,
          returnToOrigin,
          reviewerIds,
          proposalSubject,
          ...(receiptStampPosition && { receiptStampPosition, receiptStampColor }),
        })
      );
      if (documentFile) form.set('documentFile', documentFile);
      const response = await fetch(endpoint, { method: 'POST', body: form });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message ?? 'บันทึกหนังสือรับไม่สำเร็จ');
      return result as { registrationNumber: string; returnedToOrigin: boolean };
    },
    onSuccess: async ({ registrationNumber, returnedToOrigin }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: [registrationPreviewKey, schoolId] }),
      ]);
      const label = returnedToOrigin ? 'บันทึกรับเข้าและส่งคืนต้นทางแล้ว' : 'ลงทะเบียนหนังสือรับแล้ว';
      toast.success(`${label} เลขทะเบียนรับ ${registrationNumber}`);
      router.push(`${backPath}/${requestId}`);
    },
  });

  function changeDate(name: 'receivedDate' | 'documentDate' | 'dueDate', value: Dayjs | null) {
    setValue(name, value ? value.format('YYYY-MM-DD') : '', {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  const documentTypes = (types.data ?? []).filter((item) =>
    allowsExternalOrganizations(item.source_rule)
  );
  const previewDocumentType =
    registration?.documentTypeName ||
    documentTypes.find(({ id: typeId }) => typeId === selectedDocumentTypeId)?.name ||
    'ยังไม่ระบุประเภทหนังสือ';
  const senderOptions = organizations.data ?? [];
  const disabled = readOnly || save.isPending;
  const stampRegistration = {
    receiptStampSchoolName: school.data?.name || 'หน่วยงานผู้รับหนังสือ',
    receiptStampColor,
    registrationNumber: numberPreview.data || '—',
    receivedDate: validDate.data || '',
    receivedTime: receivedTime || '—',
  };
  const stampOverlay = receiptStampPosition && (
    <ReceiptStampOverlay
      registration={stampRegistration}
      position={receiptStampPosition}
      disabled={disabled}
      move={setReceiptStampPosition}
    />
  );
  const submitRegistration = (returnToOrigin: boolean) =>
    methods.handleSubmit(
      (values) => {
        if (!disabled) save.mutate({ values, returnToOrigin });
      },
      (errors) => {
        if (registrationFields.some((field) => errors[field])) setRegistrationOpen(true);
      }
    );
  const submit = submitRegistration(false);

  return (
    <RegistrationPage
      backPath={backPath}
      backLabel="กลับหน้าหนังสือรับ–ส่งภายนอก"
      title={subject}
      actions={
        !readOnly && (
          <>
            <Button
              component={RouterLink}
              href={backPath}
              color="inherit"
              disabled={save.isPending}
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              variant="outlined"
              color="error"
              disabled={save.isPending}
              loading={save.isPending && save.variables?.returnToOrigin}
              onClick={submitRegistration(true)}
            >
              บันทึกรับเข้าส่งคืน
            </Button>
            <Button
              type="button"
              variant="contained"
              disabled={save.isPending}
              loading={save.isPending && !save.variables?.returnToOrigin}
              onClick={submit}
            >
              บันทึกทะเบียนรับ
            </Button>
          </>
        )
      }
      titleAction={
        (!readOnly || registration) && (
          <Tooltip title="ข้อมูลทะเบียนรับ">
            <IconButton
              type="button"
              aria-label="เปิดข้อมูลทะเบียนรับ"
              aria-haspopup="dialog"
              onClick={() => setRegistrationOpen(true)}
              sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', flexShrink: 0 }}
            >
              <RiAddLine size={22} aria-hidden />
            </IconButton>
          </Tooltip>
        )
      }
    >
      {readOnly && !registration ? (
        <Alert severity={existing.isPending ? 'info' : 'error'}>
          {existing.isPending ? 'กำลังโหลดหนังสือรับ…' : 'ไม่พบทะเบียนหนังสือรับ'}
        </Alert>
      ) : (
        <Form methods={methods} onSubmit={submit}>
          <Box sx={{ display: 'grid', gap: 3 }}>
            <RegistrationSections withSidebar>
              <Card
                variant="outlined"
                sx={{
                  minWidth: 0,
                  px: { xs: 1.5, sm: 2 },
                  pt: { xs: 1.5, sm: 2 },
                  pb: 4,
                  bgcolor: 'background.neutral',
                }}
              >
                <Stack spacing={2}>
                  <Typography variant="body2" color="text.secondary">
                    A4 · {previewDocumentType}
                  </Typography>
                  {selectedFile && previewUrl ? (
                    selectedFile.type === 'application/pdf' ? (
                      <IncomingPdfPages
                        key={previewUrl}
                        url={previewUrl}
                        hidePageLabels
                        renderPageOverlay={(page) => page === 1 && stampOverlay}
                      />
                    ) : (
                      <Box sx={{ position: 'relative', maxWidth: '210mm', mx: 'auto' }}>
                        <Box
                          component="img"
                          src={previewUrl}
                          alt={`พรีวิว ${selectedFile.name}`}
                          sx={{ display: 'block', width: 1, height: 'auto' }}
                        />
                        {stampOverlay}
                      </Box>
                    )
                  ) : (
                    <Box
                      sx={{
                        width: 1,
                        maxWidth: '210mm',
                        aspectRatio: '210 / 297',
                        mx: 'auto',
                        display: 'grid',
                        placeItems: 'center',
                        px: 2,
                        bgcolor: 'common.white',
                        boxShadow: '0 4px 18px rgba(0,0,0,0.06)',
                      }}
                    >
                      <Typography variant="body2" color="text.secondary" align="center">
                        {selectedFile
                          ? 'กำลังเตรียมพรีวิวเอกสาร…'
                          : readOnly
                            ? 'ไม่มีพรีวิวเอกสาร'
                            : 'เลือกไฟล์หนังสือต้นฉบับเพื่อดูพรีวิว'}
                      </Typography>
                    </Box>
                  )}
                </Stack>
              </Card>
              <Stack
                component="aside"
                spacing={2}
                aria-label="ข้อมูลทะเบียนรับ"
                sx={{ minWidth: 0 }}
              >
                <RegistrationSection compact title="ข้อมูลหนังสือ" disabled={disabled}>
                  <Field.Text name="subject" label="เรื่อง" required sx={fullRow} />
                  <Field.Text
                    name="documentNumber"
                    label="เลขที่หนังสือ (ตามเอกสาร)"
                    sx={fullRow}
                  />
                  <Field.DatePicker
                    name="documentDate"
                    label="ลงวันที่"
                    required
                    disabled={disabled}
                    format="DD/MM/YYYY"
                    onChange={(value) => changeDate('documentDate', value)}
                    sx={fullRow}
                  />
                  <Field.Select
                    name="senderOrganizationId"
                    label="จากหน่วยงาน"
                    sx={fullRow}
                    required
                    disabled={disabled || organizations.isPending}
                    helperText={
                      !readOnly && !organizations.isPending && !senderOptions.length
                        ? 'ยังไม่มีหน่วยงานภายนอกที่เปิดใช้งานในข้อมูลหลัก'
                        : undefined
                    }
                  >
                    {registration ? (
                      <MenuItem value={registration.senderOrganizationId}>
                        {registration.senderOrganizationName}
                      </MenuItem>
                    ) : (
                      senderOptions.map(({ id: optionId, name }) => (
                        <MenuItem key={optionId} value={optionId}>
                          {name}
                        </MenuItem>
                      ))
                    )}
                  </Field.Select>
                  <Box
                    sx={{ ...fullRow, minWidth: 0, pt: 1.5, borderTop: 1, borderColor: 'divider' }}
                  >
                    <Typography
                      id="incoming-document-file-label"
                      component="h3"
                      variant="subtitle2"
                      sx={{ mb: 0.75 }}
                    >
                      ไฟล์หนังสือต้นฉบับ
                      {!readOnly && (
                        <Box component="span" sx={{ color: 'error.main' }}>
                          {' '}
                          *
                        </Box>
                      )}
                    </Typography>
                    {readOnly ? (
                      registration?.documentFile ? (
                        <Button
                          component="a"
                          href={`${endpoint}?id=${id}&download=1`}
                          variant="outlined"
                        >
                          ดาวน์โหลด {registration.documentFile.name}
                        </Button>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          ไม่มีไฟล์แนบ
                        </Typography>
                      )
                    ) : (
                      <Field.Upload
                        name="documentFile"
                        aria-labelledby="incoming-document-file-label"
                        disabled={disabled}
                        accept={Object.fromEntries(
                          INCOMING_DOCUMENT_TYPES.map((type) => [type, []])
                        )}
                        minSize={1}
                        maxSize={INCOMING_DOCUMENT_MAX_BYTES}
                        helperText={fileHint}
                        hideFilesRejected
                        onDrop={([file]) => {
                          if (file)
                            setValue('documentFile', file, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                        }}
                        onDropRejected={() => {
                          setError('documentFile', { message: `เลือกไฟล์ ${fileHint}` });
                        }}
                        onDelete={() => {
                          setValue('documentFile', null, { shouldDirty: true });
                          clearErrors('documentFile');
                        }}
                      />
                    )}
                  </Box>
                </RegistrationSection>

                <RegistrationSection compact title="ถึง / เรียน" disabled={disabled}>
                  {readOnly ? (
                    <Field.Text name="recipient" label="ถึง / เรียน" sx={fullRow} />
                  ) : (
                    <Field.Select
                      name="recipient"
                      label="ถึง / เรียน"
                      required
                      sx={fullRow}
                      disabled={disabled || recipients.isPending || recipients.isError}
                      helperText={
                        recipients.isPending
                          ? 'กำลังโหลดกลุ่มรายชื่อผู้รับหนังสือ…'
                          : recipients.isError
                            ? 'โหลดกลุ่มรายชื่อผู้รับหนังสือไม่สำเร็จ'
                            : undefined
                      }
                    >
                      {recipients.data?.length ? (
                        recipients.data.map(({ id: recipientId, name }) => (
                          <MenuItem key={recipientId} value={name}>
                            {name}
                          </MenuItem>
                        ))
                      ) : (
                        <MenuItem disabled>ไม่มีกลุ่มรายชื่อผู้รับหนังสือที่เปิดใช้งาน</MenuItem>
                      )}
                    </Field.Select>
                  )}
                </RegistrationSection>
                {selectedFile && !readOnly && (
                  <ReceiptStampCard
                    schoolName={stampRegistration.receiptStampSchoolName}
                    registrationNumber={stampRegistration.registrationNumber}
                    receivedDate={stampRegistration.receivedDate}
                    receivedTime={stampRegistration.receivedTime}
                    color={receiptStampColor}
                    position={receiptStampPosition}
                    disabled={disabled}
                    hint={
                      receiptStampPosition
                        ? 'ลากตราเพื่อย้ายตำแหน่ง เลขรับจริงจะออกเมื่อบันทึก'
                        : undefined
                    }
                    onChange={(position, color) => {
                      setReceiptStampPosition(position);
                      if (color) setReceiptStampColor(color);
                    }}
                  />
                )}
                {!readOnly && (
                  <IncomingBookProposalCard
                    schoolId={schoolId}
                    reviewerIds={reviewerIds}
                    subject={proposalSubject}
                    onChange={(ids, nextProposalSubject) => {
                      setReviewerIds(ids);
                      setProposalSubject(nextProposalSubject);
                    }}
                    disabled={disabled}
                  />
                )}
                <Card variant="outlined" sx={{ p: 2, minWidth: 0 }}>
                  <Stack spacing={2}>
                    <Typography component="h2" variant="h6">
                      ผู้รับเข้า/ส่งออก
                    </Typography>
                    <Box sx={documentPersonCardSx}>
                      <DocumentPerson
                        name={
                          registration?.registeredByName ||
                          user?.displayName ||
                          'บัญชีที่เข้าสู่ระบบ'
                        }
                        description="ผู้ลงทะเบียนรับ"
                        avatarUrl={
                          !readOnly || registration?.registeredBy === user?.id
                            ? (user?.avatar_url ?? user?.photoURL)
                            : undefined
                        }
                      />
                    </Box>
                  </Stack>
                </Card>
              </Stack>
            </RegistrationSections>
            <Dialog
              open={registrationOpen}
              onClose={() => setRegistrationOpen(false)}
              aria-labelledby={registrationDialogTitle}
              keepMounted
              fullWidth
              maxWidth="sm"
            >
              <DialogTitle id={registrationDialogTitle}>ข้อมูลทะเบียนรับ</DialogTitle>
              <DialogContent dividers>
                <Box
                  component="fieldset"
                  disabled={disabled}
                  sx={{
                    display: 'grid',
                    gap: 2,
                    gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
                    border: 0,
                    p: 0,
                    m: 0,
                    minWidth: 0,
                    pt: 2,
                  }}
                >
                  <Box
                    sx={{
                      ...fullRow,
                      bgcolor: 'background.neutral',
                      borderRadius: 1,
                      px: 1.5,
                      py: 1,
                    }}
                  >
                    <Typography component="div" variant="caption" color="text.secondary">
                      เลขทะเบียนรับ
                    </Typography>
                    <Typography variant="subtitle2" sx={{ mt: 0.25 }}>
                      {(readOnly ? registration?.registrationNumber : numberPreview.data) || '—'}
                    </Typography>
                    {!readOnly && (
                      <Typography
                        component="div"
                        variant="caption"
                        color="text.secondary"
                        sx={{ mt: 0.5 }}
                      >
                        {!canPreviewNumber
                          ? 'เลือกวันที่รับหนังสือเพื่อดูเลขถัดไป'
                          : numberPreview.isPending
                            ? 'กำลังโหลดเลขทะเบียนรับถัดไป…'
                            : numberPreview.isError
                              ? 'ระบบจะออกเลขเมื่อบันทึก'
                              : 'เลขนี้อาจเปลี่ยนเมื่อบันทึก'}
                      </Typography>
                    )}
                  </Box>
                  <Field.DatePicker
                    name="receivedDate"
                    slotProps={{ textField: { size: 'small' } }}
                    label="วันที่รับหนังสือ"
                    required
                    disabled={disabled}
                    format="DD/MM/YYYY"
                    onChange={(value) => changeDate('receivedDate', value)}
                  />
                  <Field.TimePicker
                    name="receivedTime"
                    label="เวลารับหนังสือ"
                    required
                    value={receivedTime ? dayjs(`2000-01-01T${receivedTime}`) : null}
                    onChange={(value) =>
                      setValue('receivedTime', value?.isValid() ? value.format('HH:mm') : '', {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    ampm={false}
                    format="HH:mm"
                    timeSteps={{ minutes: 1 }}
                    disabled={disabled}
                    slotProps={{ textField: { size: 'small' } }}
                  />
                  <Field.Select
                    name="documentTypeId"
                    label="ประเภทหนังสือ"
                    size="small"
                    required
                    disabled={disabled || types.isPending}
                    helperText={
                      !readOnly && !types.isPending && !documentTypes.length
                        ? 'ยังไม่มีประเภทหนังสือที่อนุญาตหน่วยงานภายนอก'
                        : undefined
                    }
                  >
                    {registration ? (
                      <MenuItem value={registration.documentTypeId}>
                        {registration.documentTypeName}
                      </MenuItem>
                    ) : (
                      documentTypes.map(({ id: optionId, name }) => (
                        <MenuItem key={optionId} value={optionId}>
                          {name}
                        </MenuItem>
                      ))
                    )}
                  </Field.Select>
                  <Field.Select
                    name="receivedChannel"
                    label="ช่องทางรับหนังสือ"
                    size="small"
                    required
                  >
                    {SelectOptions({ values: INCOMING_CHANNELS })}
                  </Field.Select>
                  <Field.Select name="urgencyLevel" label="ชั้นความเร็ว" size="small" required>
                    {SelectOptions({ values: INCOMING_URGENCY })}
                  </Field.Select>
                  <Field.Select
                    name="confidentialityLevel"
                    label="ชั้นความลับ"
                    size="small"
                    required
                  >
                    {SelectOptions({ values: INCOMING_CONFIDENTIALITY })}
                  </Field.Select>
                  <Box sx={{ ...fullRow, mt: 0.5 }}>
                    <Divider sx={{ mb: 2 }} />
                    <Typography component="h3" variant="subtitle1">
                      รายละเอียดและเอกสารอ้างอิง
                    </Typography>
                  </Box>
                  <Field.Text
                    name="description"
                    label="รายละเอียด / สรุปเนื้อหา"
                    multiline
                    minRows={3}
                    sx={fullRow}
                  />
                  <Field.Text
                    name="referenceDocuments"
                    label="หนังสืออ้างถึง"
                    multiline
                    minRows={2}
                  />
                  <Field.Text name="attachments" label="สิ่งที่ส่งมาด้วย" multiline minRows={2} />
                  <Field.DatePicker
                    name="dueDate"
                    label="กำหนดดำเนินการ"
                    disabled={disabled}
                    format="DD/MM/YYYY"
                    onChange={(value) => changeDate('dueDate', value)}
                    sx={{ alignSelf: 'start' }}
                  />
                  <Field.Text name="remark" label="หมายเหตุ" multiline minRows={1} />
                </Box>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setRegistrationOpen(false)}>ปิด</Button>
              </DialogActions>
            </Dialog>
            {(save.error || types.isError || organizations.isError) && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {save.error?.message || 'โหลดข้อมูลหลักไม่สำเร็จ'}
              </Alert>
            )}
          </Box>
        </Form>
      )}
    </RegistrationPage>
  );
}
