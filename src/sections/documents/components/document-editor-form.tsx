'use client';

import type { ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type { FieldErrors, FieldPathValues } from 'react-hook-form';
import type { UserDocument } from '../document-actions';
import type { SchoolProfile } from 'src/sections/school/school-actions';

import { z } from 'zod';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch, useFieldArray, useFormContext } from 'react-hook-form';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Menu from '@mui/material/Menu';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemText from '@mui/material/ListItemText';
import ListItemIcon from '@mui/material/ListItemIcon';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import ListItemButton from '@mui/material/ListItemButton';

import { fData } from 'src/utils/format-number';

import { documentEditorText } from 'src/lib/document-rich-text';
import { getDocumentDirectiveSteps } from 'src/lib/document-directive-plan';
import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';
import {
  DEFAULT_DOCUMENT_FONT_SIZE,
  DEFAULT_DOCUMENT_LINE_HEIGHT,
  DEFAULT_DOCUMENT_PARAGRAPH_AFTER,
} from 'src/lib/document-text-format';

import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';
import { editorClasses } from 'src/components/editor/classes';
import { RHFEditor } from 'src/components/hook-form/rhf-editor';
import {
  RemixIcon,
  RiAddLine,
  RiCloseLine,
  RiMore2Line,
  RiPencilLine,
  RiArrowUpLine,
  RiDownloadLine,
  RiFileTextLine,
  RiArrowDownLine,
} from 'src/components/remix-icon';

import { listDocumentSignatureRoleOptions } from 'src/sections/document-master/document-signature-role-actions';

import { DocumentSignerDialog } from './document-signer-dialog';
import { DocumentDetailsDialog } from './document-details-dialog';
import { DocumentDirectiveCard } from './document-directive-card';
import { SCHOOL_DOCUMENT_TEMPLATES, getSchoolDocumentTemplate } from '../document-catalog';
import { createMyDocument, updateMyDocument, listDocumentSigners } from '../document-actions';
import {
  DOCUMENT_ATTACHMENT_LIMIT,
  DOCUMENT_ATTACHMENT_TYPES,
  INCOMING_DOCUMENT_MAX_BYTES,
} from '../incoming-registration-schema';
import {
  templateDocumentHtml,
  MAX_DOCUMENT_SIGNERS,
  DocumentContentSchema,
  documentSignatureHtml,
  templateDocumentContent,
  getDocumentSigningError,
  documentSignatureSlotHtml,
} from '../document-content';

const Preview = dynamic(() => import('./editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิว…</Typography>,
});

const createDocumentEditorSchema = (tooManyAttachments: string, attachmentsTooLarge: string) =>
  z.object({
    templateSlug: z.string(),
    issueNumber: z.boolean(),
    title: z
      .string()
      .trim()
      .min(1, 'กรุณากรอกชื่อเอกสาร')
      .max(200, 'ชื่อเอกสารต้องไม่เกิน 200 ตัวอักษร'),
    purpose: z.string().trim().max(1000),
    content: DocumentContentSchema.superRefine(({ signers }, context) => {
      signers?.forEach(({ name, role }, index) => {
        if (name.trim() && !role) {
          context.addIssue({
            code: 'custom',
            path: ['signers', index, 'role'],
            message: 'กรุณาเลือกหน้าที่ในการลงนาม',
          });
        }
      });
    }),
    attachmentFiles: z
      .array(z.instanceof(File))
      .max(DOCUMENT_ATTACHMENT_LIMIT, tooManyAttachments)
      .refine(
        (files) => files.reduce((sum, file) => sum + file.size, 0) <= INCOMING_DOCUMENT_MAX_BYTES,
        {
          message: attachmentsTooLarge,
        }
      ),
  });
type Values = z.infer<ReturnType<typeof createDocumentEditorSchema>>;
type SignerValue = NonNullable<Values['content']['signers']>[number];

const documentDetailsFields = [
  'title',
  'issueNumber',
  'content.documentTypeId',
  'content.documentTypeName',
  'content.documentDate',
  'content.subject',
  'content.urgencyLevel',
  'content.confidentialityLevel',
  'content.department',
  'content.recipient',
  'content.externalOrganizationId',
  'content.externalOrganizationName',
  'content.source',
  'content.organizationLogoUrl',
] as const;

const additionalDetailsFields = [
  'content.dueDate',
  'content.requireAcknowledgement',
  'content.references',
  'content.remark',
] as const;

function DocumentSigningWarning() {
  const { control } = useFormContext<Values>();
  const [bodyHtml, signers] = useWatch({
    control,
    name: ['content.bodyHtml', 'content.signers'],
  });
  const message = getDocumentSigningError({ bodyHtml, signers });

  return message ? (
    <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>
      {message}
    </Alert>
  ) : null;
}

const documentPersonCardSx = {
  gridColumn: '1 / -1',
  minWidth: 0,
  p: 1,
  border: 1,
  borderColor: 'divider',
  borderRadius: 1,
} as const;

function DocumentPerson({
  name,
  description,
  avatarUrl,
}: {
  name: string;
  description: string;
  avatarUrl?: string | null;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Avatar
        src={avatarUrl || undefined}
        alt=""
        aria-hidden
        slotProps={{ img: { loading: 'lazy', referrerPolicy: 'no-referrer' } }}
        sx={{ width: 28, height: 28, '& .MuiAvatar-fallback': { width: 17, height: 17 } }}
      />
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography variant="subtitle2">{name}</Typography>
        <Typography variant="caption" component="div" color="text.secondary">
          {description}
        </Typography>
      </Box>
    </Box>
  );
}

export function DocumentEditorForm({
  heading,
  adminCreate,
  document,
  initialTemplate,
  defaultTemplateSlug,
  initialDocumentType,
  school,
  authorName,
  authorAvatarUrl,
  onSaved,
  onCancel,
}: {
  heading: (action?: ReactNode, title?: string, description?: string) => ReactNode;
  adminCreate: boolean;
  document?: UserDocument;
  initialTemplate?: string;
  defaultTemplateSlug?: string;
  initialDocumentType?: string;
  school: SchoolProfile;
  authorName: string;
  authorAvatarUrl?: string | null;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation('common');
  const schema = useMemo(
    () =>
      createDocumentEditorSchema(
        t('documentAttachments.tooMany'),
        t('documentAttachments.tooLarge')
      ),
    [t]
  );
  const client = useQueryClient();
  const readOnly = Boolean(document && !['draft', 'reserved'].includes(document.status));
  const signers = useQuery({
    queryKey: ['document-signers', school.id],
    queryFn: ({ signal }) => listDocumentSigners(signal),
    enabled: !readOnly,
  });
  const signatureRoles = useQuery({
    queryKey: [DOCUMENT_SIGNATURE_ROLES_QUERY_KEY, school.id, 'options'],
    queryFn: ({ signal }) => listDocumentSignatureRoleOptions(signal),
  });
  const [today] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10));
  const initial =
    getSchoolDocumentTemplate(document?.template_slug ?? initialTemplate ?? '') ??
    getSchoolDocumentTemplate(defaultTemplateSlug ?? '') ??
    undefined;
  const appliedTemplate = !document && initial?.slug === initialTemplate ? initial : undefined;
  const defaults = {
    templateSlug: initial?.slug ?? '',
    issueNumber: false,
    title: document?.title ?? appliedTemplate?.name ?? '',
    purpose: document?.purpose ?? '',
    attachmentFiles: [],
    content:
      document?.content ??
      templateDocumentContent(
        initial,
        school.name,
        school.document_prefix ?? '',
        '',
        document?.planned_date ?? today
      ),
  };
  if (document?.status === 'reserved' && !document.content) {
    defaults.content = {
      ...defaults.content,
      subject: document.title,
    };
  }
  const recipient = document?.content?.recipient ?? '';
  defaults.content = {
    ...defaults.content,
    ...(!document?.content && { pageMargin: 'normal' }),
    recipient,
    authorPosition: document?.content?.authorPosition ?? '',
    signers: (
      defaults.content.signers ??
      (defaults.content.authorName.trim()
        ? [
            {
              personId: defaults.content.authorId,
              name: defaults.content.authorName,
              position: defaults.content.authorPosition,
              role: defaults.content.signatureRole ?? '',
            },
          ]
        : [])
    ).filter(({ name }) => name.trim()),
    body: document?.content ? defaults.content.body : '',
    bodyHtml: document?.content
      ? documentEditorText(
          defaults.content.bodyHtml ?? defaults.content.body,
          defaults.content.bodyHtml === undefined ? undefined : 'html',
          true
        )
      : appliedTemplate
        ? templateDocumentHtml(appliedTemplate, {
            ...defaults.content,
            recipient,
            documentNumber: document?.document_number ?? '',
          })
        : '',
    sections: document?.content ? defaults.content.sections : [],
    urgencyLevel: defaults.content.urgencyLevel ?? 'normal',
    confidentialityLevel: defaults.content.confidentialityLevel ?? 'normal',
    requireAcknowledgement: defaults.content.requireAcknowledgement ?? false,
    source: defaults.content.source ?? 'internal',
    organizationLogoUrl: defaults.content.organizationLogoUrl ?? '',
    documentTypeId:
      defaults.content.documentTypeId ??
      (!document && z.uuid().safeParse(initialDocumentType).success ? initialDocumentType : ''),
    externalOrganizationId: defaults.content.externalOrganizationId ?? '',
    documentNumber: document?.document_number ?? '',
  };
  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
    mode: 'onSubmit',
  });
  const {
    fields: signerRows,
    append: appendSigner,
    remove: removeSigner,
    move: moveSigner,
  } = useFieldArray({
    control: methods.control,
    name: 'content.signers',
  });
  const signerValues = useWatch({ control: methods.control, name: 'content.signers' }) ?? [];
  const directivePlan = useWatch({ control: methods.control, name: 'content.directivePlan' });
  const availableSigners = signers.data ?? [];
  const documentTitle = useWatch({ control: methods.control, name: 'title' });
  const documentDescription = useWatch({ control: methods.control, name: 'purpose' });
  const hasDocumentTitle = Boolean(documentTitle.trim());
  const documentNameAction = hasDocumentTitle ? 'แก้ไขชื่อเอกสาร' : 'เพิ่มชื่อเอกสาร';
  const slug = useWatch({ control: methods.control, name: 'templateSlug' });
  const pageOrientation = useWatch({ control: methods.control, name: 'content.pageOrientation' });
  const pageSize = useWatch({ control: methods.control, name: 'content.pageSize' });
  const pageColor = useWatch({ control: methods.control, name: 'content.pageColor' });
  const pageMargin = useWatch({ control: methods.control, name: 'content.pageMargin' });
  const pageFooter = useWatch({ control: methods.control, name: 'content.pageFooter' });
  const pageHeader = useWatch({ control: methods.control, name: 'content.pageHeader' });
  const verticalMargins = useWatch({
    control: methods.control,
    name: 'content.pageVerticalMargins',
  });
  const horizontalMargins = useWatch({
    control: methods.control,
    name: 'content.pageHorizontalMargins',
  });
  const sections = useWatch({ control: methods.control, name: 'content.sections' });
  const memo = slug === 'memo';
  const [preview, setPreview] = useState<Values | null>(null);
  const [bodyEditorVersion, setBodyEditorVersion] = useState(0);
  const [bodyEditor, setBodyEditor] = useState<Editor | null>(null);
  const [detailsSnapshot, setDetailsSnapshot] = useState<FieldPathValues<
    Values,
    typeof documentDetailsFields
  > | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<string | null>(null);
  const [removeTemplateOpen, setRemoveTemplateOpen] = useState(false);
  const pendingAttachments = useWatch({ control: methods.control, name: 'attachmentFiles' });
  const additionalDetails = useWatch({ control: methods.control, name: additionalDetailsFields });
  const [additionalDetailsSnapshot, setAdditionalDetailsSnapshot] = useState<FieldPathValues<
    Values,
    typeof additionalDetailsFields
  > | null>(null);
  const [dueDate, acknowledgement, references, remark] =
    additionalDetailsSnapshot ?? additionalDetails;
  const additionalDetailsSummary = [
    { label: 'กำหนดดำเนินการ', value: dueDate?.split('-').reverse().join('/') },
    { label: 'การรับทราบ', value: acknowledgement ? 'ต้องการให้รับทราบ' : '' },
    { label: 'หนังสืออ้างถึง', value: references?.trim() },
    { label: 'หมายเหตุ', value: remark?.trim() },
  ].filter(({ value }) => value);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [showSigningWarning, setShowSigningWarning] = useState(false);
  const [signerMenu, setSignerMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [signerDialog, setSignerDialog] = useState<{
    index: number | null;
    value?: SignerValue;
  } | null>(null);
  function editSigner(index: number) {
    const value = methods.getValues('content.signers')?.[index];
    if (value) setSignerDialog({ index, value });
  }
  const currentTemplate = getSchoolDocumentTemplate(slug);

  function confirmTemplateRemoval() {
    setPendingTemplate(null);
    setRemoveTemplateOpen(true);
  }

  function changeTemplate() {
    const template = pendingTemplate ? getSchoolDocumentTemplate(pendingTemplate) : undefined;
    if (template) {
      const current = methods.getValues('content');
      const content = {
        ...current,
        ...templateDocumentContent(
          template,
          school.name,
          school.document_prefix ?? '',
          current.authorName,
          today
        ),
        recipient: current.recipient,
        authorPosition: current.authorPosition,
        reviewText: current.reviewText,
        approverName: current.approverName,
        approverPosition: current.approverPosition,
        documentNumber: document?.document_number ?? '',
        directivePlan: current.directivePlan,
      };
      methods.reset({
        templateSlug: template.slug,
        issueNumber: methods.getValues('issueNumber'),
        title: template.name,
        purpose: '',
        attachmentFiles: methods.getValues('attachmentFiles'),
        content: {
          ...content,
          body: '',
          bodyHtml: templateDocumentHtml(template, content),
          sections: [],
        },
      });
      setBodyEditor(null);
      setBodyEditorVersion((version) => version + 1);
      setPreview(null);
    }
    setPendingTemplate(null);
  }
  function removeTemplateContent() {
    if (currentTemplate) {
      const { subject } = templateDocumentContent(currentTemplate);
      if (methods.getValues('title') === currentTemplate.name) {
        methods.setValue('title', '', { shouldDirty: true });
      }
      if (methods.getValues('content.subject') === subject) {
        methods.setValue('content.subject', '', { shouldDirty: true });
      }
    }
    methods.setValue('templateSlug', '', { shouldDirty: true });
    methods.setValue('content.body', '', { shouldDirty: true });
    methods.setValue('content.bodyHtml', '', { shouldDirty: true });
    setBodyEditor(null);
    setBodyEditorVersion((version) => version + 1);
    setPreview(null);
    setRemoveTemplateOpen(false);
  }

  function openDetails() {
    const values = methods.getValues(documentDetailsFields);
    setDetailsSnapshot((current) => current ?? values);
  }

  function cancelDetails() {
    if (detailsSnapshot) {
      documentDetailsFields.forEach((name, index) => {
        const previousValue = detailsSnapshot[index];
        if (methods.getValues(name) !== previousValue) {
          methods.setValue(name, previousValue, { shouldDirty: true });
        }
      });
      methods.clearErrors(documentDetailsFields);
    }
    setDetailsSnapshot(null);
  }

  function closeDetails() {
    setDetailsSnapshot(null);
    const title = methods.getValues('title').trim() || 'เอกสาร';
    setPreview((current) => (current && current.title !== title ? { ...current, title } : current));
  }

  function openAdditionalDetails() {
    setAdditionalDetailsSnapshot(methods.getValues(additionalDetailsFields));
  }

  function cancelAdditionalDetails() {
    if (!additionalDetailsSnapshot) return;
    additionalDetailsFields.forEach((name, index) => {
      const value = additionalDetailsSnapshot[index];
      if (methods.getValues(name) !== value) methods.setValue(name, value, { shouldDirty: true });
    });
    methods.clearErrors(additionalDetailsFields);
    setAdditionalDetailsSnapshot(null);
  }

  function onInvalid(errors: FieldErrors<Values>) {
    const content = errors.content;
    if (
      errors.title ||
      content?.source ||
      content?.documentTypeId ||
      content?.externalOrganizationId ||
      content?.organizationLogoUrl ||
      content?.department ||
      content?.documentDate ||
      content?.subject ||
      content?.recipient ||
      content?.urgencyLevel ||
      content?.confidentialityLevel
    ) {
      openDetails();
      return;
    }
    if (
      adminCreate &&
      !readOnly &&
      (content?.dueDate ||
        content?.requireAcknowledgement ||
        content?.references ||
        content?.remark)
    ) {
      openAdditionalDetails();
      return;
    }
    if (adminCreate && errors.attachmentFiles) {
      setAttachmentsOpen(true);
      return;
    }
    const invalidSigner = signerRows.findIndex((_, index) => content?.signers?.[index]);
    if (!readOnly && invalidSigner >= 0) editSigner(invalidSigner);
  }

  const previewPdf = methods.handleSubmit(
    (values) => setPreview(values),
    (errors) => {
      const values = methods.getValues();
      if (errors.title && !values.title.trim()) {
        const result = schema.safeParse({ ...values, title: 'เอกสาร' });
        if (result.success) {
          setPreview(result.data);
          return;
        }
      }
      onInvalid(errors);
    }
  );

  const mutation = useMutation({
    mutationFn: ({ attachmentFiles, content, ...values }: Values) => {
      const selected = (content.signers ?? []).filter(({ name }) => name.trim());
      const first = selected[0];
      const payload = {
        ...values,
        content: {
          ...content,
          signers: selected,
          authorId: first?.personId,
          authorName: first?.name ?? '',
          authorPosition: first?.position ?? '',
          signatureRole: first?.role ?? '',
        },
      };
      return document
        ? updateMyDocument(document.id, payload)
        : createMyDocument(payload, attachmentFiles);
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async (saved) => {
      toast.success(document ? 'บันทึกการแก้ไขเอกสารแล้ว' : 'สร้างเอกสารฉบับร่างแล้ว');
      if (saved.document_number) {
        methods.setValue('content.documentNumber', saved.document_number);
        methods.setValue('issueNumber', false);
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['school', school.id] }),
      ]);
      onSaved(saved.id);
    },
  });
  const documentActions = (
    <>
      {!readOnly && (
        <Button type="submit" variant="contained" color="primary" loading={mutation.isPending}>
          {document?.status === 'reserved' ? 'บันทึกเนื้อหาโดยใช้เลขที่จอง' : 'บันทึกฉบับร่าง'}
        </Button>
      )}
    </>
  );

  const templateAction = currentTemplate ? (
    <Chip
      label={currentTemplate.name}
      variant="soft"
      color="primary"
      disabled={mutation.isPending}
      aria-haspopup={readOnly ? undefined : 'dialog'}
      onClick={readOnly ? undefined : () => setPendingTemplate(slug)}
      onDelete={readOnly ? undefined : confirmTemplateRemoval}
      sx={{ alignSelf: 'center', maxWidth: '100%' }}
    />
  ) : (
    <Button
      type="button"
      variant="outlined"
      aria-haspopup="dialog"
      onClick={() => setPendingTemplate(slug)}
      disabled={readOnly || mutation.isPending}
      endIcon={<RemixIcon icon="eva:chevron-down-fill" />}
    >
      เลือกแม่แบบ
    </Button>
  );
  const previewActions = (
    <>
      <Button type="button" variant="outlined" onClick={previewPdf}>
        {preview ? 'อัปเดตพรีวิวเอกสาร' : 'พรีวิวเอกสาร'}
      </Button>
      {preview && (
        <Button type="button" color="inherit" onClick={() => setPreview(null)}>
          ปิดพรีวิว
        </Button>
      )}
    </>
  );

  const dueDateField = (
    <Field.DatePicker
      name="content.dueDate"
      label="กำหนดดำเนินการ"
      format="DD/MM/YYYY"
      disabled={readOnly || mutation.isPending}
      onChange={(value) =>
        methods.setValue('content.dueDate', value ? value.format('YYYY-MM-DD') : '', {
          shouldDirty: true,
          shouldValidate: true,
        })
      }
      slotProps={{ textField: { fullWidth: true } }}
    />
  );

  const acknowledgementField = (
    <Field.Switch
      name="content.requireAcknowledgement"
      label="ต้องการให้รับทราบ"
      labelPlacement="start"
      disabled={readOnly || mutation.isPending}
      sx={{ flex: 1, justifyContent: 'space-between', gap: 1 }}
      slotProps={{
        wrapper: {
          sx: {
            display: 'flex',
            minHeight: 56,
            px: adminCreate ? 0 : 1.5,
            ...(!adminCreate && { border: 1, borderColor: 'divider', borderRadius: 1 }),
          },
        },
      }}
    />
  );

  const savedAttachments = document?.content?.attachmentFiles ?? [];
  const attachmentUrl = (fileId: string) =>
    `/api/documents/${encodeURIComponent(document?.id ?? '')}?attachment=${encodeURIComponent(fileId)}`;

  function removePendingAttachment(file: File | string) {
    methods.setValue(
      'attachmentFiles',
      methods.getValues('attachmentFiles').filter((item) => item !== file),
      { shouldDirty: true, shouldValidate: true }
    );
  }

  const documentCards = (
    <>
      <Card
        component="fieldset"
        aria-labelledby="document-additional-details-title"
        disabled={readOnly || mutation.isPending}
        variant="outlined"
        sx={{ m: 0, p: 0, minWidth: 0 }}
      >
        {adminCreate ? (
          <Box
            sx={{
              p: 2,
              display: 'grid',
              gap: 2.5,
              gridTemplateColumns: 'minmax(0, 1fr)',
            }}
          >
            <Box
              sx={{
                gridColumn: '1 / -1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Typography id="document-additional-details-title" component="h2" variant="h6">
                รายละเอียดอื่น ๆ
              </Typography>
              {!readOnly && (
                <Button
                  type="button"
                  size="small"
                  startIcon={
                    additionalDetailsSummary.length ? (
                      <RiPencilLine size={16} />
                    ) : (
                      <RiAddLine size={16} />
                    )
                  }
                  aria-haspopup="dialog"
                  disabled={mutation.isPending}
                  onClick={openAdditionalDetails}
                >
                  {additionalDetailsSummary.length ? 'แก้ไข' : 'เพิ่ม'}
                </Button>
              )}
            </Box>
            {additionalDetailsSummary.length > 0 && (
              <Box component="dl" sx={{ gridColumn: '1 / -1', m: 0, display: 'grid', gap: 1 }}>
                {additionalDetailsSummary.map(({ label, value }) => (
                  <Box key={label}>
                    <Typography component="dt" variant="caption" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography
                      component="dd"
                      variant="body2"
                      sx={{ m: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                    >
                      {value}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}

            <Box
              component="section"
              aria-labelledby="document-attachments-label"
              sx={{
                gridColumn: '1 / -1',
                minWidth: 0,
                pt: 1.5,
                borderTop: 1,
                borderColor: 'divider',
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1,
                }}
              >
                <Typography id="document-attachments-label" component="h3" variant="subtitle2">
                  {t('documentAttachments.heading')}
                </Typography>
                <Button
                  type="button"
                  variant="text"
                  size="small"
                  startIcon={<RiAddLine size={16} />}
                  aria-label={t('documentAttachments.add')}
                  aria-haspopup="dialog"
                  disabled={readOnly || mutation.isPending}
                  onClick={() => setAttachmentsOpen(true)}
                >
                  เพิ่ม
                </Button>
              </Box>
              {savedAttachments.length + pendingAttachments.length ? (
                <Box
                  component="ul"
                  sx={{ m: 0, mt: 1, p: 0, display: 'grid', gap: 0.75, listStyle: 'none' }}
                >
                  {savedAttachments.map((file) => (
                    <Box key={file.id} component="li">
                      <ListItemButton
                        component="a"
                        href={attachmentUrl(file.id)}
                        sx={{ gap: 1, borderRadius: 1, bgcolor: 'background.neutral' }}
                      >
                        <RiFileTextLine size={18} aria-hidden />
                        <Typography variant="body2" sx={{ flex: 1, overflowWrap: 'anywhere' }}>
                          {file.name}
                        </Typography>
                        <RiDownloadLine size={18} aria-hidden />
                      </ListItemButton>
                    </Box>
                  ))}
                  {pendingAttachments.map((file, index) => (
                    <Box
                      key={`${file.name}-${index}`}
                      component="li"
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        pl: 1,
                        pr: 0.5,
                        py: 0.5,
                        borderRadius: 1,
                        bgcolor: 'background.neutral',
                      }}
                    >
                      <RiFileTextLine size={18} aria-hidden />
                      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                        <Typography variant="body2">{file.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {fData(file.size)} · {t('documentAttachments.pending')}
                        </Typography>
                      </Box>
                      <IconButton
                        type="button"
                        size="small"
                        aria-label={t('documentAttachments.remove', { name: file.name })}
                        disabled={readOnly || mutation.isPending}
                        onClick={() => removePendingAttachment(file)}
                      >
                        <RiCloseLine size={18} />
                      </IconButton>
                    </Box>
                  ))}
                </Box>
              ) : (
                <Typography color="text.secondary" variant="body2" sx={{ mt: 1 }}>
                  {t('documentAttachments.empty')}
                </Typography>
              )}
            </Box>
          </Box>
        ) : (
          <>
            <Box
              sx={{
                px: { xs: 2, sm: 3 },
                py: 1.75,
                display: 'flex',
                gap: 1.25,
                alignItems: 'center',
                borderBottom: 1,
                borderColor: 'divider',
                bgcolor: 'background.neutral',
              }}
            >
              <RemixIcon icon="solar:clipboard-text-linear" width={20} />
              <Typography id="document-additional-details-title" component="h2" variant="h6">
                รายละเอียดเพิ่มเติม
              </Typography>
            </Box>
            <Box
              sx={{
                p: { xs: 2, sm: 3 },
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
              }}
            >
              <Typography component="h2" variant="h6" sx={{ gridColumn: '1 / -1' }}>
                รายละเอียดอื่น ๆ
              </Typography>
              <Field.Text
                name="purpose"
                label="รายละเอียดเอกสาร"
                multiline
                minRows={2}
                sx={{ gridColumn: '1 / -1' }}
              />
              <Field.Text name="content.references" label="หนังสืออ้างถึง" multiline minRows={2} />
              <Field.Text
                name="content.attachments"
                label="รายการเอกสารแนบ"
                multiline
                minRows={2}
              />
              {savedAttachments.map((file) => (
                <Button
                  key={file.id}
                  href={attachmentUrl(file.id)}
                  sx={{ gridColumn: '1 / -1', justifySelf: 'start' }}
                >
                  {file.name}
                </Button>
              ))}
              {dueDateField}
              {acknowledgementField}
              <Field.Text
                name="content.remark"
                label="หมายเหตุ"
                multiline
                minRows={2}
                sx={{ gridColumn: '1 / -1' }}
              />
            </Box>
          </>
        )}
      </Card>
      <Card
        component="fieldset"
        disabled={readOnly || mutation.isPending}
        variant="outlined"
        sx={{
          m: 0,
          p: adminCreate ? 2 : 3,
          minWidth: 0,
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            sm: adminCreate ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
          },
        }}
      >
        <Typography component="h2" variant="h6" sx={{ gridColumn: '1 / -1' }}>
          การลงนาม
        </Typography>
        <Box sx={documentPersonCardSx}>
          <DocumentPerson
            name={authorName || '—'}
            description="ผู้จัดทำหนังสือ"
            avatarUrl={authorAvatarUrl}
          />
        </Box>
        <Box
          sx={{
            gridColumn: '1 / -1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Typography component="h3" variant="subtitle2">
            ผู้ลงนาม
          </Typography>
          {!readOnly && (
            <Button
              type="button"
              size="small"
              startIcon={<RiAddLine size={18} />}
              disabled={mutation.isPending || signerRows.length >= MAX_DOCUMENT_SIGNERS}
              aria-haspopup="dialog"
              onClick={() => setSignerDialog({ index: null })}
            >
              เพิ่ม
            </Button>
          )}
        </Box>
        {showSigningWarning && <DocumentSigningWarning />}
        {signerRows.map((row, index) => {
          const current = signerValues[index] ?? row;
          const avatarUrl = availableSigners.find(({ id }) => id === current.personId)?.avatarUrl;
          const signatureRole = current.role;
          const roleName = signatureRoles.data?.find(({ code }) => code === signatureRole)?.name;
          return (
            <Box
              key={row.id}
              role="group"
              aria-label={`ผู้ลงนามคนที่ ${index + 1}`}
              sx={{
                ...documentPersonCardSx,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 1,
              }}
            >
              <DocumentPerson
                name={current.name || 'ยังไม่ได้ระบุชื่อผู้ลงนาม'}
                description={[current.position, roleName || signatureRole || 'ยังไม่ได้ระบุหน้าที่']
                  .filter(Boolean)
                  .join(' · ')}
                avatarUrl={avatarUrl}
              />
              {!readOnly && (
                <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                  <IconButton
                    id={`document-signer-menu-button-${row.id}`}
                    type="button"
                    size="small"
                    aria-label={`เมนูผู้ลงนามคนที่ ${index + 1}`}
                    aria-haspopup="menu"
                    aria-expanded={signerMenu?.id === row.id}
                    aria-controls={
                      signerMenu?.id === row.id ? `document-signer-menu-${row.id}` : undefined
                    }
                    disabled={mutation.isPending}
                    onClick={(event) => setSignerMenu({ id: row.id, anchor: event.currentTarget })}
                  >
                    <RiMore2Line size={18} />
                  </IconButton>
                  <Menu
                    anchorEl={signerMenu?.id === row.id ? signerMenu.anchor : null}
                    open={signerMenu?.id === row.id}
                    onClose={() => setSignerMenu(null)}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                    transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                    slotProps={{
                      list: {
                        id: `document-signer-menu-${row.id}`,
                        'aria-labelledby': `document-signer-menu-button-${row.id}`,
                      },
                    }}
                  >
                    <MenuItem
                      onClick={() => {
                        setSignerMenu(null);
                        editSigner(index);
                      }}
                    >
                      <ListItemIcon>
                        <RiPencilLine size={18} />
                      </ListItemIcon>
                      แก้ไขผู้ลงนาม
                    </MenuItem>
                    <MenuItem
                      disabled={
                        !bodyEditor ||
                        mutation.isPending ||
                        !current.personId ||
                        !current.name.trim() ||
                        !signatureRole
                      }
                      onClick={() => {
                        setSignerMenu(null);
                        if (!bodyEditor || bodyEditor.isDestroyed) return;
                        const block = documentSignatureSlotHtml(current, crypto.randomUUID());
                        if (!block) return;
                        const { $to } = bodyEditor.state.selection;
                        const position = $to.depth ? $to.after(1) : $to.pos;
                        bodyEditor.commands.insertContentAt(position, block, {
                          updateSelection: true,
                        });
                      }}
                    >
                      <ListItemIcon>
                        <RiAddLine size={18} />
                      </ListItemIcon>
                      แทรกบล็อกลงนาม
                    </MenuItem>
                    {signerRows.length > 1 && (
                      <MenuItem
                        disabled={mutation.isPending || index === 0}
                        onClick={() => {
                          setSignerMenu(null);
                          moveSigner(index, index - 1);
                        }}
                      >
                        <ListItemIcon>
                          <RiArrowUpLine size={18} />
                        </ListItemIcon>
                        เลื่อนขึ้น
                      </MenuItem>
                    )}
                    {signerRows.length > 1 && (
                      <MenuItem
                        disabled={mutation.isPending || index === signerRows.length - 1}
                        onClick={() => {
                          setSignerMenu(null);
                          moveSigner(index, index + 1);
                        }}
                      >
                        <ListItemIcon>
                          <RiArrowDownLine size={18} />
                        </ListItemIcon>
                        เลื่อนลง
                      </MenuItem>
                    )}
                    <MenuItem
                      sx={{ color: 'error.main' }}
                      onClick={() => {
                        setSignerMenu(null);
                        removeSigner(index);
                      }}
                    >
                      <ListItemIcon sx={{ color: 'inherit' }}>
                        <RemixIcon icon="solar:trash-bin-trash-linear" width={18} />
                      </ListItemIcon>
                      ลบผู้ลงนาม
                    </MenuItem>
                  </Menu>
                </Box>
              )}
            </Box>
          );
        })}
        {memo && (
          <>
            <Typography component="h3" variant="subtitle2" sx={{ gridColumn: '1 / -1' }}>
              ผู้พิจารณา
            </Typography>
            <Field.Text
              name="content.reviewText"
              label="ความเห็น / ข้อสั่งการ"
              multiline
              minRows={3}
              sx={{ gridColumn: '1 / -1' }}
            />
            <Field.Text name="content.approverName" label="ชื่อผู้พิจารณา (ถ้ามี)" />
            <Field.Text name="content.approverPosition" label="ตำแหน่งผู้พิจารณา" />
            {!readOnly && (
              <Button
                type="button"
                size="small"
                variant="outlined"
                sx={{ gridColumn: '1 / -1', justifySelf: 'start' }}
                disabled={!bodyEditor || mutation.isPending}
                onClick={() => {
                  if (!bodyEditor || bodyEditor.isDestroyed) return;
                  bodyEditor.commands.insertContentAt(
                    bodyEditor.state.doc.content.size,
                    documentSignatureHtml({ ...methods.getValues('content'), signers: [] }, true)
                  );
                }}
              >
                แทรกส่วนผู้พิจารณาท้ายหนังสือ
              </Button>
            )}
          </>
        )}
      </Card>
      {!readOnly && (
        <DocumentDirectiveCard
          schoolId={school.id}
          compact={adminCreate}
          disabled={!bodyEditor || mutation.isPending}
          steps={getDocumentDirectiveSteps(directivePlan)}
          onChange={(steps) =>
            methods.setValue('content.directivePlan', { steps }, { shouldDirty: true })
          }
          onInsert={(name, assignee) => {
            if (!bodyEditor || bodyEditor.isDestroyed) return;
            const { $to } = bodyEditor.state.selection;
            const position = $to.depth ? $to.after(1) : $to.pos;
            bodyEditor.commands.insertContentAt(position, {
              type: 'paragraph',
              attrs: { directiveBlock: crypto.randomUUID(), textAlign: 'center' },
              content: [
                { type: 'text', text: name },
                { type: 'hardBreak' },
                { type: 'text', text: `ผู้รับผิดชอบ ${assignee}` },
              ],
            });
          }}
        />
      )}
    </>
  );

  return (
    <Form
      methods={methods}
      onSubmit={methods.handleSubmit((values) => {
        const message = getDocumentSigningError(values.content);
        if (message) {
          setShowSigningWarning(true);
          return;
        }
        setShowSigningWarning(false);
        mutation.mutate(values);
      }, onInvalid)}
    >
      <Box sx={{ display: 'grid', gap: 3 }}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: { xs: 'stretch', md: 'flex-start' },
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          {heading(
            !readOnly && (
              <Tooltip title={documentNameAction}>
                <span>
                  <IconButton
                    type="button"
                    aria-label={documentNameAction}
                    sx={{ border: 1, borderColor: 'divider' }}
                    aria-haspopup="dialog"
                    disabled={mutation.isPending}
                    onClick={openDetails}
                  >
                    {hasDocumentTitle ? <RiPencilLine size={22} /> : <RiAddLine size={22} />}
                  </IconButton>
                </span>
              </Tooltip>
            ),
            documentTitle,
            documentDescription
          )}
          <Box
            sx={{
              display: 'flex',
              justifyContent: { xs: 'flex-start', md: 'flex-end' },
              flexWrap: 'wrap',
              flexShrink: 0,
              maxWidth: { md: '70%' },
              gap: 1,
            }}
          >
            {templateAction}
            {readOnly && (
              <Button type="button" variant="outlined" aria-haspopup="dialog" onClick={openDetails}>
                ดูข้อมูลเอกสาร
              </Button>
            )}
            {previewActions}
            {adminCreate && documentActions}
          </Box>
        </Box>

        <Box
          sx={{
            display: 'grid',
            gap: 3,
            alignItems: 'start',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              xl: preview ? 'minmax(0, 5fr) minmax(0, 7fr)' : 'minmax(0, 1fr)',
            },
          }}
        >
          {preview && (
            <Box component="aside" aria-label="พรีวิวเอกสาร" sx={{ minWidth: 0 }}>
              <Preview
                content={{
                  ...preview.content,
                  electronicSignatures: document?.content?.electronicSignatures,
                }}
                title={preview.title}
                template={getSchoolDocumentTemplate(preview.templateSlug) ?? undefined}
              />
            </Box>
          )}
          <Box
            sx={{
              minWidth: 0,
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr)',
              gap: 3,
              alignItems: 'start',
            }}
          >
            <Card
              component="fieldset"
              disabled={readOnly || mutation.isPending}
              variant="outlined"
              sx={{
                m: 0,
                minWidth: 0,
                display: 'grid',
                ...(adminCreate && {
                  p: 0,
                  border: 1,
                  borderColor: 'divider',
                  overflow: 'clip',
                }),
              }}
            >
              <RHFEditor
                key={bodyEditorVersion}
                name="content.bodyHtml"
                onCreate={({ editor }) => setBodyEditor(editor)}
                placeholder={
                  !currentTemplate || memo ? 'พิมพ์เนื้อความเอกสาร…' : 'พิมพ์ข้อความเพิ่มเติม…'
                }
                editable={!readOnly && !mutation.isPending}
                changeDelay={0}
                fullItem
                documentFormat
                slotProps={
                  adminCreate ? { wrapper: { sx: { borderRadius: 'inherit' } } } : undefined
                }
                documentSidebar={adminCreate ? documentCards : undefined}
                documentSignatures={document?.content?.electronicSignatures}
                documentPage={{
                  landscape: pageOrientation
                    ? pageOrientation === 'landscape'
                    : currentTemplate?.paper === 'A4 แนวนอน',
                  size: pageSize,
                  color: pageColor,
                  margin: pageMargin ?? 'template',
                  header: pageHeader,
                  footer: pageFooter,
                  onFooterChange: (value) =>
                    methods.setValue('content.pageFooter', value, { shouldDirty: true }),
                  onHeaderChange: (value) =>
                    methods.setValue('content.pageHeader', value, { shouldDirty: true }),
                  verticalMargins: verticalMargins ?? undefined,
                  onVerticalMarginsChange: (value) =>
                    methods.setValue('content.pageVerticalMargins', value, { shouldDirty: true }),
                  horizontalMargins: horizontalMargins ?? undefined,
                  onPageSetup: (value) => {
                    methods.setValue('content.pageOrientation', value.orientation, {
                      shouldDirty: true,
                    });
                    methods.setValue('content.pageSize', value.size, { shouldDirty: true });
                    methods.setValue('content.pageColor', value.color, { shouldDirty: true });
                    methods.setValue('content.pageMargin', value.margin, { shouldDirty: true });
                    methods.setValue('content.pageVerticalMargins', value.verticalMargins ?? null, {
                      shouldDirty: true,
                    });
                    methods.setValue(
                      'content.pageHorizontalMargins',
                      value.horizontalMargins ?? null,
                      { shouldDirty: true }
                    );
                  },
                  onHorizontalMarginsChange: (value) =>
                    methods.setValue('content.pageHorizontalMargins', value, { shouldDirty: true }),
                  onPreview: previewPdf,
                }}
                allowMedia={false}
                editorProps={{ attributes: { 'aria-label': 'เนื้อหาเอกสาร' } }}
                sx={{
                  ...(adminCreate && {
                    [`&:not(.${editorClasses.state.fullscreen})`]: {
                      border: 0,
                      borderRadius: 'inherit',
                    },
                    [`& .${editorClasses.toolbar.root}`]: {
                      width: '100%',
                      minWidth: 0,
                      boxSizing: 'border-box',
                      flexWrap: 'wrap',
                      '& > [data-toolbar-break]': { display: 'none' },
                    },
                  }),
                  [`& .${editorClasses.content.root} > .tiptap.ProseMirror`]: {
                    fontFamily: 'Sarabun, sans-serif',
                    fontSize: DEFAULT_DOCUMENT_FONT_SIZE,
                    lineHeight: DEFAULT_DOCUMENT_LINE_HEIGHT,
                    '& p': {
                      font: 'inherit',
                      letterSpacing: 'inherit',
                      marginBottom: `${DEFAULT_DOCUMENT_PARAGRAPH_AFTER}px`,
                    },
                    [`& .${editorClasses.content.placeholder}:first-of-type::before`]: {
                      font: 'inherit',
                      letterSpacing: 'inherit',
                    },
                  },
                }}
              />
              {!memo &&
                sections.map((section, index) => (
                  <Box key={index} sx={{ display: 'grid', gap: 1.5 }}>
                    <Field.Text
                      name={`content.sections.${index}.title`}
                      label={`หัวข้อที่ ${index + 1}`}
                    />
                    <Field.Text
                      name={`content.sections.${index}.text`}
                      label="เนื้อหา"
                      multiline
                      minRows={4}
                    />
                  </Box>
                ))}
            </Card>
            {!adminCreate && documentCards}
          </Box>
        </Box>

        {signerDialog && (
          <DocumentSignerDialog
            initialValue={signerDialog.value}
            people={availableSigners}
            roles={signatureRoles.data ?? []}
            loadingPeople={signers.isFetching}
            loadingRoles={signatureRoles.isPending}
            peopleError={signers.isError}
            rolesError={signatureRoles.isError}
            disabled={readOnly || mutation.isPending}
            onClose={() => setSignerDialog(null)}
            onSave={(value) => {
              if (signerDialog.index === null) {
                appendSigner(value, { shouldFocus: false });
              } else {
                methods.setValue(`content.signers.${signerDialog.index}`, value, {
                  shouldDirty: true,
                  shouldValidate: true,
                });
              }
              setSignerDialog(null);
            }}
          />
        )}

        <Dialog
          open={additionalDetailsSnapshot !== null}
          onClose={cancelAdditionalDetails}
          aria-labelledby="document-additional-details-dialog-title"
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle id="document-additional-details-dialog-title">รายละเอียดอื่น ๆ</DialogTitle>
          <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
            <Box
              component="section"
              aria-labelledby="document-tracking-label"
              sx={{ display: 'grid', gap: 1.5 }}
            >
              <Typography id="document-tracking-label" component="h3" variant="subtitle2">
                การติดตามเอกสาร
              </Typography>
              <Box sx={{ p: 1.5, pb: 0, borderRadius: 1, bgcolor: 'background.neutral' }}>
                {dueDateField}
                {acknowledgementField}
              </Box>
            </Box>
            <Box
              component="section"
              aria-labelledby="document-context-label"
              sx={{ display: 'grid', gap: 1.5 }}
            >
              <Typography id="document-context-label" component="h3" variant="subtitle2">
                ข้อมูลประกอบ
              </Typography>
              <Field.Text name="content.references" label="หนังสืออ้างถึง" multiline minRows={1} />
              <Field.Text name="content.remark" label="หมายเหตุ" multiline minRows={2} />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button type="button" color="inherit" onClick={cancelAdditionalDetails}>
              ยกเลิก
            </Button>
            <Button
              type="button"
              variant="contained"
              onClick={async () => {
                if (await methods.trigger(additionalDetailsFields))
                  setAdditionalDetailsSnapshot(null);
              }}
            >
              เสร็จสิ้น
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog
          open={attachmentsOpen}
          onClose={() => setAttachmentsOpen(false)}
          aria-labelledby="document-attachments-title"
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle id="document-attachments-title">{t('documentAttachments.add')}</DialogTitle>
          <DialogContent dividers>
            <Field.Upload
              name="attachmentFiles"
              multiple
              accept={DOCUMENT_ATTACHMENT_TYPES}
              maxSize={INCOMING_DOCUMENT_MAX_BYTES}
              maxFiles={DOCUMENT_ATTACHMENT_LIMIT}
              disabled={mutation.isPending || readOnly}
              aria-labelledby="document-attachments-title"
              helperText={t('documentAttachments.hint')}
              onRemove={removePendingAttachment}
            />
          </DialogContent>
          <DialogActions>
            <Button
              type="button"
              variant="contained"
              onClick={async () => {
                if (await methods.trigger('attachmentFiles')) setAttachmentsOpen(false);
              }}
            >
              {t('documentAttachments.done')}
            </Button>
          </DialogActions>
        </Dialog>

        <DocumentDetailsDialog
          open={detailsSnapshot !== null}
          schoolId={school.id}
          documentStatus={document?.status}
          onClose={closeDetails}
          onCancel={cancelDetails}
          readOnly={readOnly}
          saving={mutation.isPending}
          memo={memo}
        />

        <Dialog
          open={pendingTemplate !== null}
          onClose={() => setPendingTemplate(null)}
          aria-labelledby="document-template-dialog-title"
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle id="document-template-dialog-title">เลือกแม่แบบเอกสาร</DialogTitle>
          <DialogContent dividers>
            {SCHOOL_DOCUMENT_TEMPLATES.map((template) => (
              <ListItemButton
                key={template.slug}
                selected={pendingTemplate === template.slug}
                aria-pressed={pendingTemplate === template.slug}
                onClick={() => setPendingTemplate(template.slug)}
                sx={{ borderRadius: 1, mb: 0.5 }}
              >
                <ListItemText primary={template.name} secondary={template.description} />
              </ListItemButton>
            ))}
          </DialogContent>
          <DialogActions>
            <Button
              type="button"
              color="error"
              sx={{ mr: 'auto' }}
              disabled={!currentTemplate}
              onClick={confirmTemplateRemoval}
            >
              เอาแม่แบบออก
            </Button>
            <Button type="button" color="inherit" onClick={() => setPendingTemplate(null)}>
              ยกเลิก
            </Button>
            <Button
              type="button"
              variant="contained"
              disabled={!pendingTemplate}
              onClick={changeTemplate}
            >
              ใช้แม่แบบนี้
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog
          open={removeTemplateOpen}
          onClose={() => setRemoveTemplateOpen(false)}
          aria-labelledby="remove-document-template-title"
          aria-describedby="remove-document-template-description"
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle id="remove-document-template-title">ลบแม่แบบ</DialogTitle>
          <DialogContent>
            <Typography id="remove-document-template-description">
              การลบแม่แบบ “{currentTemplate?.name}” จะล้างข้อความใน editor รวมถึงชื่อเอกสารและเรื่อง
              หากยังเป็นค่าเดิมของแม่แบบ
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button type="button" color="inherit" onClick={() => setRemoveTemplateOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="button" variant="contained" color="error" onClick={removeTemplateContent}>
              ลบแม่แบบ
            </Button>
          </DialogActions>
        </Dialog>

        {!adminCreate && (
          <Card
            variant="outlined"
            sx={{
              p: 2,
              position: 'sticky',
              bottom: 16,
              zIndex: 5,
              boxShadow: (theme) => theme.vars.customShadows.z8,
            }}
          >
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {documentActions}
            </Box>
          </Card>
        )}
      </Box>
    </Form>
  );
}
