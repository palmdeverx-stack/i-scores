'use client';

import type {
  OutgoingRegistration,
  OutgoingDocumentOption,
  OutgoingRegistrationInput,
} from '../outgoing-registration-schema';

import dynamic from 'next/dynamic';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';

import { useAuthContext } from 'src/auth/hooks';

import { getSchoolDocumentTemplate } from '../document-catalog';
import { OutgoingRegistrationSchema } from '../outgoing-registration-schema';
import { getMyDocument, listExternalOrganizationOptions } from '../document-actions';
import { INCOMING_URGENCY, INCOMING_CONFIDENTIALITY } from '../incoming-registration-schema';
import {
  RegistrationPage,
  RegistrationSection,
  RegistrationPreview,
  RegistrationSections,
} from '../components/registration-layout';

const endpoint = '/api/documents/outgoing-registration';
const backPath = `${paths.admin.documents.externalCorrespondence}?direction=outgoing`;
const fullRow = { gridColumn: '1 / -1' };

const OutgoingDocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => (
    <RegistrationPreview label="หนังสือส่งภายนอก" emptyMessage="กำลังเตรียมพรีวิวเอกสาร…" />
  ),
});

type DocumentOption = OutgoingDocumentOption & { registration: OutgoingRegistration | null };

export function OutgoingRegistrationView({ id }: { id?: string }) {
  const { user } = useAuthContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const documents = useQuery({
    queryKey: ['outgoing-registration', user?.school_id, user?.id],
    queryFn: async (): Promise<DocumentOption[]> => {
      const response = await fetch(endpoint, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      return result.documents;
    },
  });
  const organizations = useQuery({
    queryKey: ['external-organization-options', user?.school_id],
    queryFn: listExternalOrganizationOptions,
    enabled: !id,
  });
  const methods = useForm<OutgoingRegistrationInput>({
    resolver: zodResolver(OutgoingRegistrationSchema),
    defaultValues: {
      documentId: '',
      organizationId: '',
      recipient: '',
      urgency: 'normal',
      confidentiality: 'normal',
      reference: '',
      attachments: '',
    },
  });
  const documentId = useWatch({ control: methods.control, name: 'documentId' });
  const selected = documents.data?.find((item) => item.id === (id ?? documentId));
  const preview = useQuery({
    queryKey: ['my-document', user?.school_id, user?.id, selected?.id],
    queryFn: ({ signal }) => getMyDocument(selected!.id, signal),
    enabled: Boolean(!id && user?.school_id && user?.id && selected),
  });
  const previewLabel = selected?.content?.documentTypeName || 'หนังสือส่งภายนอก';
  const registration = selected?.registration;
  const available = documents.data?.filter((item) => !item.registration) ?? [];
  const save = useMutation({
    mutationFn: async (values: OutgoingRegistrationInput) => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
    },
    onSuccess: async () => {
      toast.success('ลงทะเบียนหนังสือส่งแล้ว');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['outgoing-registration'] }),
        queryClient.invalidateQueries({ queryKey: ['my-documents'] }),
      ]);
      router.replace(backPath);
    },
  });
  const lockedFields = (
    <>
      <TextField label="เลขที่หนังสือ" value={selected?.document_number ?? '—'} disabled />
      <TextField label="ลงวันที่" value={selected?.content?.documentDate || '—'} disabled />
      <TextField
        label="ประเภทหนังสือ"
        value={selected?.content?.documentTypeName || '—'}
        disabled
        sx={fullRow}
      />
      <TextField
        label="เรื่อง"
        value={selected?.content?.subject || selected?.title || '—'}
        disabled
        sx={fullRow}
      />
    </>
  );
  const sourceFields = (
    <>
      <TextField
        label="ส่วนราชการเจ้าของเรื่อง"
        value={selected?.content?.department || '—'}
        disabled
      />
      <TextField
        label="ผู้ลงนาม"
        value={selected?.content?.signerNames?.join(', ') || selected?.content?.authorName || '—'}
        disabled
      />
    </>
  );

  const canSave = Boolean(!id && selected && !registration && organizations.data?.length);
  const submit = methods.handleSubmit((values) => {
    if (canSave && !save.isPending) save.mutate(values);
  });

  return (
    <RegistrationPage
      backPath={backPath}
      backLabel="กลับหน้าหนังสือรับ–ส่งภายนอก"
      title={id ? 'ข้อมูลทะเบียนหนังสือส่ง' : selected?.title || 'ลงทะเบียนหนังสือส่งภายนอก'}
      actions={
        !id && (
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
              variant="contained"
              loading={save.isPending}
              disabled={!canSave || save.isPending}
              onClick={submit}
            >
              ลงทะเบียนหนังสือส่ง
            </Button>
          </>
        )
      }
    >
      {documents.isPending ? (
        <Typography role="status">กำลังโหลดเอกสาร…</Typography>
      ) : documents.isError ? (
        <Alert severity="error">{documents.error.message}</Alert>
      ) : id && !registration ? (
        <Alert severity="warning">ไม่พบทะเบียนหนังสือส่ง</Alert>
      ) : (
        <Form methods={methods} onSubmit={submit}>
          <Box sx={{ display: 'grid', gap: 3 }}>
            <RegistrationSections withSidebar={!id}>
              {!id &&
                (preview.data?.content ? (
                  <Card variant="outlined" sx={{ minWidth: 0 }}>
                    <OutgoingDocumentPreview
                      content={preview.data.content}
                      template={getSchoolDocumentTemplate(preview.data.template_slug) ?? undefined}
                      title={preview.data.title}
                      label={previewLabel}
                      hidePageLabels
                    />
                  </Card>
                ) : (
                  <RegistrationPreview
                    label={previewLabel}
                    emptyMessage={
                      !selected
                        ? 'เลือกเอกสารที่อนุมัติครบแล้วเพื่อดูพรีวิว'
                        : preview.isPending
                          ? 'กำลังโหลดพรีวิวเอกสาร…'
                          : 'เอกสารฉบับนี้ยังไม่มีเนื้อหาสำหรับพรีวิว'
                    }
                  >
                    {preview.isError && (
                      <Alert
                        severity="error"
                        action={<Button onClick={() => void preview.refetch()}>ลองใหม่</Button>}
                      >
                        {preview.error.message}
                      </Alert>
                    )}
                  </RegistrationPreview>
                ))}
              <Box
                component={id ? 'div' : 'aside'}
                aria-label={id ? undefined : 'ข้อมูลทะเบียนส่ง'}
                sx={{ display: id ? 'contents' : 'grid', gap: 2, minWidth: 0 }}
              >
                <RegistrationSection compact={!id} title="ข้อมูลหนังสือ" disabled={save.isPending}>
                  {!id && (
                    <Field.Select
                      name="documentId"
                      label="เอกสารที่อนุมัติครบแล้ว"
                      required
                      sx={fullRow}
                      disabled={!available.length}
                      helperText={
                        !available.length
                          ? 'ยังไม่มีเอกสารที่อนุมัติครบและรอลงทะเบียนส่ง'
                          : undefined
                      }
                      onChange={(event) => {
                        const item = available.find((option) => option.id === event.target.value);
                        methods.setValue('documentId', String(event.target.value), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        methods.setValue('recipient', item?.content?.recipient ?? '', {
                          shouldDirty: true,
                        });
                        methods.setValue('organizationId', '', { shouldDirty: true });
                      }}
                    >
                      {available.map((item) => (
                        <MenuItem key={item.id} value={item.id} sx={{ whiteSpace: 'normal' }}>
                          {[item.document_number, item.title].filter(Boolean).join(' · ')}
                        </MenuItem>
                      ))}
                    </Field.Select>
                  )}
                  {lockedFields}
                  {registration ? (
                    <>
                      <TextField
                        label="ชั้นความเร็ว"
                        value={
                          INCOMING_URGENCY[registration.urgency as keyof typeof INCOMING_URGENCY]
                        }
                        disabled
                      />
                      <TextField
                        label="ชั้นความลับ"
                        value={
                          INCOMING_CONFIDENTIALITY[
                            registration.confidentiality as keyof typeof INCOMING_CONFIDENTIALITY
                          ]
                        }
                        disabled
                      />
                    </>
                  ) : (
                    <>
                      <Field.Select name="urgency" label="ชั้นความเร็ว">
                        {Object.entries(INCOMING_URGENCY).map(([key, label]) => (
                          <MenuItem key={key} value={key}>
                            {label}
                          </MenuItem>
                        ))}
                      </Field.Select>
                      <Field.Select name="confidentiality" label="ชั้นความลับ">
                        {Object.entries(INCOMING_CONFIDENTIALITY).map(([key, label]) => (
                          <MenuItem key={key} value={key}>
                            {label}
                          </MenuItem>
                        ))}
                      </Field.Select>
                    </>
                  )}
                </RegistrationSection>
                <RegistrationSection
                  compact={!id}
                  title="หน่วยงานปลายทาง"
                  disabled={save.isPending}
                >
                  {registration ? (
                    <>
                      <TextField
                        label="ถึงหน่วยงาน"
                        value={registration.organizationName}
                        disabled
                        sx={fullRow}
                      />
                      <TextField
                        label="เรียน"
                        value={registration.recipient}
                        disabled
                        sx={fullRow}
                      />
                      <TextField
                        label="อ้างถึง"
                        value={registration.reference || '—'}
                        disabled
                        sx={fullRow}
                      />
                      <TextField
                        label="สิ่งที่ส่งมาด้วย"
                        value={registration.attachments || '—'}
                        disabled
                        sx={fullRow}
                      />
                    </>
                  ) : (
                    <>
                      <Field.Select
                        name="organizationId"
                        label="ถึงหน่วยงาน"
                        required
                        sx={fullRow}
                        disabled={!organizations.data?.length}
                        helperText={
                          organizations.isError
                            ? 'โหลดหน่วยงานปลายทางไม่สำเร็จ'
                            : organizations.isSuccess && !organizations.data.length
                              ? 'ยังไม่มีหน่วยงานภายนอกที่เปิดใช้งาน'
                              : undefined
                        }
                      >
                        {(organizations.data ?? []).map(({ id: organizationId, name }) => (
                          <MenuItem key={organizationId} value={organizationId}>
                            {name}
                          </MenuItem>
                        ))}
                      </Field.Select>
                      <Field.Text name="recipient" label="เรียน" required sx={fullRow} />
                      <Field.Text name="reference" label="อ้างถึง" sx={fullRow} />
                      <Field.Text name="attachments" label="สิ่งที่ส่งมาด้วย" sx={fullRow} />
                    </>
                  )}
                </RegistrationSection>
                <RegistrationSection
                  compact={!id}
                  title="ข้อมูลจากเอกสารที่อนุมัติแล้ว"
                  disabled={save.isPending}
                  fullWidth
                >
                  {sourceFields}
                  {selected && (
                    <Box sx={fullRow}>
                      <Button
                        component={RouterLink}
                        href={`${paths.admin.documents.my}/${selected.id}/preview`}
                        target="_blank"
                        rel="noopener"
                        variant="outlined"
                        size="small"
                      >
                        พรีวิวเอกสารต้นฉบับ
                      </Button>
                    </Box>
                  )}
                </RegistrationSection>
              </Box>
            </RegistrationSections>
            {save.error && <Alert severity="error">{save.error.message}</Alert>}
          </Box>
        </Form>
      )}
    </RegistrationPage>
  );
}
