'use client';

import type { Dayjs } from 'dayjs';
import type {
  IncomingRegistration,
  IncomingRegistrationInput,
} from '../incoming-registration-schema';

import dayjs from 'dayjs';
import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { allowsExternalOrganizations } from 'src/lib/document-types';

import { Upload } from 'src/components/upload';
import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';

import { useAuthContext } from 'src/auth/hooks';

import { listDocumentTypeOptions, listExternalOrganizationOptions } from '../document-actions';
import {
  RegistrationPage,
  RegistrationSection,
  RegistrationActions,
  RegistrationSections,
} from '../components/registration-layout';
import {
  INCOMING_URGENCY,
  INCOMING_CHANNELS,
  INCOMING_DOCUMENT_TYPES,
  INCOMING_CONFIDENTIALITY,
  IncomingRegistrationSchema,
  INCOMING_DOCUMENT_MAX_BYTES,
} from '../incoming-registration-schema';

const backPath = paths.admin.documents.externalCorrespondence;
const endpoint = '/api/documents/incoming-registration';

const defaults: IncomingRegistrationInput = {
  registrationNumber: '',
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
  const [requestId] = useState(() => crypto.randomUUID());
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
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

  const methods = useForm({
    resolver: zodResolver(IncomingRegistrationSchema),
    defaultValues: {
      ...defaults,
      receivedDate: dayjs().format('YYYY-MM-DD'),
      receivedTime: dayjs().format('HH:mm'),
    },
  });
  const { reset, getValues, setValue } = methods;

  useEffect(() => {
    if (registration) reset(registration);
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
    mutationFn: async (values: IncomingRegistrationInput) => {
      const form = new FormData();
      form.set('id', requestId);
      form.set('registration', JSON.stringify(values));
      if (documentFile) form.set('documentFile', documentFile);
      const response = await fetch(endpoint, { method: 'POST', body: form });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message ?? 'บันทึกหนังสือรับไม่สำเร็จ');
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['my-documents'] });
      toast.success('ลงทะเบียนหนังสือรับแล้ว');
      router.push(backPath);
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
  const senderOptions = organizations.data ?? [];
  const disabled = readOnly || save.isPending;

  return (
    <RegistrationPage
      backPath={backPath}
      title={readOnly ? 'ข้อมูลหนังสือรับภายนอก' : 'สร้างหนังสือรับภายนอก'}
    >
      {readOnly && !registration ? (
        <Alert severity={existing.isPending ? 'info' : 'error'}>
          {existing.isPending ? 'กำลังโหลดหนังสือรับ…' : 'ไม่พบทะเบียนหนังสือรับ'}
        </Alert>
      ) : (
        <Form
          methods={methods}
          onSubmit={methods.handleSubmit((values) => {
            if (!disabled) save.mutate(values);
          })}
        >
          <Box sx={{ display: 'grid', gap: 3 }}>
            <RegistrationSections>
              <RegistrationSection title="ข้อมูลทะเบียนรับ" disabled={disabled}>
                <Field.Text name="registrationNumber" label="เลขทะเบียนรับ" required sx={fullRow} />
                <Field.DatePicker
                  name="receivedDate"
                  label="วันที่รับหนังสือ"
                  required
                  disabled={disabled}
                  format="DD/MM/YYYY"
                  onChange={(value) => changeDate('receivedDate', value)}
                />
                <Controller
                  name="receivedTime"
                  control={methods.control}
                  render={({ field, fieldState: { error } }) => (
                    <TimePicker
                      label="เวลารับหนังสือ"
                      name={field.name}
                      inputRef={field.ref}
                      value={field.value ? dayjs(`2000-01-01T${field.value}`) : null}
                      onChange={(value) => {
                        field.onChange(value?.isValid() ? value.format('HH:mm') : '');
                      }}
                      ampm={false}
                      format="HH:mm"
                      timeSteps={{ minutes: 1 }}
                      disabled={disabled}
                      slotProps={{
                        textField: {
                          required: true,
                          onBlur: field.onBlur,
                          error: Boolean(error),
                          helperText: error?.message,
                        },
                      }}
                    />
                  )}
                />
                <Field.Select
                  name="documentTypeId"
                  label="ประเภทหนังสือ"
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
                <Field.Select name="receivedChannel" label="ช่องทางรับหนังสือ" required>
                  {SelectOptions({ values: INCOMING_CHANNELS })}
                </Field.Select>
                <Field.Select name="urgencyLevel" label="ชั้นความเร็ว" required>
                  {SelectOptions({ values: INCOMING_URGENCY })}
                </Field.Select>
                <Field.Select name="confidentialityLevel" label="ชั้นความลับ" required>
                  {SelectOptions({ values: INCOMING_CONFIDENTIALITY })}
                </Field.Select>
              </RegistrationSection>
              <RegistrationSection title="ข้อมูลหนังสือ" disabled={disabled}>
                <Field.Text name="documentNumber" label="เลขที่หนังสือ (ตามเอกสาร)" />
                <Field.DatePicker
                  name="documentDate"
                  label="ลงวันที่"
                  required
                  disabled={disabled}
                  format="DD/MM/YYYY"
                  onChange={(value) => changeDate('documentDate', value)}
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
                <Field.Text name="recipient" label="ถึง / เรียน" required sx={fullRow} />
                <Field.Text name="subject" label="เรื่อง" required sx={fullRow} />
              </RegistrationSection>
              <RegistrationSection title="รายละเอียดและเอกสารอ้างอิง" disabled={disabled}>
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
                />
                <Field.Text name="remark" label="หมายเหตุ" multiline minRows={2} sx={fullRow} />
              </RegistrationSection>
              <RegistrationSection title="ไฟล์แนบและผู้ลงทะเบียน" disabled={disabled}>
                <Box sx={{ minWidth: 0, ...fullRow }}>
                  <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
                    ไฟล์หนังสือต้นฉบับ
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
                    <Upload
                      value={documentFile}
                      disabled={disabled}
                      accept={Object.fromEntries(INCOMING_DOCUMENT_TYPES.map((type) => [type, []]))}
                      minSize={1}
                      maxSize={INCOMING_DOCUMENT_MAX_BYTES}
                      error={Boolean(fileError)}
                      helperText={fileError}
                      hideFilesRejected
                      onDropAccepted={([file]) => {
                        setDocumentFile(file);
                        setFileError('');
                      }}
                      onDropRejected={() => {
                        setFileError('เลือกไฟล์ PDF, JPG หรือ PNG ขนาดไม่เกิน 4 MB');
                      }}
                      onDelete={() => {
                        setDocumentFile(null);
                        setFileError('');
                      }}
                      placeholder={
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" fontWeight={600}>
                            ลากไฟล์มาวาง หรือคลิกเพื่อเลือกไฟล์
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            PDF, JPG หรือ PNG ขนาดไม่เกิน 4 MB
                          </Typography>
                        </Box>
                      }
                    />
                  )}
                </Box>
                <Typography color="text.secondary" variant="body2" sx={fullRow}>
                  ผู้ลงทะเบียนรับ{' '}
                  {registration?.registeredByName || user?.displayName || 'บัญชีที่เข้าสู่ระบบ'}
                </Typography>
              </RegistrationSection>
            </RegistrationSections>
            {(save.error || types.isError || organizations.isError) && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {save.error?.message || 'โหลดข้อมูลหลักไม่สำเร็จ'}
              </Alert>
            )}
            {!readOnly && (
              <RegistrationActions
                backPath={backPath}
                label="บันทึกทะเบียนรับ"
                saving={save.isPending}
              />
            )}
          </Box>
        </Form>
      )}
    </RegistrationPage>
  );
}
