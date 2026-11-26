'use client';

import type { ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type { FieldErrors, FieldPathValues } from 'react-hook-form';
import type { UserDocument } from '../document-actions';
import type { SchoolProfile } from 'src/sections/school/school-actions';

import { z } from 'zod';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch, useFieldArray, useFormContext } from 'react-hook-form';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import ListItemText from '@mui/material/ListItemText';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import ListItemButton from '@mui/material/ListItemButton';

import { documentEditorText } from 'src/lib/document-rich-text';
import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';
import {
  DEFAULT_DOCUMENT_FONT_SIZE,
  DEFAULT_DOCUMENT_LINE_HEIGHT,
  DEFAULT_DOCUMENT_PARAGRAPH_AFTER,
} from 'src/lib/document-text-format';

import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';
import { uploadClasses } from 'src/components/upload/classes';
import { editorClasses } from 'src/components/editor/classes';
import { RHFEditor } from 'src/components/hook-form/rhf-editor';
import {
  RemixIcon,
  RiAddLine,
  RiPencilLine,
  RiArrowUpLine,
  RiArrowDownLine,
} from 'src/components/remix-icon';

import { listDocumentSignatureRoleOptions } from 'src/sections/document-master/document-signature-role-actions';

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

const Schema = z.object({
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
    .max(DOCUMENT_ATTACHMENT_LIMIT, 'แนบได้สูงสุด 5 ไฟล์')
    .refine(
      (files) => files.reduce((sum, file) => sum + file.size, 0) <= INCOMING_DOCUMENT_MAX_BYTES,
      {
        message: 'ไฟล์แนบรวมกันต้องไม่เกิน 4 MB',
      }
    ),
});
type Values = z.infer<typeof Schema>;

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

export function DocumentEditorForm({
  heading,
  adminCreate,
  document,
  initialTemplate,
  defaultTemplateSlug,
  initialDocumentType,
  school,
  authorName,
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
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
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
    signers:
      defaults.content.signers ??
      (defaults.content.authorName
        ? [
            {
              personId: defaults.content.authorId,
              name: defaults.content.authorName,
              position: defaults.content.authorPosition,
              role: defaults.content.signatureRole ?? '',
            },
          ]
        : readOnly
          ? []
          : [{ name: '', position: '', role: '' }]),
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
    resolver: zodResolver(Schema),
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
  const [showSigningWarning, setShowSigningWarning] = useState(false);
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
    }
  }

  const previewPdf = methods.handleSubmit(
    (values) => setPreview(values),
    (errors) => {
      const values = methods.getValues();
      if (errors.title && !values.title.trim()) {
        const result = Schema.safeParse({ ...values, title: 'เอกสาร' });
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
            {currentTemplate ? (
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
            )}
            {readOnly && (
              <Button type="button" variant="outlined" aria-haspopup="dialog" onClick={openDetails}>
                ดูข้อมูลเอกสาร
              </Button>
            )}
            <Button type="button" variant="outlined" onClick={previewPdf}>
              {preview ? 'อัปเดตพรีวิวเอกสาร' : 'พรีวิวเอกสาร'}
            </Button>
            {preview && (
              <Button type="button" color="inherit" onClick={() => setPreview(null)}>
                ปิดพรีวิว
              </Button>
            )}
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
          <Box sx={{ minWidth: 0, display: 'grid', gap: 3 }}>
            <Card
              component="fieldset"
              disabled={readOnly || mutation.isPending}
              variant="outlined"
              sx={{ m: 0, minWidth: 0, display: 'grid' }}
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
            <Card
              component="fieldset"
              aria-label={adminCreate ? 'รายละเอียดเพิ่มเติม' : undefined}
              aria-labelledby={adminCreate ? undefined : 'document-additional-details-title'}
              disabled={readOnly || mutation.isPending}
              variant="outlined"
              sx={{
                m: 0,
                p: 0,
                minWidth: 0,
                containerType: adminCreate ? 'inline-size' : undefined,
              }}
            >
              {!adminCreate && (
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
              )}
              <Box
                sx={{
                  p: adminCreate ? { xs: 1.5, sm: 2 } : { xs: 2, sm: 3 },
                  display: 'grid',
                  gap: adminCreate ? 1.5 : 2,
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    sm: adminCreate ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
                  },
                  ...(adminCreate && {
                    alignItems: 'start',
                    '@container (min-width: 720px)': {
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    },
                  }),
                }}
              >
                <Typography component="h2" variant="h6" sx={{ gridColumn: '1 / -1' }}>
                  รายละเอียดอื่นๆ
                </Typography>

                {!adminCreate && (
                  <Field.Text
                    name="purpose"
                    label="รายละเอียดเอกสาร"
                    multiline
                    minRows={2}
                    sx={{ gridColumn: '1 / -1' }}
                  />
                )}
                <Field.Text
                  name="content.references"
                  label="หนังสืออ้างถึง"
                  multiline
                  minRows={adminCreate ? 1 : 2}
                />
                {!adminCreate && (
                  <Field.Text
                    name="content.attachments"
                    label="รายการเอกสารแนบ"
                    multiline
                    minRows={2}
                  />
                )}
                {document &&
                  document.content?.attachmentFiles?.map((file) => (
                    <Button
                      key={file.id}
                      href={`/api/documents/${encodeURIComponent(document.id)}?attachment=${file.id}`}
                      sx={{ gridColumn: '1 / -1', justifySelf: 'start' }}
                    >
                      {file.name}
                    </Button>
                  ))}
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
                        px: 1.5,
                        border: 1,
                        borderColor: 'divider',
                        borderRadius: 1,
                      },
                    },
                  }}
                />
                <Field.Text
                  name="content.remark"
                  label="หมายเหตุ"
                  multiline
                  minRows={adminCreate ? 1 : 2}
                  sx={adminCreate ? undefined : { gridColumn: '1 / -1' }}
                />
                {adminCreate && (
                  <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
                    <Typography
                      id="document-attachments-label"
                      variant="subtitle2"
                      sx={{ mb: 0.5 }}
                    >
                      รายการเอกสารแนบ
                    </Typography>
                    <Field.Upload
                      name="attachmentFiles"
                      multiple
                      accept={DOCUMENT_ATTACHMENT_TYPES}
                      maxSize={INCOMING_DOCUMENT_MAX_BYTES}
                      maxFiles={DOCUMENT_ATTACHMENT_LIMIT}
                      disabled={mutation.isPending}
                      aria-labelledby="document-attachments-label"
                      helperText="PDF, JPG หรือ PNG สูงสุด 5 ไฟล์ รวมไม่เกิน 4 MB"
                      sx={{
                        minHeight: 96,
                        p: 1.5,
                        [`& .${uploadClasses.placeholder.root}`]: {
                          flexDirection: 'row',
                          gap: 1,
                          '& > svg': { width: 72, maxWidth: '26%' },
                        },
                        [`& .${uploadClasses.placeholder.content}`]: {
                          gap: 0.25,
                          textAlign: 'start',
                        },
                        [`& .${uploadClasses.placeholder.title}`]: { typography: 'subtitle2' },
                        [`& .${uploadClasses.placeholder.description}`]: { typography: 'caption' },
                      }}
                      onRemove={(file) =>
                        methods.setValue(
                          'attachmentFiles',
                          methods.getValues('attachmentFiles').filter((item) => item !== file),
                          { shouldDirty: true, shouldValidate: true }
                        )
                      }
                    />
                  </Box>
                )}
              </Box>
            </Card>
            <Card
              component="fieldset"
              disabled={readOnly || mutation.isPending}
              variant="outlined"
              sx={{
                m: 0,
                p: 3,
                minWidth: 0,
                containerType: 'inline-size',
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
              }}
            >
              <Typography component="h2" variant="h6" sx={{ gridColumn: '1 / -1' }}>
                การลงนาม
              </Typography>
              <Box component="dl" sx={{ gridColumn: '1 / -1', m: 0, display: 'grid', gap: 0.5 }}>
                <Typography component="dt" variant="subtitle2">
                  ผู้จัดทำหนังสือ
                </Typography>
                <Typography
                  component="dd"
                  variant="body2"
                  color="text.secondary"
                  sx={{ m: 0, overflowWrap: 'anywhere' }}
                >
                  {authorName || '—'}
                </Typography>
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
                    onClick={() =>
                      appendSigner({ name: '', position: '', role: '' }, { shouldFocus: false })
                    }
                  >
                    เพิ่มผู้ลงนาม
                  </Button>
                )}
              </Box>
              {showSigningWarning && <DocumentSigningWarning />}
              {!signerRows.length && (
                <Typography variant="body2" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
                  ยังไม่มีผู้ลงนาม
                </Typography>
              )}
              {signerRows.map((row, index) => {
                const current = signerValues[index] ?? row;
                const selectedSigner = availableSigners.find(
                  (person) =>
                    person.id === current.personId &&
                    person.name === current.name &&
                    person.position === current.position
                );
                const savedSigner =
                  !selectedSigner && current.name
                    ? { id: '', name: current.name, position: current.position }
                    : null;
                const signatureRole = current.role;
                return (
                  <Box
                    key={row.id}
                    role="group"
                    aria-label={`ผู้ลงนามคนที่ ${index + 1}`}
                    sx={{
                      gridColumn: '1 / -1',
                      display: 'grid',
                      alignItems: 'start',
                      gap: 1.5,
                      minWidth: 0,
                      gridTemplateColumns: 'minmax(0, 1fr)',
                      '@container (min-width: 680px)': {
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr)) auto',
                      },
                    }}
                  >
                    <Autocomplete
                      options={savedSigner ? [savedSigner, ...availableSigners] : availableSigners}
                      value={selectedSigner ?? savedSigner}
                      getOptionKey={(person) => person.id}
                      getOptionLabel={(person) => person.name}
                      renderOption={({ key, ...props }, person) => (
                        <Box component="li" key={key} {...props}>
                          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                            <Typography variant="body2">{person.name}</Typography>
                            {person.position && (
                              <Typography variant="caption" color="text.secondary">
                                {person.position}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      )}
                      isOptionEqualToValue={(option, value) => option.id === value.id}
                      getOptionDisabled={(person) => person === savedSigner}
                      disabled={readOnly || mutation.isPending}
                      loading={signers.isFetching}
                      loadingText="กำลังโหลดรายชื่อบุคลากร…"
                      noOptionsText="ไม่พบรายชื่อบุคลากร"
                      onChange={(_, person) => {
                        methods.setValue(
                          `content.signers.${index}.personId`,
                          person?.id || undefined,
                          {
                            shouldDirty: true,
                          }
                        );
                        methods.setValue(
                          `content.signers.${index}.position`,
                          person?.position ?? '',
                          {
                            shouldDirty: true,
                          }
                        );
                        methods.setValue(`content.signers.${index}.name`, person?.name ?? '', {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="ชื่อผู้ลงนาม"
                          slotProps={{
                            htmlInput: {
                              ...params.inputProps,
                              'aria-label': `ชื่อผู้ลงนามคนที่ ${index + 1}`,
                            },
                          }}
                          error={
                            Boolean(methods.formState.errors.content?.signers?.[index]?.name) ||
                            signers.isError
                          }
                          helperText={
                            methods.formState.errors.content?.signers?.[index]?.name?.message ??
                            undefined
                          }
                        />
                      )}
                    />
                    <Field.Select
                      name={`content.signers.${index}.role`}
                      label="หน้าที่ในการลงนาม"
                      required={Boolean(current.name.trim())}
                      disabled={
                        !current.name ||
                        readOnly ||
                        mutation.isPending ||
                        signatureRoles.isPending ||
                        signatureRoles.isError
                      }
                      helperText={
                        signatureRoles.isError ? 'โหลดหน้าที่ในการลงนามไม่สำเร็จ' : undefined
                      }
                    >
                      <MenuItem value="" disabled>
                        เลือกหน้าที่ในการลงนาม
                      </MenuItem>
                      {signatureRole &&
                        !signatureRoles.data?.some(({ code }) => code === signatureRole) && (
                          <MenuItem value={signatureRole} disabled>
                            {signatureRole}
                          </MenuItem>
                        )}
                      {signatureRoles.data?.map(({ code, name }) => (
                        <MenuItem key={code} value={code}>
                          {name}
                        </MenuItem>
                      ))}
                    </Field.Select>
                    {!readOnly && (
                      <Box
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'stretch',
                          gap: 0.5,
                          minHeight: 56,
                          flexWrap: 'wrap',
                          '@container (min-width: 680px)': { flexWrap: 'nowrap' },
                        }}
                      >
                        <Button
                          type="button"
                          size="large"
                          variant="outlined"
                          sx={{ whiteSpace: 'nowrap', minHeight: 56, flexGrow: 1 }}
                          disabled={
                            !bodyEditor ||
                            mutation.isPending ||
                            !current.personId ||
                            !current.name.trim() ||
                            !signatureRole
                          }
                          onClick={() => {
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
                          แทรกบล็อกลงนาม
                        </Button>
                        {signerRows.length > 1 && (
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              minHeight: 56,
                              '& > .MuiIconButton-root': { width: 40, height: 40 },
                            }}
                          >
                            <IconButton
                              type="button"
                              aria-label={`เลื่อนผู้ลงนามคนที่ ${index + 1} ขึ้น`}
                              disabled={mutation.isPending || index === 0}
                              onClick={() => moveSigner(index, index - 1)}
                            >
                              <RiArrowUpLine size={18} />
                            </IconButton>
                            <IconButton
                              type="button"
                              aria-label={`เลื่อนผู้ลงนามคนที่ ${index + 1} ลง`}
                              disabled={mutation.isPending || index === signerRows.length - 1}
                              onClick={() => moveSigner(index, index + 1)}
                            >
                              <RiArrowDownLine size={18} />
                            </IconButton>
                          </Box>
                        )}
                        <IconButton
                          type="button"
                          aria-label={`ลบผู้ลงนามคนที่ ${index + 1}`}
                          disabled={mutation.isPending}
                          onClick={() => removeSigner(index)}
                          sx={{ width: 56, minHeight: 56, flexShrink: 0 }}
                        >
                          <RemixIcon icon="solar:trash-bin-trash-linear" />
                        </IconButton>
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
                          documentSignatureHtml(
                            { ...methods.getValues('content'), signers: [] },
                            true
                          )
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
                disabled={!bodyEditor || mutation.isPending}
                onInsert={(name) => {
                  if (!bodyEditor || bodyEditor.isDestroyed) return;
                  bodyEditor.commands.insertContentAt(bodyEditor.state.doc.content.size, {
                    type: 'paragraph',
                    content: [{ type: 'text', text: name }],
                  });
                }}
              />
            )}
          </Box>
        </Box>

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
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
            <Button color="inherit" disabled={mutation.isPending} onClick={onCancel}>
              กลับหน้ารายการ
            </Button>
            {!readOnly && (
              <Button type="submit" variant="contained" loading={mutation.isPending}>
                {document?.status === 'reserved'
                  ? 'บันทึกเนื้อหาโดยใช้เลขที่จอง'
                  : 'บันทึกฉบับร่าง'}
              </Button>
            )}
          </Box>
        </Card>
      </Box>
    </Form>
  );
}
