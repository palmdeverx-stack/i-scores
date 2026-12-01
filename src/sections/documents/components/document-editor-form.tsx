'use client';

import type { ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type { EditorEvents } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { FieldErrors, FieldPathValues } from 'react-hook-form';
import type { UserDocument } from '../document-actions';
import type { DocumentFieldKind } from 'src/lib/document-fields';
import type { DocumentTemplate } from '../document-template-schema';
import type { DocumentSignatureTypography } from '../document-content';
import type { SchoolProfile } from 'src/sections/school/school-actions';

import { z } from 'zod';
import dynamic from 'next/dynamic';
import { useEditorState } from '@tiptap/react';
import { useTranslation } from 'react-i18next';
import { createNodeFromContent } from '@tiptap/core';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useMemo, useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch, useFieldArray, useFormContext } from 'react-hook-form';

import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Menu from '@mui/material/Menu';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { Box, Stack } from '@mui/material';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import ButtonGroup from '@mui/material/ButtonGroup';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import InputAdornment from '@mui/material/InputAdornment';
import ListItemButton from '@mui/material/ListItemButton';

import { paths } from 'src/routes/paths';

import { fData } from 'src/utils/format-number';

import { documentEditorText } from 'src/lib/document-rich-text';
import { applyIssuedNumberToHtml } from 'src/lib/document-number-field';
import {
  DOCUMENT_FONT_FAMILIES,
} from 'src/lib/document-text-format';
import { getDocumentDirectiveSteps } from 'src/lib/document-directive-plan';
import { mapMemoPageLabels, normalizeMemoLabels } from 'src/lib/document-memo-labels';
import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';
import { documentSignatureBlocks, readElectronicSignatureImage, formatElectronicSignatureDate } from 'src/lib/document-electronic-signatures';
import { directiveBlockKey, PROPOSAL_BLOCK_ID, getDocumentBodyTypography, documentDirectiveBlockHtml } from 'src/lib/document-directive-block';
import {
  readDocumentSignatureSlot,
  readDocumentDirectiveBlock,
  DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER,
} from 'src/lib/document-signature-slot';
import {
  isMultiDocumentField,
  isCustomDocumentField,
  getDocumentFieldPrompt,
  documentFieldPlaceholder,
  isDocumentOrderIssuerField,
  getDocumentFieldPresentation,
} from 'src/lib/document-fields';

import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';
import { editorClasses } from 'src/components/editor/classes';
import { RHFEditor } from 'src/components/hook-form/rhf-editor';
import { getFileIcon } from 'src/components/file-thumbnail/utils';
import { documentBodyTypographySx } from 'src/components/editor/styles';
import { parseDocumentThaiDate } from 'src/components/editor/components/document-date-field';
import {
  RemixIcon,
  RiAddLine,
  RiCloseLine,
  RiCheckLine,
  RiMore2Line,
  RiPencilLine,
  RiArrowUpLine,
  RiDownloadLine,
  RiArrowDownLine,
} from 'src/components/remix-icon';

import { SignaturePad } from 'src/sections/schedule-approvals/components/signature-pad';
import { listDocumentSignatureRoleOptions } from 'src/sections/document-master/document-signature-role-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getDocumentCardStatus } from './document-list-card';
import { DocumentFieldPicker } from './document-field-picker';
import { DocumentForwardCard } from './document-forward-card';
import { DocumentSignerDialog } from './document-signer-dialog';
import { DocumentNumberDialog } from './document-number-dialog';
import { DocumentWorkflowCard } from './document-workflow-card';
import { DocumentDetailsDialog } from './document-details-dialog';
import { DocumentDirectiveCard } from './document-directive-card';
import { DocumentPerson, documentPersonCardSx } from './document-person';
import { IncomingBookProposalCard } from './incoming-book-proposal-card';
import { documentCopyTitle, copyDocumentContent } from '../document-copy';
import { DocumentCustomFieldDialog } from './document-custom-field-dialog';
import { DocumentHeadingTextDialog } from './document-heading-text-dialog';
import { isMarketplaceThumbnailFile } from '../marketplace-thumbnail-policy';
import { EXTERNAL_DOCUMENT_TYPES, SCHOOL_DOCUMENT_TEMPLATES, getSchoolDocumentTemplate } from '../document-catalog';
import {
  DocumentPreviewSchema,
  DOCUMENT_PREVIEW_STORAGE_KEY,
  systemTemplatePreviewStorageKey,
} from '../document-preview-session';
import {
  DocumentTemplateSlugSchema,
  SchoolDocumentTemplateSchema,
  SystemDocumentTemplateSchema,
} from '../document-template-schema';
import {
  getManagedHeadingFields,
  getManagedHeadingFieldAt,
  getDocumentHeadingValues,
  getClickableHeadingField,
  applyDocumentHeadingFields,
} from './document-heading-fields';
import {
  INCOMING_URGENCY,
  INCOMING_CONFIDENTIALITY,
  DOCUMENT_ATTACHMENT_LIMIT,
  DOCUMENT_ATTACHMENT_TYPES,
  INCOMING_DOCUMENT_MAX_BYTES,
} from '../incoming-registration-schema';
import {
  createMyDocument,
  updateMyDocument,
  assignDocumentWork,
  listDocumentSigners,
  updateMyDocumentStatus,
  listDocumentTypeOptions,
  assignIssuedOrderSigner,
  addMyDocumentAttachment,
} from '../document-actions';
import {
  saveDocumentTemplate,
  templateAttachmentUrl,
  copyTemplateAttachments,
  getSavedDocumentTemplate,
  listSavedDocumentTemplates,
  DOCUMENT_TEMPLATES_QUERY_KEY,
  SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';
import {
  templateDocumentHtml,
  MAX_DOCUMENT_SIGNERS,
  DocumentContentSchema,
  templateDocumentContent,
  getDocumentSigningError,
  documentSignatureSlotHtml,
  formatDocumentSignatureLine,
  DOCUMENT_TYPE_REQUIRED_MESSAGE,
} from '../document-content';

const Preview = dynamic(() => import('./editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิว…</Typography>,
});

const DocumentExamplePdfDialog = dynamic(() => import('./document-example-pdf-dialog'), {
  ssr: false,
});

const createDocumentEditorSchema = (
  tooManyAttachments: string,
  attachmentsTooLarge: string,
  templateMode: boolean
) =>
  z.object({
    templateSlug: z.string(),
    templateUrlSlug: templateMode
      ? z
          .string()
          .trim()
          .pipe(z.union([z.literal(''), DocumentTemplateSlugSchema]))
          .optional()
      : z.string().optional(),
    issueNumber: z.boolean(),
    issueDepartmentId: z.union([z.uuid(), z.literal('')]).optional(),
    title: z
      .string()
      .trim()
      .min(1, 'กรุณากรอกชื่อเอกสาร')
      .max(200, 'ชื่อเอกสารต้องไม่เกิน 200 ตัวอักษร'),
    purpose: z.string().trim().max(1000),
    content: DocumentContentSchema.superRefine(({ documentTypeId, signers }, context) => {
      if (!templateMode && !documentTypeId) {
        context.addIssue({
          code: 'custom',
          path: ['documentTypeId'],
          message: DOCUMENT_TYPE_REQUIRED_MESSAGE,
        });
      }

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
  'templateUrlSlug',
  'purpose',
  'issueNumber',
  'issueDepartmentId',
  'content.departmentId',
  'content.documentTypeId',
  'content.documentTypeName',
  'content.defaultDocumentTypeName',
  'content.marketplaceFree',
  'content.documentDate',
  'content.subject',
  'content.urgencyLevel',
  'content.confidentialityLevel',
  'content.department',
  'content.departmentPhone',
  'content.references',
  'content.documentFieldValues',
  'content.documentNumber',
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
  'content.attachments',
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

const DEFAULT_PROPOSAL_BLOCK_POSITION = '1:12:22:7';

function putDirectiveBlock(
  editor: Editor,
  input: Parameters<typeof documentDirectiveBlockHtml>[0]
) {
  const { $to } = editor.state.selection;
  let position: number | { from: number; to: number } = $to.depth ? $to.after(1) : $to.pos;
  const blockId = directiveBlockKey(input.id);
  let attrs = {
    directiveBlock: blockId,
    textAlign: 'center',
    signaturePosition: input.position ?? null,
  };

  editor.state.doc.forEach((node, offset) => {
    if (node.attrs.directiveBlock === blockId && typeof position === 'number') {
      position = { from: offset, to: offset + node.nodeSize };
      attrs = {
        ...attrs,
        ...node.attrs,
        signaturePosition: node.attrs.signaturePosition ?? attrs.signaturePosition,
      };
    }
  });

  const html = documentDirectiveBlockHtml(input);
  const paragraph = html ? createNodeFromContent(html, editor.schema).firstChild : null;
  return (
    paragraph?.attrs.directiveBlock === blockId &&
    editor.commands.insertContentAt(position, paragraph.type.create(attrs, paragraph.content))
  );
}

function removeDirectiveBlocks(editor: Editor, key?: string) {
  return editor.commands.command(({ tr }) => {
    const ranges: { from: number; to: number }[] = [];
    tr.doc.forEach((node, from) => {
      const blockKey = readDocumentDirectiveBlock(node.attrs.directiveBlock);
      if (blockKey && (key ? blockKey === key : blockKey !== PROPOSAL_BLOCK_ID)) {
        ranges.push({ from, to: from + node.nodeSize });
      }
    });
    ranges.reverse().forEach(({ from, to }) => tr.delete(from, to));
    return true;
  });
}

function readSignatureTypography(paragraph: ProseMirrorNode) {
  const typography: DocumentSignatureTypography[] = [];
  let startOfLine = true;
  paragraph.forEach((child) => {
    if (child.type.name === 'hardBreak') {
      startOfLine = true;
    } else if (child.isText && startOfLine) {
      startOfLine = false;
      const attrs = child.marks.find(({ type }) => type.name === 'documentTextFormat')?.attrs;
      typography.push({ fontFamily: attrs?.fontFamily, fontSize: attrs?.fontSize });
    }
  });
  return typography;
}

function findMemoSignaturePlaceholder(
  doc: Pick<ProseMirrorNode, 'forEach' | 'maybeChild'>,
  position?: number
) {
  let range:
    | {
        from: number;
        to: number;
        textPosition: number;
        typography: DocumentSignatureTypography[];
      }
    | undefined;

  function scan(parent: Pick<ProseMirrorNode, 'forEach' | 'maybeChild'>, start: number) {
    parent.forEach((signature, offset, index) => {
      if (range) return;
      const from = start + offset;
      if (signature.type.name !== 'paragraph') {
        if (signature.childCount) scan(signature, from + 1);
        return;
      }
      if (signature.textContent.trim() !== DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER) return;

      const name = parent.maybeChild(index + 1);
      const role = parent.maybeChild(index + 2);
      if (
        name?.type.name !== 'paragraph' ||
        role?.type.name !== 'paragraph' ||
        !/^\(?\[ชื่อ[–-]นามสกุลผู้ลงนาม\]\)?$/.test(name.textContent.trim()) ||
        role.textContent.trim() !== '[ตำแหน่ง]'
      ) return;

      const to = from + signature.nodeSize + name.nodeSize + role.nodeSize;
      if (position !== undefined && (position <= from || position >= to)) return;
      range = {
        from,
        to,
        textPosition: from + 1,
        typography: [signature, name, role].map(
          (paragraph) => readSignatureTypography(paragraph)[0] ?? {}
        ),
      };
    });
  }

  scan(doc, 0);
  return range;
}

function readSignerSlots(doc: ProseMirrorNode) {
  const slots = new Map<string, string>();
  doc.descendants((node) => {
    if (node.type.name !== 'paragraph') return true;
    const key = readDocumentSignatureSlot(node.attrs.signatureSlot);
    if (key && node.textContent.trim()) {
      const [slotId, personId] = key.split(':');
      slots.set(slotId, personId);
    }
    return false;
  });
  return slots;
}

function findSignerBlock(editor: Editor, personId?: string, { tableOnly = false } = {}) {
  if (!personId) return undefined;
  let range:
    | {
        from: number;
        to: number;
        slotId: string;
        typography: DocumentSignatureTypography[];
      }
    | undefined;
  editor.state.doc.descendants((node, position, parent) => {
    if (range) return false;
    if (node.type.name !== 'paragraph') return true;
    if (tableOnly && parent?.type.name !== 'tableCell') return false;
    const slot = readDocumentSignatureSlot(node.attrs.signatureSlot);
    const [slotId, owner] = slot?.split(':') ?? [];
    if (owner === personId) {
      range = {
        from: position,
        to: position + node.nodeSize,
        slotId,
        typography: readSignatureTypography(node),
      };
    }
    return false;
  });
  return range;
}

function readPaperUrgency(text?: string) {
  if (text === '') return 'normal';
  return (Object.keys(INCOMING_URGENCY) as (keyof typeof INCOMING_URGENCY)[]).find(
    (key) => INCOMING_URGENCY[key] === text?.trim()
  );
}

function readCustomFieldValue(field: {
  kind: DocumentFieldKind;
  text: string;
  label: string;
  dateValue?: string;
  selections?: string;
}) {
  const { kind, text, label } = field;
  if (text === documentFieldPlaceholder(label)) return '';
  if (isMultiDocumentField(kind)) return field.selections ?? '';
  if (kind === 'time') return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text) ? `2000-01-01T${text}` : '';
  if (kind === 'date')
    return field.dateValue ?? parseDocumentThaiDate(text)?.format('YYYY-MM-DD') ?? '';
  if (kind === 'datetime') {
    const parts = /^(.+) ((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(text);
    const date = parts && parseDocumentThaiDate(parts[1]);
    return date ? `${date.format('YYYY-MM-DD')}T${parts[2]}` : '';
  }
  return text;
}

export function DocumentEditorForm({
  heading,
  adminEditorLayout,
  teacherView = false,
  document,
  initialTemplate,
  initialExampleOpen = false,
  savedTemplate,
  initialTemplateSourceKey,
  copyTitle = false,
  copiedDocument,
  copiedAttachments,
  systemTemplateEditor = false,
  templateEditorSlug,
  onTemplateCreated,
  defaultTemplateSlug,
  initialDocumentType,
  school,
  authorName,
  authorAvatarUrl,
  onSaved,
  onCancel,
}: {
  heading: (
    action?: ReactNode,
    title?: string,
    description?: string,
    onTitleClick?: () => void,
    titleDisabled?: boolean
  ) => ReactNode;
  adminEditorLayout: boolean;
  teacherView?: boolean;
  document?: UserDocument;
  initialTemplate?: string;
  initialExampleOpen?: boolean;
  savedTemplate?: DocumentTemplate;
  initialTemplateSourceKey?: string;
  copyTitle?: boolean;
  copiedDocument?: UserDocument;
  copiedAttachments?: File[];
  systemTemplateEditor?: boolean;
  templateEditorSlug?: string | null;
  onTemplateCreated?: (slug: string) => void;
  defaultTemplateSlug?: string;
  initialDocumentType?: string;
  school: Pick<SchoolProfile, 'id' | 'name' | 'document_prefix'>;
  authorName: string;
  authorAvatarUrl?: string | null;
  onSaved: (document: UserDocument) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation('common');
  const templateMode = templateEditorSlug !== undefined;
  const documents = teacherView ? paths.teacher.documents : paths.admin.documents;
  const schoolTemplateScope = teacherView ? [{ publishedOnly: true }] : [];
  const canCopyTemplate = templateEditorSlug === null;
  const schema = useMemo(
    () =>
      createDocumentEditorSchema(
        t('documentAttachments.tooMany'),
        t('documentAttachments.tooLarge'),
        templateMode
      ),
    [t, templateMode]
  );
  const client = useQueryClient();
  const templateList = useQuery({
    queryKey: [DOCUMENT_TEMPLATES_QUERY_KEY, school.id, ...schoolTemplateScope],
    queryFn: ({ signal }) => listSavedDocumentTemplates(signal),
    enabled: adminEditorLayout && !systemTemplateEditor && (!templateMode || canCopyTemplate),
  });
  const availableTemplates =
    templateList.data?.filter(({ published }) => canCopyTemplate || published) ?? [];
  const systemTemplateList = useQuery({
    queryKey: [
      SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
      systemTemplateEditor ? 'master' : 'published',
      school.id,
    ],
    queryFn: ({ signal }) => listSavedDocumentTemplates(signal, true),
    enabled: !templateMode || canCopyTemplate,
  });
  const availableSystemTemplates =
    systemTemplateList.data?.filter(({ published }) => systemTemplateEditor || published) ?? [];

  const selectableTemplates = [
    ...(templateMode && !canCopyTemplate
      ? []
      : adminEditorLayout
        ? availableTemplates.map(({ slug, title, purpose, publishedTitle, publishedPurpose }) => ({
            slug,
            name: canCopyTemplate ? title : (publishedTitle ?? title),
            description: canCopyTemplate ? purpose : (publishedPurpose ?? ''),
            source: canCopyTemplate ? 'แม่แบบโรงเรียน' : 'แม่แบบที่โรงเรียนเผยแพร่',
          }))
        : SCHOOL_DOCUMENT_TEMPLATES.map(({ slug, name, description }) => ({
            slug,
            name,
            description,
            source: 'แม่แบบและตัวอย่างเอกสาร',
          }))),
    ...availableSystemTemplates.map(({ slug: systemSlug, title, purpose }) => ({
      slug: `system:${systemSlug}`,
      name: title,
      description: purpose,
      source: systemTemplateEditor ? 'แม่แบบกลาง' : 'แม่แบบกลางที่เผยแพร่',
    })),
  ];
  const { user } = useAuthContext();
  const readOnly = Boolean(document && !['draft', 'reserved'].includes(document.status));
  const canManageAttachments = adminEditorLayout && (!document || document.status === 'draft');
  const canAppendAttachment = adminEditorLayout && !templateMode && Boolean(
    document?.content && document.status !== 'draft' && !document.incoming_registration
  );
  const signers = useQuery({
    queryKey: ['document-signers', school.id],
    queryFn: ({ signal }) => listDocumentSigners(signal),
    enabled: !systemTemplateEditor && (!readOnly || adminEditorLayout),
  });
  const signatureRoles = useQuery({
    queryKey: [DOCUMENT_SIGNATURE_ROLES_QUERY_KEY, school.id, 'options'],
    queryFn: ({ signal }) => listDocumentSignatureRoleOptions(signal),
    enabled: !systemTemplateEditor,
  });
  const [today] = useState(() => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10));
  const sourceDocument = document ?? copiedDocument;
  const copiedContent = useMemo(
    () => copiedDocument && copyDocumentContent(copiedDocument),
    [copiedDocument]
  );
  const sourceContent = document?.content ?? copiedContent;
  const initial =
    getSchoolDocumentTemplate(sourceDocument?.template_slug ?? initialTemplate ?? '') ??
    getSchoolDocumentTemplate(defaultTemplateSlug ?? '') ??
    undefined;
  const appliedTemplate = !document && initial?.slug === initialTemplate ? initial : undefined;
  const sourceTitle = sourceDocument?.title ?? savedTemplate?.title ?? appliedTemplate?.name ?? '';
  const defaults = {
    templateSlug: initial?.slug ?? '',
    templateUrlSlug: templateMode ? (templateEditorSlug ?? '') : undefined,
    issueNumber: false,
    issueDepartmentId: '',
    title: copyTitle || copiedDocument ? documentCopyTitle(sourceTitle) : sourceTitle,
    purpose: sourceDocument?.purpose ?? savedTemplate?.purpose ?? '',
    attachmentFiles: copiedAttachments ?? [],
    content:
      sourceContent ??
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
  const recipient = sourceContent?.recipient ?? '';
  defaults.content = {
    ...defaults.content,
    ...(!sourceContent && { pageMargin: 'normal' }),
    ...savedTemplate?.content,
    templateSourceKey:
      sourceContent?.templateSourceKey ?? initialTemplateSourceKey ?? appliedTemplate?.slug,
    attachmentFiles:
      document?.content?.attachmentFiles ??
      (templateMode && templateEditorSlug ? savedTemplate?.content.attachmentFiles : undefined),
    recipient,
    authorPosition: sourceContent?.authorPosition ?? '',
    signers: (
      savedTemplate?.content.signers ??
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
    body: sourceContent ? defaults.content.body : '',
    bodyHtml: sourceContent
      ? documentEditorText(
          defaults.content.bodyHtml ?? defaults.content.body,
          defaults.content.bodyHtml === undefined ? undefined : 'html',
          true
        )
      : (savedTemplate?.content.bodyHtml ??
        (appliedTemplate
          ? templateDocumentHtml(appliedTemplate, {
              ...defaults.content,
              recipient,
              documentNumber: document?.document_number ?? '',
            })
          : '')),
    sections: sourceContent ? defaults.content.sections : [],
    urgencyLevel: defaults.content.urgencyLevel ?? 'normal',
    confidentialityLevel: defaults.content.confidentialityLevel ?? 'normal',
    requireAcknowledgement: defaults.content.requireAcknowledgement ?? false,
    source: defaults.content.source ?? 'internal',
    organizationLogoUrl: defaults.content.organizationLogoUrl ?? '',
    documentTypeId:
      defaults.content.documentTypeId ??
      (!document && z.uuid().safeParse(initialDocumentType).success ? initialDocumentType : ''),
    defaultDocumentTypeName: defaults.content.defaultDocumentTypeName ?? '',
    marketplaceFree: systemTemplateEditor && !copyTitle && Boolean(defaults.content.marketplaceFree),
    externalOrganizationId: defaults.content.externalOrganizationId ?? '',
    selfSignBeforeSubmit: defaults.content.selfSignBeforeSubmit ?? false,
    incomingReviewerIds: defaults.content.incomingReviewerIds ?? (copiedDocument ? [] : undefined),
    documentNumber: document?.document_number ?? '',
  };
  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...defaults,
      content: {
        ...defaults.content,
        bodyHtml: applyIssuedNumberToHtml(
          normalizeMemoLabels(defaults.content.bodyHtml ?? ''),
          document?.document_number ?? ''
        ),
        pageHeader: mapMemoPageLabels(defaults.content.pageHeader, normalizeMemoLabels),
        pageFooter: mapMemoPageLabels(defaults.content.pageFooter, normalizeMemoLabels),
      },
    },
    mode: 'onSubmit',
  });
  const issuedDocumentNumber = document?.document_number;
  const { control, getFieldState, getValues, setValue } = methods;
  const appliedDefaultTypeId = useRef<string | undefined>(undefined);
  const defaultDocumentTypeName = useWatch({ control, name: 'content.defaultDocumentTypeName' });
  const useTemplateDefaultType = !templateMode && !document && Boolean(defaultDocumentTypeName);
  const templateDocumentTypes = useQuery({
    queryKey: ['document-type-options', school.id, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    enabled: useTemplateDefaultType && Boolean(school.id),
  });
  const templateDefaultType = templateDocumentTypes.data?.find(
    ({ name }) => name.trim() === defaultDocumentTypeName &&
      !Object.values(EXTERNAL_DOCUMENT_TYPES).some((externalName) => externalName === name.trim())
  );
  useEffect(() => {
    if (
      !useTemplateDefaultType ||
      !templateDefaultType ||
      getValues('content.documentTypeId') ||
      getFieldState('content.documentTypeId').isDirty
    )
      return;
    setValue('content.documentTypeId', templateDefaultType.id, { shouldValidate: true });
    setValue('content.documentTypeName', templateDefaultType.name);
    appliedDefaultTypeId.current = templateDefaultType.id;
  }, [getFieldState, getValues, setValue, templateDefaultType, useTemplateDefaultType]);
  useEffect(() => {
    if (!readOnly || !issuedDocumentNumber) return;
    const currentHtml = getValues('content.bodyHtml') ?? '';
    const nextHtml = applyIssuedNumberToHtml(currentHtml, issuedDocumentNumber);
    if (nextHtml !== currentHtml) setValue('content.bodyHtml', nextHtml);
    if (getValues('content.documentNumber') !== issuedDocumentNumber) {
      setValue('content.documentNumber', issuedDocumentNumber);
    }
  }, [getValues, issuedDocumentNumber, readOnly, setValue]);

  const {
    fields: signerRows,
    append: appendSigner,
    remove: removeSigner,
    insert: insertSigner,
    move: moveSigner,
  } = useFieldArray({
    control: methods.control,
    name: 'content.signers',
  });
  const signerValues = useWatch({ control: methods.control, name: 'content.signers' }) ?? [];
  const selfSignBeforeSubmit =
    useWatch({ control: methods.control, name: 'content.selfSignBeforeSubmit' }) ?? false;
  const namedSigners = signerValues.filter(({ name }) => name.trim());
  const canSelfSign = Boolean(
    user?.id && namedSigners.length === 1 && namedSigners[0].personId === user.id
  );
  const [proposalSubject, proposalReviewerIds] = useWatch({
    control: methods.control,
    name: ['content.incomingProposalSubject', 'content.incomingReviewerIds'],
  });
  const documentTypeName = useWatch({ control: methods.control, name: 'content.documentTypeName' });
  const isOfficialOrder = documentTypeName?.trim() === 'คำสั่ง';
  const canAddIssuedOrderSigner = Boolean(!templateMode && document?.canAddIssuedOrderSigner);
  const directivePlan = useWatch({ control: methods.control, name: 'content.directivePlan' });
  const directiveSteps = getDocumentDirectiveSteps(directivePlan);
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
  const [savedMarketplaceThumbnail, setSavedMarketplaceThumbnail] = useState(
    Boolean(savedTemplate?.marketplaceThumbnailId)
  );
  const [marketplaceThumbnail, setMarketplaceThumbnail] = useState<File | null>();
  const [marketplaceThumbnailError, setMarketplaceThumbnailError] = useState('');
  const [preview, setPreview] = useState<Values | null>(null);
  const [forwardActionContainer, setForwardActionContainer] = useState<HTMLDivElement | null>(null);
  const [exampleOpen, setExampleOpen] = useState(initialExampleOpen);
  const [bodyEditorVersion, setBodyEditorVersion] = useState(0);
  const [bodyEditor, setBodyEditor] = useState<Editor | null>(null);
  useEffect(() => {
    if (!bodyEditor || readOnly || templateMode) return undefined;

    type Signer = NonNullable<Values['content']['signers']>[number];
    const deletedSigners = new Map<string, { signer: Signer; index: number; selfSign: boolean }>();

    function syncSigners({ editor, transaction }: EditorEvents['update']) {
      const currentSigners = getValues('content.signers') ?? [];
      if (!currentSigners.length && !deletedSigners.size) return;

      const previousSlots = readSignerSlots(transaction.before);
      const currentSlots = readSignerSlots(editor.state.doc);
      const remainingPeople = new Set(currentSlots.values());
      const removedSlots = [...previousSlots].filter(
        ([slotId, personId]) => !currentSlots.has(slotId) && !remainingPeople.has(personId)
      );
      const selfSign = getValues('content.selfSignBeforeSubmit') === true;
      const removedIndexes = currentSigners.flatMap((signer, index) => {
        const slots = removedSlots.filter(([, personId]) => personId === signer.personId);
        if (!slots.length) return [];
        slots.forEach(([slotId]) => deletedSigners.set(slotId, { signer, index, selfSign }));
        return [index];
      });
      if (removedIndexes.length) {
        removeSigner(removedIndexes);
        if (selfSign) setValue('content.selfSignBeforeSubmit', false, { shouldDirty: true });
      }

      const restoredSigners = [...currentSlots]
        .flatMap(([slotId, personId]) => {
          const entry = deletedSigners.get(slotId);
          if (previousSlots.has(slotId) || entry?.signer.personId !== personId) return [];
          deletedSigners.delete(slotId);
          return [entry];
        })
        .sort((a, b) => a.index - b.index);
      restoredSigners.forEach(({ signer, index, selfSign: restoreSelfSign }) => {
        const current = getValues('content.signers') ?? [];
        if (current.some(({ personId }) => personId === signer.personId)) return;
        insertSigner(Math.min(index, current.length), signer, { shouldFocus: false });
        if (restoreSelfSign && !current.length) {
          setValue('content.selfSignBeforeSubmit', true, { shouldDirty: true });
        }
      });
    }

    bodyEditor.on('update', syncSigners);
    return () => {
      bodyEditor.off('update', syncSigners);
    };
  }, [bodyEditor, getValues, insertSigner, readOnly, removeSigner, setValue, templateMode]);
  const ownSignatureSlot = useEditorState({
    editor: bodyEditor,
    selector: ({ editor }) => {
      if (!editor || !user?.id || !canSelfSign || !selfSignBeforeSubmit || readOnly) return undefined;

      const slots: string[] = [];
      editor.state.doc.descendants(({ attrs }) => {
        const key = readDocumentSignatureSlot(attrs.signatureSlot);
        if (key && key.split(':')[1] === user.id) slots.push(key);
      });
      return slots.length === 1 ? slots[0] : undefined;
    },
  });
  const memoSignaturePlaceholder = useEditorState({
    editor: bodyEditor,
    selector: ({ editor }) =>
      editor && systemTemplateEditor ? findMemoSignaturePlaceholder(editor.state.doc) : undefined,
  });
  const directiveBlockIds = useEditorState({
    editor: bodyEditor,
    selector: ({ editor }) => {
      const ids: string[] = [];
      editor?.state.doc.forEach(({ attrs }) => {
        const key = readDocumentDirectiveBlock(attrs.directiveBlock);
        if (key) ids.push(key);
      });
      return ids;
    },
  });
  const hasOrphanedDirectiveBlocks = Boolean(
    directivePlan && !directiveSteps.length && directiveBlockIds?.some((id) => id !== PROPOSAL_BLOCK_ID)
  );
  useEffect(() => {
    if (!readOnly && hasOrphanedDirectiveBlocks && bodyEditor && !bodyEditor.isDestroyed) {
      removeDirectiveBlocks(bodyEditor);
    }
  }, [bodyEditor, hasOrphanedDirectiveBlocks, readOnly]);
  const [headingDialog, setHeadingDialog] = useState<ReturnType<
    typeof getClickableHeadingField
  > | null>(null);
  const [activeManagedField, setActiveManagedField] =
    useState<ReturnType<typeof getManagedHeadingFieldAt>>();
  const [focusedDetailField, setFocusedDetailField] = useState<string>();

  const [detailsSnapshot, setDetailsSnapshot] = useState<{
    fields: FieldPathValues<Values, typeof documentDetailsFields>;
    paper: Pick<Values['content'], 'bodyHtml' | 'pageHeader' | 'pageFooter'>;
  } | null>(null);
  const activeTemplateKey = useWatch({
    control: methods.control,
    name: 'content.templateSourceKey',
  });
  const [pendingTemplate, setPendingTemplate] = useState<string | null>(null);
  const [templateSearch, setTemplateSearch] = useState('');
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const templateKeyword = templateSearch.trim().toLocaleLowerCase('th');
  const visibleTemplateOptions = selectableTemplates.filter(
    ({ name, description, source, slug: optionSlug }) =>
      [name, description, source, optionSlug].some((value) =>
        value.toLocaleLowerCase('th').includes(templateKeyword)
      )
  );

  function openTemplatePicker() {
    setTemplateSearch('');
    setPendingTemplate(templateMode ? '' : (activeTemplateKey ?? ''));
  }
  const [removeTemplateOpen, setRemoveTemplateOpen] = useState(false);
  const pendingAttachments = useWatch({ control: methods.control, name: 'attachmentFiles' });
  const templateAttachments = useWatch({
    control: methods.control,
    name: 'content.attachmentFiles',
  });
  const additionalDetails = useWatch({ control: methods.control, name: additionalDetailsFields });
  const [additionalDetailsSnapshot, setAdditionalDetailsSnapshot] = useState<FieldPathValues<
    Values,
    typeof additionalDetailsFields
  > | null>(null);
  const [dueDate, acknowledgement, references, remark, attachmentsNote] =
    additionalDetailsSnapshot ?? additionalDetails;
  const additionalDetailsSummary = [
    { label: 'กำหนดดำเนินการ', value: dueDate?.split('-').reverse().join('/') },
    { label: 'การรับทราบ', value: acknowledgement ? 'ต้องการให้รับทราบ' : '' },
    { label: 'หนังสืออ้างถึง', value: references?.trim() },
    { label: 'หมายเหตุ', value: remark?.trim() },
    { label: 'รายการเอกสารแนบ', value: document ? attachmentsNote?.trim() : '' },
  ].filter(({ value }) => value);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [attachmentInDialog, setAttachmentInDialog] = useState<File | null>(null);
  const [attachmentDialogError, setAttachmentDialogError] = useState<string | null>(null);
  const attachFile = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => addMyDocumentAttachment(id, file),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['document-work-detail'] }),
      ]);
      closeAttachments();
    },
    onError: (error) => setAttachmentDialogError(error.message),
  });

  function openAttachments() {
    setAttachmentInDialog(null);
    setAttachmentDialogError(null);
    setAttachmentsOpen(true);
  }

  function closeAttachments() {
    setAttachmentsOpen(false);
    setAttachmentInDialog(null);
    setAttachmentDialogError(null);
  }

  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [showSigningWarning, setShowSigningWarning] = useState(false);
  const [signerMenu, setSignerMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const [signerDialog, setSignerDialog] = useState<{
    index: number | null;
    value?: SignerValue;
    placeholderPosition?: number;
  } | null>(null);
  function editSigner(index: number) {
    const value = methods.getValues('content.signers')?.[index];
    if (value) setSignerDialog({ index, value });
  }
  const currentTemplate = getSchoolDocumentTemplate(slug);
  const exampleTemplate = currentTemplate ?? getSchoolDocumentTemplate('memo');

  function confirmTemplateRemoval() {
    setPendingTemplate(null);
    setRemoveTemplateOpen(true);
  }

  async function changeTemplate() {
    if (
      !pendingTemplate ||
      applyingTemplate ||
      (!templateMode && pendingTemplate === activeTemplateKey)
    )
      return;
    const system = pendingTemplate.startsWith('system:');
    const selected = system
      ? availableSystemTemplates.find((item) => `system:${item.slug}` === pendingTemplate)
      : availableTemplates.find((item) => item.slug === pendingTemplate);
    let stored: DocumentTemplate | null = null;
    let importedFiles: File[] = [];
    if (selected) {
      setApplyingTemplate(true);
      try {
        const source = await client.fetchQuery({
          queryKey: system
            ? [
                SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
                systemTemplateEditor ? 'master' : 'published',
                school.id,
                selected.slug,
              ]
            : [DOCUMENT_TEMPLATES_QUERY_KEY, school.id, selected.slug, ...schoolTemplateScope],
          queryFn: ({ signal }) => getSavedDocumentTemplate(selected.slug, signal, system),
        });
        const draft = canCopyTemplate && (!system || systemTemplateEditor) ? source.draft : null;
        stored = draft ?? source.published;
        if (stored?.content.attachmentFiles?.length) {
          importedFiles = await copyTemplateAttachments(
            selected.slug,
            stored.content.attachmentFiles,
            draft ? 'draft' : 'published',
            undefined,
            system
          );
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'โหลดแม่แบบไม่สำเร็จ');
        return;
      } finally {
        setApplyingTemplate(false);
      }
      if (!stored) {
        toast.error('ไม่พบข้อมูลแม่แบบที่เลือก');
        return;
      }
    }
    const template = getSchoolDocumentTemplate(stored ? 'memo' : pendingTemplate);
    if (template) {
      const current = methods.getValues('content');
      const replaceDefaultType =
        Boolean(appliedDefaultTypeId.current) &&
        current.documentTypeId === appliedDefaultTypeId.current &&
        !methods.getFieldState('content.documentTypeId').isDirty;
      appliedDefaultTypeId.current = undefined;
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
        documentNumber: document?.document_number ?? '',
        directivePlan: current.directivePlan,
        ...(replaceDefaultType && { documentTypeId: '', documentTypeName: '' }),
      };
      methods.reset({
        templateSlug: template.slug,
        templateUrlSlug: methods.getValues('templateUrlSlug'),
        issueNumber: methods.getValues('issueNumber'),
        issueDepartmentId: methods.getValues('issueDepartmentId'),
        title:
          canCopyTemplate && stored
            ? documentCopyTitle(stored.title)
            : (stored?.title ?? template.name),
        purpose: stored?.purpose ?? (adminEditorLayout ? methods.getValues('purpose') : ''),
        attachmentFiles: [...methods.getValues('attachmentFiles'), ...importedFiles],
        content: {
          ...content,
          body: '',
          ...stored?.content,
          defaultDocumentTypeName: stored?.content.defaultDocumentTypeName ?? '',
          marketplaceFree: systemTemplateEditor && Boolean(current.marketplaceFree),
          templateSourceKey: templateMode ? undefined : pendingTemplate,
          attachmentFiles: current.attachmentFiles,
          bodyHtml: normalizeMemoLabels(
            stored?.content.bodyHtml ?? templateDocumentHtml(template, content)
          ),
          pageHeader: mapMemoPageLabels(
            stored?.content.pageHeader ?? content.pageHeader,
            normalizeMemoLabels
          ),
          pageFooter: mapMemoPageLabels(
            stored?.content.pageFooter ?? content.pageFooter,
            normalizeMemoLabels
          ),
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
    methods.setValue('content.templateSourceKey', undefined, { shouldDirty: true });
    methods.setValue('content.defaultDocumentTypeName', '', { shouldDirty: true });
    methods.setValue('content.marketplaceFree', false, { shouldDirty: true });
    methods.setValue('content.body', '', { shouldDirty: true });
    methods.setValue('content.bodyHtml', '', { shouldDirty: true });
    setBodyEditor(null);
    setBodyEditorVersion((version) => version + 1);
    setPreview(null);
    setRemoveTemplateOpen(false);
  }

  function closeHeadingDialog() {
    setHeadingDialog(null);
    setActiveManagedField(undefined);
  }

  function openDetails() {
    if (detailsSnapshot) return;
    const { bodyHtml, pageHeader: header, pageFooter: footer } = methods.getValues('content');
    setDetailsSnapshot({
      fields: methods.getValues(documentDetailsFields),
      paper: { bodyHtml, pageHeader: header, pageFooter: footer },
    });
    if (!bodyEditor || bodyEditor.isDestroyed || readOnly) return;
    const paperFields = getDocumentHeadingValues(bodyEditor, pageHeader, pageFooter);
    const urgency = readPaperUrgency(paperFields.urgency);
    if (urgency !== undefined) methods.setValue('content.urgencyLevel', urgency);
    const managed = getManagedHeadingFields(bodyEditor);
    if (managed.some(({ kind }) => isCustomDocumentField(kind))) {
      const stored = methods.getValues('content.documentFieldValues') ?? {};
      methods.setValue('content.documentFieldValues', {
        ...stored,
        ...Object.fromEntries(
          managed
            .filter(({ kind }) => isCustomDocumentField(kind))
            .map((field) => {
              const text = readCustomFieldValue(field);
              return [
                field.key,
                !templateMode && isDocumentOrderIssuerField(field) && !text
                  ? (stored[field.key] ?? school.name)
                  : text,
              ];
            })
        ),
      });
    }
    if (paperFields.references && (templateMode || !methods.getValues('content.references'))) {
      methods.setValue('content.references', paperFields.references);
    }
    if (paperFields.phone && (templateMode || !methods.getValues('content.departmentPhone'))) {
      methods.setValue('content.departmentPhone', paperFields.phone);
    }
    if (
      !templateMode ||
      (!managed.length && paperFields.department === undefined && paperFields.date === undefined)
    )
      return;

    if (paperFields.department !== undefined)
      methods.setValue('content.department', paperFields.department);
    if (paperFields.number !== undefined)
      methods.setValue('content.documentNumber', paperFields.number);
    if (paperFields.subject !== undefined) methods.setValue('content.subject', paperFields.subject);
    if (paperFields.recipient !== undefined)
      methods.setValue('content.recipient', paperFields.recipient);
    if (paperFields.date !== undefined) {
      methods.setValue(
        'content.documentDate',
        parseDocumentThaiDate(paperFields.date)?.format('YYYY-MM-DD') ?? ''
      );
    }
    const confidentiality = (
      Object.keys(INCOMING_CONFIDENTIALITY) as (keyof typeof INCOMING_CONFIDENTIALITY)[]
    ).find((key) => INCOMING_CONFIDENTIALITY[key] === paperFields.confidentiality);
    methods.setValue('content.confidentialityLevel', confidentiality ?? 'normal');
  }

  function applyDetailsToPaper(content: Values['content']) {
    if (!bodyEditor || bodyEditor.isDestroyed || !bodyEditor.isEditable) return content;
    const paperFields = getDocumentHeadingValues(
      bodyEditor,
      content.pageHeader,
      content.pageFooter
    );
    if (
      paperFields.department === undefined &&
      paperFields.date === undefined &&
      paperFields.urgency === undefined &&
      paperFields.confidentiality === undefined &&
      !getManagedHeadingFields(bodyEditor).length
    )
      return content;
    const { header, footer } = applyDocumentHeadingFields(
      bodyEditor,
      {
        department: content.department,
        phone: content.departmentPhone,
        references: content.references?.replace(/\s*\r?\n\s*/g, ' '),
        number: content.documentNumber,
        date: content.documentDate ? formatElectronicSignatureDate(content.documentDate) : '',
        subject: content.subject,
        recipient: content.recipient,
        urgency:
          content.urgencyLevel && content.urgencyLevel !== 'normal'
            ? INCOMING_URGENCY[content.urgencyLevel]
            : '',
        confidentiality:
          content.confidentialityLevel && content.confidentialityLevel !== 'normal'
            ? INCOMING_CONFIDENTIALITY[content.confidentialityLevel]
            : '',
      },
      content.pageHeader,
      content.pageFooter,
      content.documentFieldValues
    );

    const bodyHtml = bodyEditor.getHTML();
    methods.setValue('content.bodyHtml', bodyHtml, { shouldDirty: true });
    if (header !== content.pageHeader)
      methods.setValue('content.pageHeader', header, { shouldDirty: true });
    if (footer !== content.pageFooter)
      methods.setValue('content.pageFooter', footer, { shouldDirty: true });
    return { ...content, bodyHtml, pageHeader: header, pageFooter: footer };
  }

  function cancelDetails() {
    if (detailsSnapshot) {
      documentDetailsFields.forEach((name, index) => {
        const previousValue = detailsSnapshot.fields[index];
        if (methods.getValues(name) !== previousValue) {
          methods.setValue(name, previousValue, { shouldDirty: true });
        }
      });
      const { paper } = detailsSnapshot;
      if (
        bodyEditor &&
        !bodyEditor.isDestroyed &&
        methods.getValues('content.bodyHtml') !== paper.bodyHtml
      ) {
        bodyEditor.commands.setContent(paper.bodyHtml ?? '', { emitUpdate: false });
        methods.setValue('content.bodyHtml', paper.bodyHtml, { shouldDirty: true });
      }
      if (methods.getValues('content.pageHeader') !== paper.pageHeader) {
        methods.setValue('content.pageHeader', paper.pageHeader, { shouldDirty: true });
      }
      if (methods.getValues('content.pageFooter') !== paper.pageFooter) {
        methods.setValue('content.pageFooter', paper.pageFooter, { shouldDirty: true });
      }
      methods.clearErrors(documentDetailsFields);
    }
    setFocusedDetailField(undefined);
    setDetailsSnapshot(null);
  }

  function closeDetails() {
    setFocusedDetailField(undefined);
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
      errors.templateUrlSlug ||
      (adminEditorLayout && errors.purpose) ||
      content?.source ||
      content?.documentTypeId ||
      content?.externalOrganizationId ||
      content?.organizationLogoUrl ||
      content?.department ||
      content?.departmentPhone ||
      content?.references ||
      content?.documentFieldValues ||
      content?.documentDate ||
      content?.subject ||
      content?.recipient ||
      content?.urgencyLevel ||
      content?.confidentialityLevel
    ) {
      openDetails();
      return;
    }
    if (!templateMode && detailsSnapshot) closeDetails();
    if (
      adminEditorLayout &&
      !readOnly &&
      (content?.dueDate ||
        content?.requireAcknowledgement ||
        content?.references ||
        content?.remark ||
        content?.attachments)
    ) {
      openAdditionalDetails();
      return;
    }
    if (canManageAttachments && errors.attachmentFiles) {
      openAttachments();
      return;
    }
    const invalidSigner = signerRows.findIndex((_, index) => content?.signers?.[index]);
    if (!readOnly && invalidSigner >= 0) editSigner(invalidSigner);
  }

  const previewInline = methods.handleSubmit(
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

  function previewPdf() {
    if (templateMode && !systemTemplateEditor) {
      setExampleOpen(true);
      return;
    }
    if (!adminEditorLayout) {
      void previewInline();
      return;
    }

    if (readOnly && document) {
      window.open(
        `${documents.my}/${encodeURIComponent(document.id)}/preview`,
        '_blank',
        'noopener'
      );
      return;
    }

    const values = methods.getValues();
    const result = (systemTemplateEditor ? DocumentPreviewSchema : schema).safeParse({
      ...values,
      title: values.title.trim() || (systemTemplateEditor ? 'แม่แบบเอกสาร' : 'เอกสาร'),
    });
    if (!result.success) {
      void methods.handleSubmit(() => {}, onInvalid)();
      return;
    }

    const tab = window.open('', '_blank');
    if (!tab) {
      toast.error('เปิดแท็บพรีวิวไม่ได้ กรุณาอนุญาตให้เปิดหน้าต่างใหม่');
      return;
    }

    try {
      tab.opener = null;
      const { content, templateSlug, title } = result.data;
      tab.sessionStorage.setItem(
        systemTemplateEditor
          ? systemTemplatePreviewStorageKey(templateEditorSlug ?? null)
          : DOCUMENT_PREVIEW_STORAGE_KEY,
        JSON.stringify({ content, templateSlug, title })
      );
      tab.location.replace(
        systemTemplateEditor
          ? `${paths.master.systemDocumentTemplates}/${encodeURIComponent(templateEditorSlug ?? 'new')}/preview`
          : documents.detail('new/preview')
      );
    } catch {
      tab.close();
      toast.error('ไม่สามารถเตรียมข้อมูลพรีวิวเอกสารได้');
    }
  }

  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [selfSignatureImage, setSelfSignatureImage] = useState('');
  const [paperSigningSlot, setPaperSigningSlot] = useState<string>();
  const persistedSignatures = document?.content?.electronicSignatures;
  const [draftSignature, setDraftSignature] = useState<{
    slot: string;
    image: string;
    signedAt: string;
  } | undefined>(() => {
    const prior = Object.entries(persistedSignatures ?? {}).find(
      ([slot]) => slot.split(':')[1] === user?.id
    );
    return prior && !readOnly ? { slot: prior[0], ...prior[1] } : undefined;
  });
  const signatureOnPaper = draftSignature?.slot === ownSignatureSlot ? draftSignature : undefined;
  const displayedSignatures = useMemo(
    () => signatureOnPaper
      ? { [signatureOnPaper.slot]: { image: signatureOnPaper.image, signedAt: signatureOnPaper.signedAt } }
      : readOnly ? persistedSignatures : undefined,
    [persistedSignatures, readOnly, signatureOnPaper]
  );
  const closeSubmitConfirm = () => {
    setPaperSigningSlot(undefined);
    setSubmitConfirmOpen(false);
    setSelfSignatureImage('');
  };
  const mutation = useMutation({
    mutationFn: async ({
      attachmentFiles,
      content,
      send,
      signatureImage,
      ...values
    }: Omit<Values, 'templateUrlSlug'> & { send?: boolean; signatureImage?: string }) => {
      const selected = (content.signers ?? []).filter(({ name }) => name.trim());
      const first = selected[0];
      const payload = {
        ...values,
        draftSignature:
          content.selfSignBeforeSubmit && signatureImage && ownSignatureSlot
            ? { slot: ownSignatureSlot, image: signatureImage }
            : null,
        content: {
          ...content,
          signers: selected,
          authorId: first?.personId,
          authorName: first?.name ?? '',
          authorPosition: first?.position ?? '',
          signatureRole: first?.role ?? '',
        },
      };
      const saved = await (document
        ? updateMyDocument(
            document.id,
            {
              ...payload,
              ...(removedAttachmentIds.length && { removeAttachmentIds: removedAttachmentIds }),
            },
            attachmentFiles
          )
        : createMyDocument(payload, attachmentFiles));
      if (send) {
        try {
          if (content.selfSignBeforeSubmit && (
            saved.content?.selfSignBeforeSubmit !== true ||
            !Object.values(saved.content.electronicSignatures ?? {}).some(({ image }) => image === signatureImage)
          )) {
            throw new Error('ระบบยังบันทึกข้อมูลลงนามเองไม่ครบ กรุณาโหลดใหม่แล้วลองอีกครั้ง');
          }
          return {
            saved: await updateMyDocumentStatus(
              saved.id,
              'submit',
              signatureImage ? { image: signatureImage, revision: saved.updated_at } : undefined
            ),
          };
        } catch (error) {
          return {
            saved,
            sendError: error instanceof Error ? error.message : 'ส่งดำเนินการไม่สำเร็จ',
          };
        }
      }
      return { saved };
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async ({ saved, sendError }) => {
      closeDetails();
      if (sendError) toast.error(`บันทึกฉบับร่างแล้ว แต่ส่งไม่สำเร็จ — ${sendError}`);
      else if (saved.status === 'submitted') toast.success('ส่งเอกสารดำเนินการแล้ว');
      else toast.success(document ? 'บันทึกการแก้ไขเอกสารแล้ว' : 'สร้างเอกสารฉบับร่างแล้ว');
      if (saved.document_number) {
        methods.setValue('content.documentNumber', saved.document_number);
        if (bodyEditor && !bodyEditor.isDestroyed) {
          applyDocumentHeadingFields(bodyEditor, { number: saved.document_number });
        }
        methods.setValue('issueNumber', false);
        methods.setValue('issueDepartmentId', '');
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['document-work'] }),
        client.invalidateQueries({ queryKey: ['school', school.id] }),
        client.invalidateQueries({ queryKey: ['document-number-preview', school.id] }),
      ]);
      methods.resetField('attachmentFiles', { defaultValue: [] });
      setRemovedAttachmentIds([]);
      onSaved(saved);
    },
  });
  const assignSigner = useMutation({
    mutationFn: ({ documentId, assigneeId }: { documentId: string; assigneeId: string }) =>
      assignDocumentWork({ documentId, assigneeId, role: 'SIGNATORY' }),
    onSuccess: async () => {
      toast.success('มอบหมายให้ลงนามแล้ว');
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['document-work'] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });
  const assignOrderSigner = useMutation({
    mutationFn: ({ id, personId, role }: { id: string; personId: string; role: string }) =>
      assignIssuedOrderSigner(id, personId, role),
    onSuccess: async ({ signer, bodyHtml }) => {
      const html = applyIssuedNumberToHtml(bodyHtml, document?.document_number ?? '');
      methods.setValue('content.bodyHtml', html);
      if (bodyEditor && !bodyEditor.isDestroyed) {
        bodyEditor.commands.setContent(html, { emitUpdate: false });
      }
      appendSigner(signer, { shouldFocus: false });
      setSignerDialog(null);
      toast.success('มอบหมายให้ลงนามแล้ว');
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['document-work'] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });
  const templateMutation = useMutation({
    mutationFn: ({
      value,
      mode,
      slug: targetSlug,
      files,
      thumbnail,
    }: {
      value: DocumentTemplate;
      files: File[];
      thumbnail?: File | null;
      mode: 'draft' | 'publish';
      slug: string;
    }) =>
      saveDocumentTemplate(
        targetSlug,
        templateEditorSlug === null,
        mode,
        value,
        systemTemplateEditor,
        files,
        thumbnail
      ),
    onSuccess: async ({ template }, { mode, slug: targetSlug }) => {
      setSavedMarketplaceThumbnail(Boolean(template.marketplaceThumbnailId));
      setMarketplaceThumbnail(undefined);
      setMarketplaceThumbnailError('');
      if (templateMode) {
        methods.setValue('content.attachmentFiles', template.content.attachmentFiles);
        methods.resetField('attachmentFiles', { defaultValue: [] });
        setRemovedAttachmentIds([]);
      }
      await client.invalidateQueries({
        queryKey: systemTemplateEditor
          ? [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY]
          : [DOCUMENT_TEMPLATES_QUERY_KEY, school.id],
      });
      toast.success(mode === 'publish' ? 'เผยแพร่แม่แบบแล้ว' : 'บันทึกร่างแม่แบบแล้ว');
      if (templateEditorSlug === null) onTemplateCreated?.(targetSlug);
    },
    onError: (error) => toast.error(error.message),
  });
  const saving = mutation.isPending || templateMutation.isPending;
  const actionableSignatureSlots = useMemo(
    () => (ownSignatureSlot && !saving ? [ownSignatureSlot] : undefined),
    [ownSignatureSlot, saving]
  );

  function saveTemplate(values: Values, mode: 'draft' | 'publish') {
    const parsed = (
      systemTemplateEditor ? SystemDocumentTemplateSchema : SchoolDocumentTemplateSchema
    ).safeParse({
      ...values,
      content: {
        ...values.content,
        attachmentFiles: values.content.attachmentFiles?.filter(
          ({ id }) => !removedAttachmentIds.includes(id)
        ),
      },
    });
    if (!parsed.success) {
      toast.error('ข้อมูลแม่แบบไม่ถูกต้อง');
      return;
    }
    const targetSlug = templateEditorSlug || values.templateUrlSlug || crypto.randomUUID();
    if (!values.templateUrlSlug) methods.setValue('templateUrlSlug', targetSlug);
    templateMutation.mutate({
      value: parsed.data,
      slug: targetSlug,
      mode,
      files: values.attachmentFiles,
      thumbnail: systemTemplateEditor ? marketplaceThumbnail : undefined,
    });
  }

  const canSendDocument =
    !templateMode && (document?.status === 'draft' || (!document && selfSignBeforeSubmit));
  const documentActions = templateMode ? (
    <>
      <Button type="submit" variant="outlined" disabled={saving}>
        บันทึกร่าง
      </Button>
      <Button
        type="button"
        variant="contained"
        disabled={saving}
        onClick={methods.handleSubmit((values) => saveTemplate(values, 'publish'), onInvalid)}
      >
        เผยแพร่
      </Button>
    </>
  ) : (
    <>
      {!readOnly && (
        <Button
          type="submit"
          variant={canSendDocument ? 'outlined' : 'contained'}
          color="primary"
          loading={saving}
        >
          {document?.status === 'reserved' ? 'บันทึกเนื้อหาโดยใช้เลขที่จอง' : 'บันทึกฉบับร่าง'}
        </Button>
      )}
      {canSendDocument && (
        <Button
          type="button"
          variant="contained"
          aria-haspopup="dialog"
          disabled={saving}
          startIcon={<RemixIcon icon="solar:plain-outline" width={18} />}
          onClick={() => {
            setSelfSignatureImage(signatureOnPaper?.image ?? '');
            setSubmitConfirmOpen(true);
          }}
        >
          {selfSignBeforeSubmit
            ? (signatureOnPaper ? 'ส่งเสนอหนังสือ' : 'ลงนามและส่งเสนอหนังสือ')
            : 'ส่งดำเนินการ'}
        </Button>
      )}
    </>
  );

  const templateAction = currentTemplate ? (
    <ButtonGroup variant="outlined" aria-label="แม่แบบเอกสาร" sx={{ maxWidth: '100%' }}>
      <Button
        type="button"
        disabled={readOnly || saving}
        aria-haspopup={readOnly ? undefined : 'dialog'}
        onClick={openTemplatePicker}
        endIcon={!readOnly && <RemixIcon icon="eva:chevron-down-fill" />}
      >
        {currentTemplate.name}
      </Button>
      {!readOnly && (
        <Button
          type="button"
          disabled={saving}
          aria-label="เอาแม่แบบออก"
          aria-haspopup="dialog"
          onClick={confirmTemplateRemoval}
          sx={{ flexShrink: 0, px: 1 }}
        >
          <RiCloseLine size={18} aria-hidden />
        </Button>
      )}
    </ButtonGroup>
  ) : (
    <Button
      type="button"
      variant="outlined"
      aria-haspopup="dialog"
      onClick={openTemplatePicker}
      disabled={readOnly || saving}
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
      {!templateMode && document?.status === 'ready' && <Box ref={setForwardActionContainer} />}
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
      disabled={readOnly || saving}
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
      disabled={readOnly || saving}
      sx={{ flex: 1, justifyContent: 'space-between', gap: 1 }}
      slotProps={{
        wrapper: {
          sx: {
            display: 'flex',
            minHeight: 56,
            px: adminEditorLayout ? 0 : 1.5,
            ...(!adminEditorLayout && { border: 1, borderColor: 'divider', borderRadius: 1 }),
          },
        },
      }}
    />
  );

  const savedAttachments = (
    (templateMode ? templateAttachments : document?.content?.attachmentFiles) ?? []
  ).filter(({ id }) => !removedAttachmentIds.includes(id));
  const attachmentUrl = (fileId: string) =>
    templateMode && templateEditorSlug
      ? templateAttachmentUrl(templateEditorSlug, fileId, 'draft', systemTemplateEditor)
      : `/api/documents/${encodeURIComponent(document?.id ?? '')}?attachment=${encodeURIComponent(fileId)}`;

  function removePendingAttachment(file: File | string) {
    methods.setValue(
      'attachmentFiles',
      methods.getValues('attachmentFiles').filter((item) => item !== file),
      { shouldDirty: true, shouldValidate: true }
    );
  }

  const templateSidebar = memoSignaturePlaceholder ? (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1}>
        <Typography component="h3" variant="subtitle1">
          การลงนาม
        </Typography>
        <Typography variant="body2" color="text.secondary">
          เลือกผู้ลงนามเมื่อสร้างหนังสือจากแม่แบบนี้
        </Typography>
        <Button
          type="button"
          variant="outlined"
          onClick={() => {
            if (!bodyEditor || bodyEditor.isDestroyed) return;
            bodyEditor.chain().focus(memoSignaturePlaceholder.textPosition).scrollIntoView().run();
          }}
        >
          ดูตำแหน่งลงนาม
        </Button>
      </Stack>
    </Card>
  ) : undefined;
  const status = !templateMode && document ? getDocumentCardStatus(document) : undefined;
  const documentStatusRow = status && (
    <Stack
      direction="row"
      sx={{ gridColumn: '1 / -1', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
    >
      <Typography variant="body2" color="text.secondary">สถานะเอกสาร</Typography>
      <Chip label={status.label} color={status.color} size="small" variant="soft" />
    </Stack>
  );
  const documentDetailsCard = (
    <Card
      component={adminEditorLayout ? 'section' : 'fieldset'}
      aria-labelledby="document-additional-details-title"
      disabled={!adminEditorLayout && (readOnly || saving)}
      variant="outlined"
      sx={{ m: 0, p: 0, minWidth: 0 }}
    >
      {adminEditorLayout ? (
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
            <Typography id="document-additional-details-title" variant="subtitle1">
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
                disabled={saving}
                onClick={openAdditionalDetails}
              >
                {additionalDetailsSummary.length ? 'แก้ไข' : 'เพิ่ม'}
              </Button>
            )}
          </Box>
          {!systemTemplateEditor && (
            <Box sx={documentPersonCardSx}>
              <DocumentPerson
                name={authorName || '—'}
                description="ผู้จัดทำหนังสือ"
                avatarUrl={authorAvatarUrl}
              />
            </Box>
          )}
          {documentStatusRow}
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

          {(canManageAttachments || canAppendAttachment || savedAttachments.length > 0 || pendingAttachments.length > 0) && (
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
                {(canManageAttachments || canAppendAttachment) && (
                  <Button
                    type="button"
                    variant="text"
                    size="small"
                    startIcon={<RiAddLine size={16} />}
                    aria-label={t('documentAttachments.add')}
                    aria-haspopup="dialog"
                    disabled={saving || attachFile.isPending}
                    onClick={openAttachments}
                  >
                    เพิ่ม
                  </Button>
                )}
              </Box>
              {savedAttachments.length + pendingAttachments.length > 0 && (
                <Box
                  component="ul"
                  sx={{ m: 0, mt: 1, p: 0, display: 'grid', gap: 0.75, listStyle: 'none' }}
                >
                  {savedAttachments.map((file) => (
                    <Box
                      key={file.id}
                      component="li"
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        pr: canManageAttachments ? 0.5 : 0,
                        borderRadius: 1,
                        bgcolor: 'background.neutral',
                      }}
                    >
                      <ListItemButton
                        component="a"
                        href={attachmentUrl(file.id)}
                        sx={{
                          gap: 1,
                          pr: canManageAttachments ? 0 : undefined,
                          borderRadius: 1,
                          minWidth: 0,
                          '&:hover': { bgcolor: 'transparent' },
                          '&:hover .attachment-download-icon': { bgcolor: 'action.hover' },
                        }}
                      >
                        <Box
                          component="img"
                          src={getFileIcon(file.name)}
                          alt=""
                          sx={{ width: 22, height: 22, flexShrink: 0 }}
                        />
                        <Typography variant="body2" sx={{ flex: 1, overflowWrap: 'anywhere' }}>
                          {file.name}
                        </Typography>
                        <Box
                          className="attachment-download-icon"
                          sx={{
                            display: 'grid',
                            placeItems: 'center',
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            flexShrink: 0,
                          }}
                        >
                          <RiDownloadLine size={18} aria-hidden />
                        </Box>
                      </ListItemButton>
                      {canManageAttachments && (
                        <IconButton
                          type="button"
                          size="small"
                          aria-label={t('documentAttachments.remove', { name: file.name })}
                          disabled={saving}
                          onClick={() => setRemovedAttachmentIds((ids) => [...ids, file.id])}
                        >
                          <RiCloseLine size={18} />
                        </IconButton>
                      )}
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
                      <Box
                        component="img"
                        src={getFileIcon(file.name)}
                        alt=""
                        sx={{ width: 22, height: 22, flexShrink: 0 }}
                      />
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
                        disabled={readOnly || saving}
                        onClick={() => removePendingAttachment(file)}
                      >
                        <RiCloseLine size={18} />
                      </IconButton>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}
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
            {documentStatusRow}
            <Field.Text
              name="purpose"
              label="รายละเอียดเอกสาร"
              multiline
              minRows={2}
              sx={{ gridColumn: '1 / -1' }}
            />
            <Field.Text name="content.references" label="หนังสืออ้างถึง" multiline minRows={2} />
            <Field.Text name="content.attachments" label="รายการเอกสารแนบ" multiline minRows={2} />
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
  );
  const insertProposalBlock = (subject: string, names: string[]) => {
    if (!bodyEditor || bodyEditor.isDestroyed || readOnly || saving) return;
    let typography: DocumentSignatureTypography[] | undefined;
    bodyEditor.state.doc.descendants((node) => {
      if (typography) return false;
      if (readDocumentSignatureSlot(node.attrs.signatureSlot)) {
        typography = readSignatureTypography(node);
        return false;
      }
      return true;
    });
    typography ??= findMemoSignaturePlaceholder(bodyEditor.state.doc)?.typography;

    const lineFormats = Object.fromEntries(
      names.flatMap((_, index) =>
        [0, 1, 2].map((line) => {
          const format = typography?.[line] ?? typography?.[0];
          return [
            `detail-${index * 3 + line}`,
            {
              fontSize: format?.fontSize,
              formatting: {
                fontFamily: DOCUMENT_FONT_FAMILIES.find((family) => family === format?.fontFamily),
              },
            },
          ] as const;
        })
      )
    );
    const inserted = putDirectiveBlock(bodyEditor, {
      id: PROPOSAL_BLOCK_ID,
      name: subject,
      assignee: names.join(', '),
      signaturePlaceholders: names,
      position: DEFAULT_PROPOSAL_BLOCK_POSITION,
      lineFormats,
    });
    if (!inserted) toast.error('แทรกบล็อกการเสนอหนังสือไม่สำเร็จ');
  };

  const documentCards = systemTemplateEditor ? (
    <>
      {documentDetailsCard}
      {!readOnly && (
        <Card variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1.25}>
            <Typography component="h2" variant="subtitle1">
              ภาพปก Marketplace
            </Typography>
            <Typography variant="body2" color="text.secondary">
              JPG, PNG หรือ WebP ไม่เกิน 2 MB ภาพจะขึ้นบน Marketplace เมื่อเผยแพร่แม่แบบ
            </Typography>
            {marketplaceThumbnail ? (
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                {marketplaceThumbnail.name}
              </Typography>
            ) : savedMarketplaceThumbnail && marketplaceThumbnail !== null ? (
              <Typography variant="body2">มีภาพปกที่บันทึกไว้แล้ว</Typography>
            ) : null}
            {marketplaceThumbnailError && (
              <Typography variant="body2" color="error" role="status">
                {marketplaceThumbnailError}
              </Typography>
            )}
            <Stack direction="row" flexWrap="wrap" gap={1}>
              <Button component="label" variant="outlined" size="small" disabled={saving}>
                เลือกภาพปก
                <input
                  type="file"
                  hidden
                  disabled={saving}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (!file) return;
                    if (!isMarketplaceThumbnailFile(file)) {
                      setMarketplaceThumbnailError('เลือกไฟล์ JPG, PNG หรือ WebP ขนาดไม่เกิน 2 MB');
                      return;
                    }
                    setMarketplaceThumbnailError('');
                    setMarketplaceThumbnail(file);
                  }}
                />
              </Button>
              {(marketplaceThumbnail || (savedMarketplaceThumbnail && marketplaceThumbnail !== null)) && (
                <Button
                  size="small"
                  color="inherit"
                  disabled={saving}
                  onClick={() => {
                    setMarketplaceThumbnail(marketplaceThumbnail ? undefined : null);
                    setMarketplaceThumbnailError('');
                  }}
                >
                  {marketplaceThumbnail ? 'ยกเลิกภาพที่เลือก' : 'นำภาพปกออก'}
                </Button>
              )}
            </Stack>
          </Stack>
        </Card>
      )}
      {templateSidebar}
    </>
  ) : (
    <>
      {documentDetailsCard}
      <Card
        component="fieldset"
        disabled={saving}
        variant="outlined"
        sx={{
          m: 0,
          p: adminEditorLayout ? 2 : 3,
          minWidth: 0,
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            sm: adminEditorLayout ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
          },
        }}
      >
        {!adminEditorLayout && (
          <>
            <Typography variant="subtitle1" sx={{ gridColumn: '1 / -1' }}>
              การลงนาม
            </Typography>
            <Box sx={documentPersonCardSx}>
              <DocumentPerson
                name={authorName || '—'}
                description="ผู้จัดทำหนังสือ"
                avatarUrl={authorAvatarUrl}
              />
            </Box>
          </>
        )}
        <Box
          sx={{
            gridColumn: '1 / -1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Typography component={adminEditorLayout ? 'h2' : 'h3'} variant={adminEditorLayout ? 'h6' : 'subtitle2'}>
            {adminEditorLayout ? 'การลงนาม' : 'ผู้ลงนาม'}
          </Typography>
          {(!readOnly || canAddIssuedOrderSigner) && (
            <Button
              type="button"
              size="small"
              startIcon={<RiAddLine size={18} />}
              disabled={saving || assignOrderSigner.isPending || signerRows.length >= MAX_DOCUMENT_SIGNERS}
              aria-haspopup="dialog"
              onClick={() => setSignerDialog({ index: null })}
            >
              เพิ่ม
            </Button>
          )}
        </Box>
        {canAddIssuedOrderSigner && !namedSigners.length && (
          <Typography variant="caption" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
            ออกเลขคำสั่งแล้ว · รอเพิ่มผู้ลงนาม
          </Typography>
        )}
        {!templateMode && !readOnly && (canSelfSign || selfSignBeforeSubmit) && (
          <Field.Checkbox
            name="content.selfSignBeforeSubmit"
            label="ลงนามด้วยตนเองก่อนส่ง"
            disabled={saving}
            sx={{ '& .MuiFormControlLabel-label': { typography: 'body2' } }}
            slotProps={{
              wrapper: { sx: { gridColumn: '1 / -1', bgcolor: 'background.neutral', borderRadius: 1 } },
              checkbox: { size: 'small' },
            }}
          />
        )}
        {showSigningWarning && <DocumentSigningWarning />}
        {signerRows.map((row, index) => {
          const current = signerValues[index] ?? row;
          const avatarUrl = availableSigners.find(({ id }) => id === current.personId)?.avatarUrl;
          const signatureRole = current.role;
          const roleName = signatureRoles.data?.find(({ code }) => code === signatureRole)?.name;
          const signedBeforeSubmission =
            readOnly && Boolean(document?.content?.selfSignBeforeSubmit) &&
            Object.keys(document?.content?.electronicSignatures ?? {}).some(
              (key) => key.split(':')[1] === current.personId
            );
          const editableSignature = !readOnly && current.personId === user?.id ? signatureOnPaper : undefined;
          const signingTask = document?.workflow?.findLast(
            (task) => task.assignee_id === current.personId && task.role_code === 'SIGNATORY'
          );
          return (
            <Box
              key={row.id}
              role="group"
              aria-label={`ผู้ลงนามคนที่ ${index + 1}`}
              sx={{
                ...documentPersonCardSx,
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                alignItems: 'start',
                columnGap: 0.75,
                rowGap: 0.5,
              }}
            >
              <DocumentPerson
                name={current.name || 'ยังไม่ได้ระบุชื่อผู้ลงนาม'}
                description={[current.position, roleName || signatureRole || 'ยังไม่ได้ระบุหน้าที่']
                  .filter(Boolean)
                  .join(' · ')}
                avatarUrl={avatarUrl}
              />
              <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
                {signedBeforeSubmission && <Chip size="small" color="success" label="ลงนามแล้ว" />}
                {document?.status === 'submitted' && !signedBeforeSubmission &&
                  current.personId &&
                  (signingTask ? (
                    <Chip
                      size="small"
                      variant="soft"
                      color={signingTask.result === 'rejected' ? 'error' : signingTask.result === 'done' ? 'success' : 'info'}
                      label={signingTask.result === 'rejected' ? 'ปฏิเสธ/ไม่อนุมัติ' : signingTask.result === 'done' ? 'ลงนามแล้ว' : 'รอลงนาม'}
                    />
                  ) : (
                    <Button
                      type="button"
                      size="small"
                      sx={{ flexShrink: 0 }}
                      disabled={assignSigner.isPending}
                      loading={
                        assignSigner.isPending &&
                        assignSigner.variables?.assigneeId === current.personId
                      }
                      onClick={() => {
                        if (current.personId) {
                          assignSigner.mutate({
                            documentId: document.id,
                            assigneeId: current.personId,
                          });
                        }
                      }}
                    >
                      มอบหมายลงนาม
                    </Button>
                  ))}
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
                      disabled={saving}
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
                      {editableSignature && (
                        <MenuItem
                          sx={{ color: 'error.main' }}
                          onClick={() => {
                            setSignerMenu(null);
                            setDraftSignature(undefined);
                          }}
                        >
                          <ListItemIcon sx={{ color: 'inherit' }}>
                            <RemixIcon icon="solar:trash-bin-trash-linear" width={18} />
                          </ListItemIcon>
                          ลบลายเซ็น
                        </MenuItem>
                      )}
                      <MenuItem
                        disabled={
                          !bodyEditor ||
                          saving ||
                          !current.personId ||
                          !current.name.trim() ||
                          !signatureRole ||
                          Boolean(bodyEditor && findSignerBlock(bodyEditor, current.personId))
                        }
                        onClick={() => {
                          setSignerMenu(null);
                          if (!bodyEditor || bodyEditor.isDestroyed) return;
                          if (findSignerBlock(bodyEditor, current.personId)) return;
                          const placeholder = findMemoSignaturePlaceholder(bodyEditor.state.doc);
                          const block = documentSignatureSlotHtml(
                            current,
                            crypto.randomUUID(),
                            undefined,
                            placeholder?.typography
                          );
                          if (!block) return;
                          const { $to } = bodyEditor.state.selection;
                          const position = $to.depth ? $to.after(1) : $to.pos;
                          bodyEditor.commands.insertContentAt(
                            placeholder ? { from: placeholder.from, to: placeholder.to } : position,
                            block,
                            { updateSelection: true }
                          );
                        }}
                      >
                        <ListItemIcon>
                          <RiAddLine size={18} />
                        </ListItemIcon>
                        แทรกบล็อกลงนาม
                      </MenuItem>
                      {signerRows.length > 1 && (
                        <MenuItem
                          disabled={saving || index === 0}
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
                          disabled={saving || index === signerRows.length - 1}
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
                          if (bodyEditor && !bodyEditor.isDestroyed) {
                            const block = findSignerBlock(bodyEditor, current.personId, { tableOnly: true });
                            if (block) {
                              bodyEditor.commands.insertContentAt(
                                { from: block.from, to: block.to },
                                [
                                  DOCUMENT_MEMO_SIGNATURE_PLACEHOLDER,
                                  '([ชื่อ–นามสกุลผู้ลงนาม])',
                                  '[ตำแหน่ง]',
                                ]
                                  .map(
                                    (label, line) =>
                                      `<p style="text-align:center">${formatDocumentSignatureLine(label, block.typography[line] ?? block.typography[0])}</p>`
                                  )
                                  .join('')
                              );
                            }
                          }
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
              </Stack>
              {editableSignature && (
                <Box
                  sx={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 0.5,
                    flexWrap: 'wrap',
                  }}
                >
                  <Chip size="small" variant="soft" color="success" label="ลงนามแล้ว" />
                  <Button
                    sx={{ minHeight: 28, py: 0.25, ml: 'auto' }}
                    type="button"
                    size="small"
                    startIcon={<RiPencilLine size={16} />}
                    aria-haspopup="dialog"
                    disabled={saving}
                    onClick={() => {
                      setSelfSignatureImage('');
                      setPaperSigningSlot(editableSignature.slot);
                    }}
                  >
                    แก้ไขลายเซ็น
                  </Button>
                </Box>
              )}
            </Box>
          );
        })}
      </Card>
      {!templateMode &&
        (isOfficialOrder || selfSignBeforeSubmit || copiedDocument || proposalSubject || proposalReviewerIds !== undefined) && (
          <IncomingBookProposalCard
            schoolId={school.id}
            title={isOfficialOrder ? 'เสนอพิจารณา / ตรวจสอบ' : undefined}
            subject={proposalSubject ?? ''}
            reviewerIds={proposalReviewerIds ?? []}
            disabled={readOnly || saving}
            inserted={directiveBlockIds?.includes(PROPOSAL_BLOCK_ID)}
            onInsert={bodyEditor ? insertProposalBlock : undefined}
            onChange={(ids, subject, names) => {
              if (bodyEditor && !bodyEditor.isDestroyed && directiveBlockIds?.includes(PROPOSAL_BLOCK_ID)) {
                if (ids.length && subject && names) insertProposalBlock(subject, names);
                else removeDirectiveBlocks(bodyEditor, PROPOSAL_BLOCK_ID);
              }
              methods.setValue('content.incomingReviewerIds', ids, { shouldDirty: true });
              methods.setValue('content.incomingProposalSubject', subject, { shouldDirty: true });
            }}
          />
        )}
      {(!readOnly || (adminEditorLayout && directiveSteps.length > 0)) && (
        <DocumentDirectiveCard
          schoolId={school.id}
          authorName={authorName}
          compact={adminEditorLayout}
          allowSignature={!templateMode}
          disabled={readOnly || !bodyEditor || saving}
          steps={directiveSteps}
          insertedIds={directiveSteps
            .filter(({ id }) => directiveBlockIds?.includes(directiveBlockKey(id)))
            .map(({ id }) => id)}
          onRemoveBlock={(id) => {
            if (!bodyEditor || bodyEditor.isDestroyed) return false;
            return removeDirectiveBlocks(
              bodyEditor,
              directiveSteps.length > 1 ? directiveBlockKey(id) : undefined
            );
          }}
          onChange={(steps) =>
            methods.setValue('content.directivePlan', { steps }, { shouldDirty: true })
          }
          onInsert={({
            id,
            name,
            assignee,
            details,
            addressee,
            signedByName,
            signatureImage,
            signatureDate,
          }) => {
            if (!bodyEditor || bodyEditor.isDestroyed) return false;
            const { fontFamily, fontSize } = getDocumentBodyTypography(bodyEditor.getHTML());
            const inserted = putDirectiveBlock(bodyEditor, {
              id,
              name,
              assignee,
              details,
              addressee,
              signedByName,
              signatureImage,
              signatureDate,
              fontSize,
              formatting: { fontFamily },
            });
            if (!inserted) toast.error('แทรกบล็อกเกษียนในหนังสือไม่สำเร็จ');
            return Boolean(inserted);
          }}
        />
      )}
      {!templateMode && document?.status === 'ready' && (
        <DocumentForwardCard
          document={document}
          schoolId={school.id}
          actionContainer={forwardActionContainer}
        />
      )}
      {document && (
        <DocumentWorkflowCard
          document={document}
          authorName={authorName}
          authorAvatarUrl={authorAvatarUrl}
          roles={signatureRoles.data}
        />
      )}
    </>
  );

  const saveDocument = (values: Values, send = false, signatureImage?: string) => {
    if (saving) return;
    if (templateMode) {
      saveTemplate(values, 'draft');
      return;
    }
    const message = getDocumentSigningError(values.content);
    if (message) {
      if (detailsSnapshot) closeDetails();
      setShowSigningWarning(true);
      return;
    }
    setShowSigningWarning(false);
    const editor = bodyEditor && !bodyEditor.isDestroyed ? bodyEditor : undefined;
    const paperUrgency =
      !detailsSnapshot && editor
        ? readPaperUrgency(
            getDocumentHeadingValues(editor, values.content.pageHeader, values.content.pageFooter)
              .urgency
          )
        : undefined;
    const content = detailsSnapshot
      ? applyDetailsToPaper(values.content)
      : {
          ...values.content,
          bodyHtml: editor?.getHTML() ?? values.content.bodyHtml,
          urgencyLevel: paperUrgency ?? values.content.urgencyLevel,
        };
    if (send && content.selfSignBeforeSubmit) {
      const signer = (content.signers ?? []).filter(({ name }) => name.trim());
      const slots = documentSignatureBlocks(content.bodyHtml).blocks;
      if (
        signer.length !== 1 ||
        signer[0].personId !== user?.id ||
        slots.filter(({ key }) => key.split(':')[1] === user?.id).length !== 1
      ) {
        toast.error('กรุณาระบุตัวเองเป็นผู้ลงนามเพียงคนเดียวและแทรกบล็อกลงนามก่อนส่ง');
        return;
      }
      if (!content.incomingProposalSubject || !content.incomingReviewerIds?.length) {
        toast.error('กรุณาระบุหัวข้อและเลือกผู้พิจารณาในการเสนอหนังสือ');
        return;
      }
      if (!readElectronicSignatureImage(signatureImage)) {
        toast.error('กรุณาลงลายเซ็นก่อนส่งเสนอหนังสือ');
        return;
      }
    }
    mutation.mutate({
      ...values,
      content,
      send,
      signatureImage: signatureImage ?? signatureOnPaper?.image,
    });
    if (send) closeSubmitConfirm();
  };
  const saveDraft = methods.handleSubmit((values) => saveDocument(values), onInvalid);

  return (
    <Form methods={methods} onSubmit={saveDraft}>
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
            (
              <Tooltip title={readOnly ? 'ดูข้อมูลเอกสาร' : documentNameAction}>
                <span>
                  <IconButton
                    type="button"
                    aria-label={readOnly ? 'ดูข้อมูลเอกสาร' : documentNameAction}
                    sx={{ border: 1, borderColor: 'divider' }}
                    aria-haspopup="dialog"
                    disabled={saving}
                    onClick={openDetails}
                  >
                    {readOnly ? (
                      <RemixIcon icon="solar:eye-linear" width={22} />
                    ) : hasDocumentTitle ? (
                      <RiPencilLine size={22} />
                    ) : (
                      <RiAddLine size={22} />
                    )}
                  </IconButton>
                </span>
              </Tooltip>
            ),
            documentTitle,
            documentDescription,
            readOnly ? undefined : openDetails,
            saving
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
            {canCopyTemplate && (
              <Button
                type="button"
                variant="outlined"
                aria-haspopup="dialog"
                onClick={openTemplatePicker}
                disabled={saving}
                endIcon={<RemixIcon icon="eva:chevron-down-fill" />}
              >
                ทำสำเนาจากแม่แบบ
              </Button>
            )}
            {!templateMode && !readOnly && templateAction}
            {previewActions}
            {adminEditorLayout && documentActions}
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
                  electronicSignatures: displayedSignatures,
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
              disabled={saving}
              inert={saving}
              onClick={(event) => {
                if (
                  saving ||
                  !bodyEditor ||
                  bodyEditor.isDestroyed ||
                  !(event.target instanceof Element)
                ) {
                  return;
                }
                const { view } = bodyEditor;
                if (
                  !view.dom.contains(event.target) ||
                  !event.target.closest('p') ||
                  event.target.closest('[data-sign-document-slot]')
                ) return;
                const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
                if (!hit) return;
                if (!readOnly && !templateMode) {
                  const placeholder = findMemoSignaturePlaceholder(bodyEditor.state.doc, hit.pos);
                  if (placeholder) {
                    setSignerDialog({
                      index: null,
                      placeholderPosition: placeholder.textPosition,
                    });
                    return;
                  }
                }
                const managed = getManagedHeadingFieldAt(bodyEditor, hit.pos);
                if (managed && (readOnly || getDocumentFieldPresentation(managed) === 'details')) {
                  setFocusedDetailField(
                    isCustomDocumentField(managed.kind) ? managed.key : managed.kind
                  );
                  openDetails();
                  return;
                }
                const field = getClickableHeadingField(bodyEditor, hit.pos);
                if (field || managed) {
                  setActiveManagedField(managed);
                  setHeadingDialog(field ?? null);
                }
              }}
              variant="outlined"
              sx={{
                m: 0,
                minWidth: 0,
                display: 'grid',
                ...(adminEditorLayout && {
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
                onCreate={({ editor }) => {
                  if (document?.document_number && editor.isEditable) {
                    applyDocumentHeadingFields(editor, { number: document.document_number });
                  }
                  if (editor.isEditable) {
                    editor.commands.command(({ tr }) => {
                      tr.doc.forEach((node, position) => {
                        if (node.attrs.directiveBlock === PROPOSAL_BLOCK_ID && !node.attrs.signaturePosition) {
                          tr.setNodeMarkup(position, undefined, {
                            ...node.attrs,
                            signaturePosition: DEFAULT_PROPOSAL_BLOCK_POSITION,
                          });
                        }
                      });
                      if (tr.docChanged) tr.setMeta('addToHistory', false);
                      return true;
                    });
                  }
                  setBodyEditor(editor);
                }}
                placeholder={
                  !currentTemplate || memo ? 'พิมพ์เนื้อความเอกสาร…' : 'พิมพ์ข้อความเพิ่มเติม…'
                }
                editable={!readOnly}
                changeDelay={0}
                fullItem
                documentFormat
                onDocumentDateChange={(date) =>
                  methods.setValue('content.documentDate', date, { shouldDirty: true })
                }
                slotProps={
                  adminEditorLayout ? { wrapper: { sx: { borderRadius: 'inherit' } } } : undefined
                }
                documentSidebar={adminEditorLayout ? documentCards : undefined}
                documentSignatures={displayedSignatures}
                actionableSignatureSlots={actionableSignatureSlots}
                onSignDocumentSlot={(slot) => {
                  if (slot !== ownSignatureSlot || saving) return;
                  setSelfSignatureImage('');
                  setPaperSigningSlot(slot);
                }}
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
                  onShowExample: exampleTemplate ? () => setExampleOpen(true) : undefined,
                }}
                allowMedia={false}
                editorProps={{ attributes: { 'aria-label': 'เนื้อหาเอกสาร' } }}
                sx={{
                  ...(adminEditorLayout && {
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
                  ...documentBodyTypographySx,
                }}
              />
              {!memo &&
                sections.map((section, index) => (
                  <Box key={index} sx={{ display: 'grid', gap: 1.5 }}>
                    <Field.Text
                      name={`content.sections.${index}.title`}
                      label={`หัวข้อที่ ${index + 1}`}
                      disabled={readOnly}
                    />
                    <Field.Text
                      name={`content.sections.${index}.text`}
                      label="เนื้อหา"
                      disabled={readOnly}
                      multiline
                      minRows={4}
                    />
                  </Box>
                ))}
            </Card>
            {!adminEditorLayout && documentCards}
          </Box>
        </Box>

        {signerDialog && (
          <DocumentSignerDialog
            initialValue={signerDialog.value}
            insertOnSave={signerDialog.placeholderPosition !== undefined}
            people={availableSigners}
            roles={signatureRoles.data ?? []}
            loadingPeople={signers.isFetching}
            loadingRoles={signatureRoles.isPending}
            peopleError={signers.isError}
            rolesError={signatureRoles.isError}
            disabled={(readOnly && !canAddIssuedOrderSigner) || saving || assignOrderSigner.isPending}
            onClose={() => {
              if (!assignOrderSigner.isPending) setSignerDialog(null);
            }}
            canInsertBlock={Boolean(
              !readOnly && !canAddIssuedOrderSigner && bodyEditor && !bodyEditor.isDestroyed
            )}
            onSave={(value, insertBlock) => {
              if (canAddIssuedOrderSigner && document) {
                if (!value.personId) {
                  toast.error('กรุณาเลือกผู้ลงนามจากรายชื่อบุคลากร');
                  return;
                }
                assignOrderSigner.mutate({ id: document.id, personId: value.personId, role: value.role });
                return;
              }
              if (insertBlock && (!bodyEditor || bodyEditor.isDestroyed || !value.personId)) {
                toast.error('ไม่สามารถแทรกบล็อกลงนามในหนังสือได้');
                return;
              }

              if (bodyEditor && !bodyEditor.isDestroyed && value.personId) {
                const existing = findSignerBlock(bodyEditor, signerDialog.value?.personId);
                if (
                  insertBlock &&
                  value.personId !== signerDialog.value?.personId &&
                  findSignerBlock(bodyEditor, value.personId)
                ) {
                  toast.error('ผู้ลงนามคนนี้มีบล็อกลงนามในหนังสือแล้ว');
                  return;
                }

                const clickedPosition = signerDialog.placeholderPosition;
                const placeholder = findMemoSignaturePlaceholder(bodyEditor.state.doc, clickedPosition);
                if (clickedPosition !== undefined && !placeholder) {
                  toast.error('ไม่พบตำแหน่งลงนามที่เลือก กรุณาเลือกตำแหน่งอีกครั้ง');
                  return;
                }
                const target = existing ?? placeholder;
                if (target || insertBlock) {
                  const slotId = existing?.slotId ?? crypto.randomUUID();
                  const originalHtml = savedTemplate?.content.bodyHtml;
                  const originalTypography =
                    existing &&
                    !existing.typography.some(({ fontFamily, fontSize }) => fontFamily || fontSize) &&
                    originalHtml
                      ? findMemoSignaturePlaceholder(
                          createNodeFromContent(originalHtml, bodyEditor.schema)
                        )?.typography
                      : undefined;
                  const block = documentSignatureSlotHtml(
                    value,
                    slotId,
                    undefined,
                    originalTypography ?? target?.typography
                  );
                  const { $to } = bodyEditor.state.selection;
                  const position = target
                    ? { from: target.from, to: target.to }
                    : $to.depth
                      ? $to.after(1)
                      : $to.pos;
                  const inserted =
                    block &&
                    bodyEditor.commands.insertContentAt(position, block, {
                      updateSelection: insertBlock,
                    });
                  if (insertBlock && !inserted) {
                    toast.error('ไม่สามารถแทรกบล็อกลงนามในหนังสือได้');
                    return;
                  }
                }
              }
              const signerIndex =
                signerDialog.placeholderPosition === undefined
                  ? signerDialog.index
                  : (methods.getValues('content.signers') ?? []).findIndex(
                      ({ personId }) => personId === value.personId
                    );
              if (signerIndex === null || signerIndex < 0) {
                appendSigner(value, { shouldFocus: false });
              } else {
                methods.setValue(`content.signers.${signerIndex}`, value, {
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
              {(document || templateMode) && (
                <Field.Text
                  name="content.attachments"
                  label="รายการเอกสารแนบ"
                  multiline
                  minRows={2}
                />
              )}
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
                if (!(await methods.trigger(additionalDetailsFields))) return;
                const updatedReferences = methods.getValues('content.references');
                const previousReferences =
                  additionalDetailsSnapshot?.[
                    additionalDetailsFields.indexOf('content.references')
                  ];
                if (
                  bodyEditor &&
                  !bodyEditor.isDestroyed &&
                  updatedReferences !== previousReferences
                ) {
                  applyDocumentHeadingFields(bodyEditor, {
                    references: updatedReferences?.replace(/\s*\r?\n\s*/g, ' ') ?? '',
                  });
                }
                setAdditionalDetailsSnapshot(null);
              }}
            >
              เสร็จสิ้น
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog
          open={attachmentsOpen}
          onClose={attachFile.isPending ? undefined : closeAttachments}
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
              maxFiles={1}
              previewOrientation="vertical"
              value={attachmentInDialog ? [attachmentInDialog] : []}
              disabled={saving || attachFile.isPending || Boolean(attachmentInDialog)}
              aria-labelledby="document-attachments-title"
              helperText={t('documentAttachments.hint')}
              onDrop={([file]) => {
                if (!file || attachmentInDialog) return;
                setAttachmentInDialog(file);
                setAttachmentDialogError(null);
              }}
              onRemove={() => {
                if (attachFile.isPending) return;
                setAttachmentInDialog(null);
                setAttachmentDialogError(null);
              }}
            />
            {attachmentDialogError && <Alert severity="error">{attachmentDialogError}</Alert>}
          </DialogContent>
          <DialogActions>
            <Button type="button" color="inherit" onClick={closeAttachments} disabled={attachFile.isPending}>
              {t('actions.cancel')}
            </Button>
            <Button
              type="button"
              variant="contained"
              loading={attachFile.isPending}
              disabled={canAppendAttachment && !attachmentInDialog}
              onClick={() => {
                const current = methods.getValues('attachmentFiles');
                const next = attachmentInDialog ? [...current, attachmentInDialog] : current;
                if (savedAttachments.length + next.length > DOCUMENT_ATTACHMENT_LIMIT) {
                  setAttachmentDialogError(t('documentAttachments.tooMany'));
                  return;
                }
                const validated = schema.shape.attachmentFiles.safeParse(next);
                if (!validated.success) {
                  setAttachmentDialogError(validated.error.issues[0].message);
                  return;
                }
                if (canAppendAttachment && document && attachmentInDialog) {
                  attachFile.mutate({ id: document.id, file: attachmentInDialog });
                  return;
                }
                if (attachmentInDialog) {
                  methods.setValue('attachmentFiles', validated.data, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                }
                closeAttachments();
              }}
            >
              {t('documentAttachments.done')}
            </Button>
          </DialogActions>
        </Dialog>

        {exampleOpen && (templateMode || savedTemplate) && (
          <Dialog open fullWidth maxWidth="lg" onClose={() => setExampleOpen(false)}>
            <DialogTitle>พรีวิวแม่แบบ</DialogTitle>
            <DialogContent dividers>
              <Preview
                content={methods.getValues('content')}
                title={methods.getValues('title') || 'แม่แบบเอกสาร'}
                template={exampleTemplate ?? undefined}
              />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setExampleOpen(false)}>ปิด</Button>
            </DialogActions>
          </Dialog>
        )}

        {exampleOpen && !templateMode && !savedTemplate && exampleTemplate && (
          <DocumentExamplePdfDialog
            open
            template={exampleTemplate}
            onClose={() => setExampleOpen(false)}
          />
        )}

        {activeManagedField &&
          isCustomDocumentField(activeManagedField.kind) &&
          bodyEditor &&
          !bodyEditor.isDestroyed &&
          !readOnly && (
            <DocumentCustomFieldDialog
              key={activeManagedField.key}
              kind={activeManagedField.kind}
              source={activeManagedField.optionSource}
              dateDisplay={activeManagedField.dateDisplay}
              schoolId={school.id}
              title={getDocumentFieldPrompt({ label: activeManagedField.label })}
              label={getDocumentFieldPrompt(activeManagedField)}
              value={readCustomFieldValue(activeManagedField)}
              onClose={closeHeadingDialog}
              onApply={(value) => {
                applyDocumentHeadingFields(bodyEditor, {}, undefined, undefined, {
                  [activeManagedField.key]: value,
                });
                methods.setValue(`content.documentFieldValues.${activeManagedField.key}`, value, {
                  shouldDirty: true,
                });
                closeHeadingDialog();
              }}
            />
          )}

        {headingDialog === 'number' && (
          <DocumentNumberDialog
            officialOrder={isOfficialOrder}
            prompt={activeManagedField && getDocumentFieldPrompt(activeManagedField)}
            number={
              templateMode && bodyEditor
                ? (getDocumentHeadingValues(bodyEditor).number ?? '')
                : methods.getValues('content.documentNumber')
            }
            issueNumber={methods.getValues('issueNumber')}
            issueDepartmentId={methods.getValues('issueDepartmentId')}
            departmentId={methods.getValues('content.departmentId')}
            schoolId={school.id}
            templateMode={templateMode}
            readOnly={readOnly}
            status={document?.status}
            onClose={closeHeadingDialog}
            onApply={({ number, issuance, unit }) => {
              if (templateMode && bodyEditor && !bodyEditor.isDestroyed) {
                applyDocumentHeadingFields(bodyEditor, { number });
                methods.setValue('content.documentNumber', number, { shouldDirty: true });
              } else {
                methods.setValue('issueNumber', issuance !== 'later', { shouldDirty: true });
                methods.setValue('issueDepartmentId', issuance === 'department' ? unit : '', {
                  shouldDirty: true,
                });
              }
              closeHeadingDialog();
            }}
          />
        )}

        {headingDialog && headingDialog !== 'number' && bodyEditor && !bodyEditor.isDestroyed && (
          <DocumentHeadingTextDialog
            key={headingDialog}
            field={headingDialog}
            source={activeManagedField?.optionSource}
            prompt={activeManagedField && getDocumentFieldPrompt(activeManagedField)}
            value={
              getDocumentHeadingValues(bodyEditor)[headingDialog] ||
              methods.getValues(
                headingDialog === 'phone' ? 'content.departmentPhone' : `content.${headingDialog}`
              ) ||
              ''
            }
            schoolId={school.id}
            schoolName={school.name}
            canListDepartments={adminEditorLayout && !systemTemplateEditor}
            readOnly={readOnly}
            onClose={closeHeadingDialog}
            onApply={(selectedValue) => {
              applyDocumentHeadingFields(bodyEditor, { [headingDialog]: selectedValue });
              methods.setValue(
                headingDialog === 'phone' ? 'content.departmentPhone' : `content.${headingDialog}`,
                selectedValue,
                { shouldDirty: true }
              );
              closeHeadingDialog();
            }}
          />
        )}

        {bodyEditor && !bodyEditor.isDestroyed && !readOnly && (
          <DocumentFieldPicker editor={bodyEditor} scope={school.id || 'system'} />
        )}

        <DocumentDetailsDialog
          open={detailsSnapshot !== null}
          focusedHeadingKey={focusedDetailField}
          managedFields={
            detailsSnapshot && bodyEditor && !bodyEditor.isDestroyed
              ? getManagedHeadingFields(bodyEditor)
              : []
          }
          existingHeadingKeys={
            detailsSnapshot && bodyEditor && !bodyEditor.isDestroyed
              ? Object.keys(getDocumentHeadingValues(bodyEditor, pageHeader, pageFooter))
              : []
          }
          schoolId={school.id}
          documentStatus={document?.status}
          onClose={() => {
            if (templateMode) {
              applyDetailsToPaper(methods.getValues('content'));
              closeDetails();
            } else if (readOnly) {
              closeDetails();
            } else {
              void saveDraft();
            }
          }}
          onCancel={cancelDetails}
          onChooseNumber={() => setHeadingDialog('number')}
          readOnly={readOnly}
          saving={saving}
          memo={memo}
          showPurpose={adminEditorLayout}
          templateMode={templateMode}
          systemTemplateEditor={systemTemplateEditor}
          slugLocked={templateEditorSlug !== null}
          showHeadingFields={
            !templateMode ||
            Boolean(
              detailsSnapshot &&
              bodyEditor &&
              !bodyEditor.isDestroyed &&
              (Object.keys(getDocumentHeadingValues(bodyEditor, pageHeader, pageFooter)).length ||
                getManagedHeadingFields(bodyEditor).length)
            )
          }
        />

        <Dialog
          open={pendingTemplate !== null}
          onClose={applyingTemplate ? undefined : () => setPendingTemplate(null)}
          aria-labelledby="document-template-dialog-title"
          fullWidth
          maxWidth="sm"
        >
          <DialogTitle id="document-template-dialog-title">
            {canCopyTemplate ? 'ทำสำเนาจากแม่แบบ' : 'เลือกแม่แบบเอกสาร'}
          </DialogTitle>
          <DialogContent dividers>
            <TextField
              autoFocus
              fullWidth
              size="small"
              label="ค้นหาแม่แบบ"
              value={templateSearch}
              disabled={applyingTemplate}
              onChange={(event) => setTemplateSearch(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <RemixIcon icon="eva:search-fill" width={18} />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{ mt: 0.5, mb: 2 }}
            />
            {(templateList.isLoading || systemTemplateList.isLoading) && (
              <Typography role="status" variant="body2">
                กำลังโหลดแม่แบบ…
              </Typography>
            )}
            {(templateList.isError || systemTemplateList.isError) && (
              <Alert
                severity="error"
                action={
                  <Button
                    onClick={() => {
                      if (templateList.isError) void templateList.refetch();
                      if (systemTemplateList.isError) void systemTemplateList.refetch();
                    }}
                  >
                    ลองใหม่
                  </Button>
                }
              >
                โหลดรายการแม่แบบไม่สำเร็จ
              </Alert>
            )}
            {!selectableTemplates.length &&
              !templateList.isLoading &&
              !systemTemplateList.isLoading &&
              !templateList.isError &&
              !systemTemplateList.isError && (
                <Typography variant="body2" color="text.secondary">
                  {canCopyTemplate ? 'ยังไม่มีแม่แบบให้ทำสำเนา' : 'ยังไม่มีแม่แบบที่เผยแพร่'}
                </Typography>
              )}
            {selectableTemplates.length > 0 && !visibleTemplateOptions.length && (
              <Typography variant="body2" color="text.secondary">
                ไม่พบแม่แบบที่ตรงกับคำค้น
              </Typography>
            )}
            {visibleTemplateOptions.map((template) => {
              const selected = pendingTemplate === template.slug;
              return (
                <ListItemButton
                  key={template.slug}
                  selected={selected}
                  aria-pressed={selected}
                  disabled={applyingTemplate}
                  onClick={() => setPendingTemplate(template.slug)}
                  sx={{
                    alignItems: 'flex-start',
                    border: 1,
                    borderColor: selected ? 'primary.main' : 'divider',
                    borderRadius: 1.5,
                    mb: 1,
                    px: 1.5,
                    py: 1.25,
                    gap: 1.5,
                    '&.Mui-selected': { bgcolor: 'primary.lighter' },
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="subtitle2">{template.name}</Typography>
                    <Typography variant="caption" color="text.secondary" component="div">
                      {template.source}
                    </Typography>
                    {template.description && (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        title={template.description}
                        sx={{
                          mt: 0.5,
                          display: '-webkit-box',
                          WebkitBoxOrient: 'vertical',
                          WebkitLineClamp: 2,
                          overflow: 'hidden',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {template.description}
                      </Typography>
                    )}
                  </Box>
                  {selected && (
                    <Box sx={{ display: 'flex', flexShrink: 0, mt: 0.25, color: 'primary.main' }}>
                      <RiCheckLine size={20} aria-hidden />
                    </Box>
                  )}
                </ListItemButton>
              );
            })}
          </DialogContent>
          <DialogActions>
            {!templateMode && (
              <Button
                type="button"
                color="error"
                sx={{ mr: 'auto' }}
                disabled={!currentTemplate || applyingTemplate}
                onClick={confirmTemplateRemoval}
              >
                เอาแม่แบบออก
              </Button>
            )}
            <Button
              type="button"
              color="inherit"
              disabled={applyingTemplate}
              onClick={() => setPendingTemplate(null)}
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              variant="contained"
              loading={applyingTemplate}
              disabled={
                (!templateMode && pendingTemplate === activeTemplateKey) ||
                !visibleTemplateOptions.some(
                  ({ slug: optionSlug }) => optionSlug === pendingTemplate
                )
              }
              onClick={changeTemplate}
            >
              {canCopyTemplate ? 'ทำสำเนา' : 'ใช้แม่แบบนี้'}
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

        <Dialog
          open={Boolean(paperSigningSlot) || (submitConfirmOpen && canSendDocument)}
          onClose={closeSubmitConfirm}
          aria-labelledby="submit-document-title"
          fullWidth
          maxWidth={selfSignBeforeSubmit ? 'sm' : 'xs'}
        >
          <DialogTitle id="submit-document-title">
            {paperSigningSlot && signatureOnPaper
              ? 'แก้ไขลายเซ็น'
              : paperSigningSlot || (selfSignBeforeSubmit && !signatureOnPaper)
                ? 'ลงนามเอกสาร'
              : selfSignBeforeSubmit
                ? 'ส่งเสนอหนังสือ'
                : 'ส่งเอกสารดำเนินการ'}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              <Typography variant="body2">
                {paperSigningSlot
                  ? (signatureOnPaper ? 'ลงลายเซ็นใหม่เพื่อแทนลายเซ็นเดิม' : 'ลงลายเซ็นในบล็อกนี้')
                  : signatureOnPaper
                    ? 'ยืนยันส่งเอกสารพร้อมลายเซ็นให้ผู้พิจารณาที่เลือกไว้'
                    : selfSignBeforeSubmit
                      ? 'ลงลายเซ็นเพื่อยืนยันและส่งหนังสือให้ผู้พิจารณาที่เลือกไว้'
                      : 'ระบบจะบันทึกการแก้ไข ส่งเอกสาร และมอบหมายงานให้ผู้ลงนามที่เลือกไว้โดยอัตโนมัติ'}
              </Typography>
              {selfSignBeforeSubmit && (paperSigningSlot || !signatureOnPaper) && (
                <SignaturePad value={selfSignatureImage} onChange={setSelfSignatureImage} showInkControls />
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button type="button" onClick={closeSubmitConfirm}>
              ยกเลิก
            </Button>
            <Button
              type="button"
              variant="contained"
              disabled={saving || (selfSignBeforeSubmit && !readElectronicSignatureImage(selfSignatureImage))}
              onClick={() => {
                if (paperSigningSlot) {
                  if (paperSigningSlot !== ownSignatureSlot || !readElectronicSignatureImage(selfSignatureImage)) return;
                  setDraftSignature({
                    slot: paperSigningSlot,
                    image: selfSignatureImage,
                    signedAt: new Date().toISOString(),
                  });
                  closeSubmitConfirm();
                  return;
                }
                void methods.handleSubmit(
                  (values) => saveDocument(values, true, selfSignatureImage || undefined),
                  (errors) => {
                    closeSubmitConfirm();
                    onInvalid(errors);
                  }
                )();
              }}
            >
              {paperSigningSlot
                ? 'ยืนยันลายเซ็น'
                : selfSignBeforeSubmit
                  ? 'ยืนยันและส่งเสนอหนังสือ'
                  : 'ส่งดำเนินการ'}
            </Button>
          </DialogActions>
        </Dialog>

        {!adminEditorLayout && (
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
