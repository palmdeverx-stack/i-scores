'use client';

import type { Dayjs } from 'dayjs';
import type { UseQueryResult } from '@tanstack/react-query';
import type { UserDocument } from '../document-actions';
import type { DocumentDirectiveStep } from 'src/lib/document-directive-plan';
import type { DirectivePosition } from '../components/incoming-directive-pdf';
import type { DocumentDirectiveCardHandle } from '../components/document-directive-card';
import type {
  IncomingRegistrationInput,
  IncomingReceiptStampPosition,
} from '../incoming-registration-schema';

import dayjs from 'dayjs';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { lazy, useId, useRef, useState, Suspense } from 'react';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Menu from '@mui/material/Menu';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import LinearProgress from '@mui/material/LinearProgress';
import FormControlLabel from '@mui/material/FormControlLabel';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { readDocumentImageSource } from 'src/lib/document-image';
import { allowsExternalOrganizations } from 'src/lib/document-types';
import { DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY } from 'src/lib/document-contact-groups';
import {
  getDocumentDirectiveSteps,
  hasDocumentDirectiveChanged,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';
import {
  cleanDirectiveBlockText,
  incomingDirectiveBlockHtml,
  incomingDirectiveSignatureCaption,
} from 'src/lib/document-directive-block';

import { toast } from 'src/components/snackbar';
import { Field } from 'src/components/hook-form';
import { SplashScreen } from 'src/components/loading-screen';
import { editorClasses } from 'src/components/editor/classes';
import { documentBlockFrameSx } from 'src/components/editor/styles';
import { BackButton } from 'src/components/back-button/back-button';
import { getFileIcon, useFilePreview } from 'src/components/file-thumbnail';
import {
  RiAddLine,
  RiGroupLine,
  RiDownloadLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
} from 'src/components/remix-icon';

import { getSchool } from 'src/sections/school/school-actions';
import { listDocumentContactGroupOptions } from 'src/sections/document-master/document-contact-group-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getSchoolDocumentTemplate } from '../document-catalog';
import { ReceiptStampCard } from '../components/receipt-stamp-card';
import { ReceiptStampOverlay } from '../components/receipt-stamp-overlay';
import { DocumentWorkflowCard } from '../components/document-workflow-card';
import { DocumentDirectiveCard } from '../components/document-directive-card';
import { IncomingBookProposalCard } from '../components/incoming-book-proposal-card';
import { DocumentPerson, documentPersonCardSx } from '../components/document-person';
import { RegistrationPage, RegistrationSections } from '../components/registration-layout';
import { directiveContentSx, DirectivePreviewControls } from '../components/directive-preview-controls';
import { SignatureBoundary, splitDirectiveEditorHtml, signatureBoundaryAttribute } from '../components/directive-editor-signature';
import {
  getMyDocument,
  listDocumentSigners,
  listDocumentTypeOptions,
  listExternalOrganizationOptions,
} from '../document-actions';
import {
  INCOMING_URGENCY,
  INCOMING_CHANNELS,
  RECEIPT_STAMP_COLOR,
  incomingReceiptFilename,
  INCOMING_CONFIDENTIALITY,
  DEFAULT_RECEIPT_STAMP_POSITION,
  IncomingRegistrationCreateSchema,
} from '../incoming-registration-schema';

const DirectiveTextEditor = lazy(() =>
  import('src/components/editor/editor').then(({ Editor }) => ({ default: Editor }))
);

const DocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <LinearProgress aria-label="กำลังเตรียมพรีวิวเอกสาร" />,
});

function OriginalPreviewLoading() {
  return (
    <Typography role="status" color="text.secondary" sx={{ py: 8, textAlign: 'center' }}>
      กำลังเปิดพรีวิวเอกสาร…
    </Typography>
  );
}

const OriginalPdfPages = dynamic(
  () =>
    import('src/components/pdf-document-preview/pdf-document-preview').then(
      ({ PdfPages }) => PdfPages
    ),
  {
    ssr: false,
    loading: OriginalPreviewLoading,
  }
);

const backPath = paths.admin.documents.externalCorrespondence;
const endpoint = '/api/documents/incoming-registration';

function useIncomingOriginal(
  id: string,
  scope: string,
  name?: string,
  {
    unstamped = false,
    stampPosition,
    stampColor,
  }: {
    unstamped?: boolean;
    stampPosition?: IncomingReceiptStampPosition;
    stampColor?: string;
  } = {}
) {
  return useQuery({
    queryKey: ['incoming-original-preview', scope, id, name, unstamped, stampPosition, stampColor],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ id, preview: '1' });
      if (unstamped) params.set('unstamped', '1');
      const response = await fetch(`${endpoint}?${params}`, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('เปิดพรีวิวไฟล์ต้นฉบับไม่สำเร็จ');
      const blob = await response.blob();
      return new File([blob], name ?? 'ไฟล์ต้นฉบับ', { type: blob.type });
    },
    enabled: Boolean(scope && name),
    staleTime: Infinity,
  });
}

function OriginalPreview({
  id,
  name,
  file,
  annotated,
  previewOriginal,
  stamped,
  annotationLoading,
  annotationError,
  retryAnnotation,
  renderPageOverlay,
}: {
  id: string;
  name: string;
  file: UseQueryResult<File, Error>;
  annotated?: File;
  previewOriginal: boolean;
  stamped: boolean;
  annotationLoading: boolean;
  annotationError?: Error | null;
  retryAnnotation: () => void;
  renderPageOverlay?: React.ComponentProps<typeof OriginalPdfPages>['renderPageOverlay'];
}) {
  const exportMenuId = useId();
  const [exportAnchor, setExportAnchor] = useState<HTMLButtonElement | null>(null);
  const params = new URLSearchParams({ id });
  const previewFile = previewOriginal ? file.data : (annotated ?? file.data);
  const { previewUrl: originalUrl } = useFilePreview(file.data);
  const { previewUrl: annotatedUrl } = useFilePreview(annotated);
  const annotatedDownload = annotated && !annotationLoading ? annotatedUrl : undefined;
  const previewUrl = !previewOriginal && annotated ? annotatedUrl : originalUrl;
  const previewLoading = !previewUrl || (!previewOriginal && annotationLoading);

  return (
    <Card variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: 'background.neutral' }}>
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}
      >
        <Typography variant="subtitle2" component="h2" sx={{ overflowWrap: 'anywhere' }}>
          {name}
        </Typography>
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<RiDownloadLine aria-hidden />}
          endIcon={<RiArrowDownSLine aria-hidden />}
          aria-haspopup="menu"
          aria-controls={exportAnchor ? exportMenuId : undefined}
          aria-expanded={Boolean(exportAnchor)}
          onClick={(event) => setExportAnchor(event.currentTarget)}
        >
          Export
        </Button>
        <Menu
          anchorEl={exportAnchor}
          open={Boolean(exportAnchor)}
          onClose={() => setExportAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ list: { id: exportMenuId, 'aria-label': 'Export' } }}
        >
          {(annotationLoading || annotated) && (
            <MenuItem
              component="a"
              href={annotatedDownload || undefined}
              download={annotated?.name}
              disabled={!annotatedDownload}
              onClick={() => setExportAnchor(null)}
            >
              ดาวน์โหลด PDF การเกษียน
            </MenuItem>
          )}
          <MenuItem
            component="a"
            href={`${endpoint}?${params}&download=1`}
            onClick={() => setExportAnchor(null)}
          >
            {stamped ? 'ดาวน์โหลด PDF ประทับตรารับเข้า' : 'ดาวน์โหลดต้นฉบับ'}
          </MenuItem>
        </Menu>
      </Stack>

      {annotationError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={<Button onClick={retryAnnotation}>ลองใหม่</Button>}
        >
          {annotationError.message} กำลังแสดงต้นฉบับ
        </Alert>
      )}
      {file.isError ? (
        <Alert
          severity="error"
          action={<Button onClick={() => void file.refetch()}>ลองใหม่</Button>}
        >
          {file.error.message}
        </Alert>
      ) : previewLoading ? (
        <OriginalPreviewLoading />
      ) : previewFile?.type === 'application/pdf' ? (
        <OriginalPdfPages
          key={previewUrl}
          url={previewUrl}
          hidePageLabels
          renderPageOverlay={renderPageOverlay}
        />
      ) : (
        <Box sx={{ position: 'relative', maxWidth: '210mm', mx: 'auto' }}>
          <Box
            component="img"
            src={previewUrl}
            alt={`ไฟล์หนังสือต้นฉบับ ${name}`}
            sx={{ display: 'block', width: 1, height: 'auto', bgcolor: 'common.white' }}
          />
          {renderPageOverlay?.(1)}
        </Box>
      )}
    </Card>
  );
}

function dateLabel(date?: string) {
  return date ? dayjs(date).format('DD/MM/YYYY') : '';
}

type RegistrationValue = readonly [
  label: string,
  value: string | undefined,
  layout?: 'summary' | 'full',
];

function RegistrationValues({ values }: { values: RegistrationValue[] }) {
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: 1.5,
      }}
    >
      {values
        .filter(([, value]) => value)
        .map(([label, value, layout]) => (
          <Box
            key={label}
            sx={{
              minWidth: 0,
              ...(layout === 'full' && { gridColumn: '1 / -1' }),
              ...(layout === 'summary' && {
                bgcolor: 'background.neutral',
                borderRadius: 1,
                px: 1.25,
                py: 1,
              }),
            }}
          >
            <Typography component="dt" variant="caption" color="text.secondary">
              {label}
            </Typography>
            <Typography
              variant={layout === 'summary' ? 'subtitle2' : 'body2'}
              sx={{
                m: 0,
                mt: 0.25,
                fontWeight: 'fontWeightBold',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
              }}
            >
              {value}
            </Typography>
          </Box>
        ))}
    </Box>
  );
}

export function IncomingRegistrationDetailView({ id }: { id: string }) {
  const { user } = useAuthContext();
  const pathname = usePathname();
  const detailPath = `${backPath}/${encodeURIComponent(id)}`;
  const previewPath = `${detailPath}/preview`;
  const isPreviewPage = pathname?.replace(/\/$/, '') === previewPath;
  const client = useQueryClient();
  const dialogTitleId = useId();
  const directiveCard = useRef<DocumentDirectiveCardHandle>(null);
  const [textEdit, setTextEdit] = useState<{
    id: string;
    html: string;
    initialHtml: string;
  } | null>(null);
  const [recipientAcknowledgmentSelection, setRecipientAcknowledgmentSelection] = useState<
    boolean | null
  >(null);
  const [dialog, setDialog] = useState<
    'details' | 'edit-details' | 'submit' | 'recipient-group' | null
  >(null);
  const [bookDetailsRevision, setBookDetailsRevision] = useState('');
  const registrationForm = useForm({
    resolver: zodResolver(IncomingRegistrationCreateSchema),
  });
  const [draftEdits, setDraftEdits] = useState<{
    steps: DocumentDirectiveStep[];
    pdfDirectiveIds: string[];
    pdfDirectivePositions: DirectivePosition[];
    revision: string;
    version: number;
  } | null>(null);
  const [draftReceiptStamp, setDraftReceiptStamp] = useState<{
    position: IncomingReceiptStampPosition | null;
    color: string;
    revision: string;
  } | null>(null);
  const [draftReviewers, setDraftReviewers] = useState<{
    ids: string[];
    subject: string;
    revision: string;
  } | null>(null);
  const documentKey = ['my-document', user?.school_id, user?.id, id];
  const document = useQuery({
    queryKey: documentKey,
    queryFn: ({ signal }) => getMyDocument(id, signal),
    enabled: Boolean(user?.school_id && user?.id),
  });
  const data = document.data;
  const registration = data?.incoming_registration;
  const reviewerIds = draftReviewers?.ids ?? data?.content?.incomingReviewerIds ?? [];
  const school = useQuery({
    queryKey: ['school', user?.school_id],
    queryFn: () => getSchool(user!.school_id!),
    enabled: Boolean(user?.school_id && registration && !registration.receiptStampSchoolName),
  });
  const requireRecipientAcknowledgment =
    recipientAcknowledgmentSelection ??
    data?.content?.incomingRequireRecipientAcknowledgment ??
    data?.content?.incomingSendToRecipientGroup ??
    true;
  const recipientGroups = useQuery({
    queryKey: [...DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY, user?.school_id],
    queryFn: ({ signal }) => listDocumentContactGroupOptions(signal),
    enabled: Boolean(
      user?.school_id &&
      (dialog === 'edit-details' || (dialog === 'recipient-group' && registration?.recipient))
    ),
  });
  const documentTypes = useQuery({
    queryKey: ['document-type-options', user?.school_id, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    enabled: dialog === 'edit-details' && Boolean(user?.school_id),
  });
  const organizations = useQuery({
    queryKey: ['external-organization-options', user?.school_id],
    queryFn: listExternalOrganizationOptions,
    enabled: dialog === 'edit-details' && Boolean(user?.school_id),
  });
  const externalTypes =
    documentTypes.data?.filter(({ source_rule }) => allowsExternalOrganizations(source_rule)) ?? [];
  const editValues = useWatch({ control: registrationForm.control });
  const receivingYear = registration?.receivedDate.slice(0, 4);

  function changeRegistrationDate(
    name: 'documentDate' | 'receivedDate' | 'dueDate',
    value: Dayjs | null
  ) {
    registrationForm.setValue(name, value ? value.format('YYYY-MM-DD') : '', {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  const recipientGroup = recipientGroups.data?.find(({ name }) => name === registration?.recipient);
  const receiptStamped = Boolean(registration?.receiptStampSchoolName);
  const storedFile = registration?.documentFile;
  const originalFile = storedFile && {
    ...storedFile,
    name: receiptStamped ? incomingReceiptFilename(storedFile.name) : storedFile.name,
  };
  const steps = draftEdits?.steps ?? getDocumentDirectiveSteps(data?.content?.directivePlan);
  const scope = user?.school_id && user?.id ? `${user.school_id}:${user.id}` : '';
  const canEditDocument = data?.status === 'draft' && Boolean(data.content);
  const usePageOverlays = canEditDocument && (!isPreviewPage || Boolean(draftReceiptStamp));
  const displayedStampPosition = draftReceiptStamp
    ? draftReceiptStamp.position
    : receiptStamped
      ? (registration?.receiptStampPosition ?? DEFAULT_RECEIPT_STAMP_POSITION)
      : null;
  const displayedStampColor =
    draftReceiptStamp?.color ?? registration?.receiptStampColor ?? RECEIPT_STAMP_COLOR;
  const showUnstampedSource = usePageOverlays && receiptStamped;
  const original = useIncomingOriginal(id, scope, originalFile?.name, {
    stampPosition: registration?.receiptStampPosition,
    stampColor: registration?.receiptStampColor,
  });
  const unstamped = useIncomingOriginal(
    id,
    scope,
    showUnstampedSource ? storedFile?.name : undefined,
    {
      unstamped: true,
    }
  );
  const isPdf = original.data?.type === 'application/pdf';
  const pdfDirectiveIds =
    draftEdits?.pdfDirectiveIds ??
    data?.content?.incomingPdfDirectiveIds ??
    (isPdf
      ? steps
          .filter((step) => step.directiveTypeId && getDocumentDirectiveAssigneeIds(step).length)
          .map((step) => step.id)
      : []);
  const pdfDirectivePositions =
    draftEdits?.pdfDirectivePositions ?? data?.content?.incomingPdfDirectivePositions ?? [];
  const hasRecipientGroup = Boolean(registration?.recipient?.trim());
  const hasCompleteDirectives = steps.every(
    (step) => step.directiveTypeId && getDocumentDirectiveAssigneeIds(step).length
  );
  const readyToSubmit = hasCompleteDirectives && hasRecipientGroup;
  const includedSteps = steps.filter((step) => pdfDirectiveIds.includes(step.id));

  const people = useQuery({
    queryKey: ['document-directive-assignees', user?.school_id],
    queryFn: ({ signal }) => listDocumentSigners(signal, { forWork: true }),
    enabled:
      (isPdf && includedSteps.length > 0) ||
      (dialog === 'recipient-group' && Boolean(recipientGroup?.people.length)),
  });
  const names = new Map(people.data?.map((person) => [person.id, person.name]));
  const entries = includedSteps.map((step) => ({
    id: step.id,
    label: step.label,
    assignees: getDocumentDirectiveAssigneeIds(step).map(
      (personId) => names.get(personId) ?? 'ผู้รับผิดชอบเดิม'
    ),
    addressee: step.addressee,
    details: step.details,
    signedByName: step.signedByName,
    signatureDate: step.signatureDate,
    signatureCaptionHtml: step.signatureCaptionHtml,
    blockDate: step.blockDate,
    blockTextHtml: step.blockTextHtml,
    blockTextIncludesAssignee: step.blockTextIncludesAssignee,
    signatureImage: step.signatureImage,
  }));
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
  const annotated = useQuery({
    queryKey: [
      'incoming-directive-pdf',
      scope,
      id,
      data?.updated_at,
      draftEdits?.version,
      original.dataUpdatedAt,
      people.dataUpdatedAt,
    ],
    queryFn: async () => {
      if (!original.data || !registration) throw new Error('ไม่พบไฟล์ PDF ต้นฉบับ');
      const { insertIncomingDirectives } = await import('../components/incoming-directive-pdf');
      return insertIncomingDirectives(original.data, entries, pdfDirectivePositions);
    },
    enabled: isPdf && Boolean(registration && people.data && entries.length),
    placeholderData: (previous, query) =>
      query?.queryKey[1] === scope &&
      query.queryKey[2] === id &&
      query.queryKey[5] === original.dataUpdatedAt
        ? previous
        : undefined,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  type SavedDocument = Pick<UserDocument, 'content' | 'updated_at'> &
    Partial<
      Pick<UserDocument, 'title' | 'purpose' | 'status' | 'submitted_at' | 'incoming_registration'>
    >;

  function applySavedDocument(result: SavedDocument) {
    client.setQueryData<UserDocument>(documentKey, (current) =>
      current ? { ...current, ...result } : current
    );
    setDraftEdits(null);
    setDraftReceiptStamp(null);
    setDraftReviewers(null);
    setRecipientAcknowledgmentSelection(null);
  }

  const saveDirectives = useMutation({
    mutationFn: async (
      action: 'save' | 'submit' | Omit<IncomingRegistrationInput, 'registrationNumber'>
    ) => {
      const edits = typeof action === 'object' ? action : undefined;
      const operation = typeof action === 'string' ? action : 'save';
      if (!data) throw new Error('ไม่พบทะเบียนหนังสือรับ');
      const revision =
        draftEdits?.revision ??
        draftReceiptStamp?.revision ??
        draftReviewers?.revision ??
        (edits ? bookDetailsRevision : undefined) ??
        data.updated_at;
      const payload = {
        id,
        directivePlan: { steps },
        requireRecipientAcknowledgment,
        reviewerIds: draftReviewers?.ids,
        proposalSubject: draftReviewers?.subject,
        pdfDirectiveIds,
        pdfDirectivePositions,
      };

      async function update(nextAction: 'save' | 'submit', nextRevision: string) {
        const response = await fetch(endpoint, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            action: nextAction,
            revision: nextRevision,
            ...(edits && { bookDetails: edits }),
            ...(nextAction === 'save' &&
              draftReceiptStamp && {
                receiptStampPosition: draftReceiptStamp.position,
                receiptStampColor: draftReceiptStamp.position ? draftReceiptStamp.color : undefined,
              }),
          }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          if (response.status === 409) void client.invalidateQueries({ queryKey: documentKey });
          throw new Error(
            result?.message ??
              (nextAction === 'submit' ? 'ส่งหนังสือรับไม่สำเร็จ' : 'บันทึกหนังสือรับไม่สำเร็จ')
          );
        }
        return result as SavedDocument;
      }

      if (operation === 'submit' && draftReceiptStamp) {
        const saved = await update('save', revision);
        applySavedDocument(saved);
        void client.invalidateQueries({ queryKey: ['my-documents'] });
        try {
          return await update('submit', saved.updated_at);
        } catch (error) {
          throw new Error(
            `บันทึกฉบับล่าสุดแล้ว แต่${error instanceof Error ? error.message : 'ส่งหนังสือรับไม่สำเร็จ'}`
          );
        }
      }
      return update(operation, revision);
    },
    onSuccess: (result, action) => {
      applySavedDocument(result);
      if (action === 'submit') {
        setDialog(null);
        void Promise.all([
          client.invalidateQueries({ queryKey: documentKey }),
          client.invalidateQueries({ queryKey: ['my-documents'] }),
          client.invalidateQueries({ queryKey: ['document-work'] }),
        ]);
      }
      if (typeof action === 'object') {
        setDialog(null);
        void client.invalidateQueries({ queryKey: ['my-documents'] });
      }
      toast.success(action === 'submit' ? 'ส่งหนังสือรับให้ผู้รับผิดชอบแล้ว' : 'บันทึกแบบร่างแล้ว');
    },
  });

  function editReceiptStamp(
    position: IncomingReceiptStampPosition | null,
    color = displayedStampColor
  ) {
    if (!data) return;
    setDraftReceiptStamp((current) => ({
      position,
      color,
      revision:
        current?.revision ?? draftEdits?.revision ?? draftReviewers?.revision ?? data.updated_at,
    }));
  }

  function editDraft(
    nextSteps: DocumentDirectiveStep[],
    nextIds: string[],
    positions = pdfDirectivePositions
  ) {
    if (!data) return;
    setDraftEdits((previous) => ({
      steps: nextSteps.map((step) => {
        const prior = steps.find(({ id: stepId }) => stepId === step.id);
        const edited = prior?.signatureImage && hasDocumentDirectiveChanged(prior, step);
        return edited
          ? {
              ...step,
              signatureImage: undefined,
              signatureDate: undefined,
              signedByName: undefined,
              signatureCaptionHtml: undefined,
            }
          : step;
      }),
      pdfDirectiveIds: nextIds.filter((stepId) => nextSteps.some((step) => step.id === stepId)),
      pdfDirectivePositions: positions.filter(
        ({ id: stepId }) => nextIds.includes(stepId) && nextSteps.some((step) => step.id === stepId)
      ),
      revision:
        previous?.revision ??
        draftReceiptStamp?.revision ??
        draftReviewers?.revision ??
        data.updated_at,
      version: (previous?.version ?? 0) + 1,
    }));
  }

  if (!user?.school_id || !user.id) {
    return <Alert severity="error">ไม่พบข้อมูลโรงเรียนของบัญชีนี้</Alert>;
  }
  if (document.isPending) {
    return <SplashScreen role="status" aria-label="กำลังโหลดหนังสือรับภายนอก" />;
  }

  const details = registration && {
    summary: [
      ['เลขทะเบียนรับ', registration.registrationNumber, 'summary'],
      [
        'วันและเวลารับ',
        [dateLabel(registration.receivedDate), registration.receivedTime].filter(Boolean).join(' '),
        'summary',
      ],
    ] satisfies RegistrationValue[],
    received: [
      ['ประเภทหนังสือ', registration.documentTypeName],
      ['ช่องทางรับหนังสือ', INCOMING_CHANNELS[registration.receivedChannel]],
      ['ชั้นความเร็ว', INCOMING_URGENCY[registration.urgencyLevel]],
      ['ชั้นความลับ', INCOMING_CONFIDENTIALITY[registration.confidentialityLevel]],
    ] satisfies RegistrationValue[],
    document: [
      ['ชื่อเรื่อง', registration.subject, 'full'],
      ['เลขที่หนังสือ', registration.documentNumber],
      ['วันที่ลงหนังสือ', dateLabel(registration.documentDate)],
      ['จากหน่วยงาน', registration.senderOrganizationName, 'full'],
      ['ถึง / เรียน', registration.recipient, 'full'],
    ] satisfies RegistrationValue[],
    references: [
      ['รายละเอียด / สรุปเนื้อหา', registration.description, 'full'],
      ['หนังสืออ้างถึง', registration.referenceDocuments],
      ['สิ่งที่ส่งมาด้วย', registration.attachments],
      ['กำหนดดำเนินการ', dateLabel(registration.dueDate)],
      ['หมายเหตุ', registration.remark, 'full'],
    ] satisfies RegistrationValue[],
  };

  function applyDirectiveText() {
    if (!textEdit || data?.status !== 'draft' || saveDirectives.isPending) return;
    const { body: html, caption } = splitDirectiveEditorHtml(textEdit.html);
    if (html.length > 12000 || caption.length > 12000) return;
    const initial = splitDirectiveEditorHtml(textEdit.initialHtml);
    const bodyChanged = html !== initial.body;
    const captionChanged = caption !== initial.caption;
    if (bodyChanged || captionChanged) {
      editDraft(
        steps.map((item) =>
          item.id === textEdit.id
            ? {
                ...item,
                ...(bodyChanged && {
                  blockTextHtml: html,
                  blockTextIncludesAssignee: Boolean(html),
                }),
                ...(captionChanged && { signatureCaptionHtml: caption }),
              }
            : item
        ),
        pdfDirectiveIds
      );
    }
    setTextEdit(null);
  }

  const editingEntry = textEdit && entries.find((entry) => entry.id === textEdit.id);
  const inlineTextEditor = textEdit && editingEntry && (
    <Stack
      sx={{
        ...directiveContentSx,
        position: 'relative',
        pointerEvents: 'auto',
      }}
      onKeyDown={(event) => {
        if (!(event.target instanceof HTMLElement) || !event.target.closest('.tiptap')) return;
        if (event.key === 'Escape') {
          event.stopPropagation();
          setTextEdit(null);
        } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          applyDirectiveText();
        }
      }}
    >
      {editingEntry.addressee && <Box>เรียน {editingEntry.addressee}</Box>}
      <DirectiveTextEditor
        key={textEdit.id}
        documentFormat
        hideDocumentRulers
        inlineDocument
        immediatelyRender
        autofocus="start"
        additionalExtensions={[
          SignatureBoundary.configure({
            image: readDocumentImageSource(editingEntry.signatureImage) ?? undefined,
          }),
        ]}
        allowMedia={false}
        changeDelay={0}
        value={textEdit.html}
        onCreate={({ editor }) => {
          const stepId = textEdit.id;
          const html = editor.getHTML();
          setTextEdit((current) =>
            current?.id === stepId && current.html === current.initialHtml
              ? { ...current, initialHtml: html, html }
              : current
          );
        }}
        onChange={(html) => setTextEdit((current) => current && { ...current, html })}
        editorProps={{
          attributes: {
            'aria-label': 'ข้อความบล็อกเกษียน',
          },
        }}
        sx={{
          minHeight: 0,
          border: 0,
          overflow: 'visible',
          [`&& .${editorClasses.content.root}`]: {
            p: 0,
            overflow: 'visible',
            bgcolor: 'transparent',
          },
          [`&& .${editorClasses.content.root} > .tiptap.ProseMirror`]: {
            width: '100%',
            minHeight: 0,
            p: 0,
            background: 'none',
            font: 'inherit',
            '& p': { margin: 0, font: 'inherit' },
            [`& [${signatureBoundaryAttribute}]`]: {
              m: 0,
              '& img': { display: 'block', width: 150, height: 39, m: '0 auto' },
            },
          },
        }}
      />
    </Stack>
  );

  const canEditPreview = canEditDocument && !isPreviewPage && !saveDirectives.isPending;
  const positionsById = new Map(pdfDirectivePositions.map((position) => [position.id, position]));

  const preview = registration?.documentFile ? (
    <OriginalPreview
      stamped={receiptStamped}
      id={id}
      name={registration.documentFile.name}
      file={showUnstampedSource ? unstamped : original}
      annotated={annotated.isPlaceholderData ? undefined : annotated.data?.file}
      previewOriginal={usePageOverlays}
      renderPageOverlay={
        usePageOverlays
          ? (page) => (
              <>
                {annotated.data?.bounds
                  .filter((block) => block.page === page)
                  .map((block) => {
                    const entry = entriesById.get(block.id);
                    if (!entry) return null;
                    const blockHtml = incomingDirectiveBlockHtml(entry);
                    const pendingPosition = annotated.isPlaceholderData
                      ? positionsById.get(block.id)
                      : undefined;
                    const displayedBlock = pendingPosition
                      ? {
                          ...block,
                          x: Math.min(pendingPosition.x, 1 - block.width),
                          y: Math.min(pendingPosition.y, 1 - block.height),
                        }
                      : block;
                    if (isPreviewPage) {
                      return (
                        <Box
                          key={block.id}
                          dangerouslySetInnerHTML={{ __html: blockHtml }}
                          sx={{
                            ...documentBlockFrameSx,
                            ...directiveContentSx,
                            position: 'absolute',
                            left: `${displayedBlock.x * 100}%`,
                            top: `${displayedBlock.y * 100}%`,
                            width: `${displayedBlock.width * 100}%`,
                            minHeight: `${displayedBlock.height * 100}%`,
                            pointerEvents: 'none',
                          }}
                        />
                      );
                    }
                    return (
                      <DirectivePreviewControls
                        key={block.id}
                        block={displayedBlock}
                        html={blockHtml}
                        disabled={!canEditPreview}
                        textEditor={
                          textEdit?.id === block.id ? (
                            <Suspense
                              fallback={
                                <Box
                                  dangerouslySetInnerHTML={{ __html: blockHtml }}
                                  sx={directiveContentSx}
                                />
                              }
                            >
                              {inlineTextEditor}
                            </Suspense>
                          ) : undefined
                        }
                        onFinishTextEdit={applyDirectiveText}
                        blockDate={steps.find((step) => step.id === block.id)?.blockDate}
                        changeDate={(date) =>
                          editDraft(
                            steps.map((step) =>
                              step.id === block.id
                                ? { ...step, blockDate: date, signatureCaptionHtml: undefined }
                                : step
                            ),
                            pdfDirectiveIds
                          )
                        }
                        edit={() => directiveCard.current?.edit(block.id)}
                        editText={() => {
                          if (textEdit) return;
                          const html = cleanDirectiveBlockText(
                            incomingDirectiveBlockHtml(entry, true)
                          );
                          const caption = incomingDirectiveSignatureCaption(entry);
                          const boundary =
                            caption ||
                            entry.signatureImage ||
                            entry.signatureCaptionHtml !== undefined
                              ? `<div ${signatureBoundaryAttribute}></div>`
                              : '';
                          const editorHtml = html + boundary + caption;
                          setTextEdit({ id: entry.id, html: editorHtml, initialHtml: editorHtml });
                        }}
                        remove={() =>
                          editDraft(
                            steps,
                            pdfDirectiveIds.filter((stepId) => stepId !== block.id)
                          )
                        }
                        move={(position) =>
                          editDraft(steps, pdfDirectiveIds, [
                            ...pdfDirectivePositions.filter((item) => item.id !== position.id),
                            position,
                          ])
                        }
                      />
                    );
                  })}
                {page === 1 && displayedStampPosition && (
                  <ReceiptStampOverlay
                    registration={{
                      ...registration,
                      receiptStampColor: displayedStampColor,
                      receiptStampSchoolName:
                        registration.receiptStampSchoolName ||
                        school.data?.name ||
                        'หน่วยงานผู้รับหนังสือ',
                    }}
                    position={displayedStampPosition}
                    disabled={!canEditPreview}
                    move={editReceiptStamp}
                  />
                )}
              </>
            )
          : undefined
      }
      annotationLoading={
        isPdf &&
        includedSteps.length > 0 &&
        (people.isLoading || annotated.isLoading || annotated.isPlaceholderData)
      }
      annotationError={isPdf && includedSteps.length ? (people.error ?? annotated.error) : null}
      retryAnnotation={() => void (people.isError ? people.refetch() : annotated.refetch())}
    />
  ) : data?.content ? (
    <DocumentPreview
      content={data.content}
      title={data.title}
      template={getSchoolDocumentTemplate(data.template_slug) ?? undefined}
      showPrint
    />
  ) : (
    <Alert severity="info">หนังสือรับฉบับนี้ยังไม่มีไฟล์ต้นฉบับหรือเนื้อหาสำหรับพรีวิว</Alert>
  );

  const recipientCard = registration && (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Typography variant="h6">ถึง / เรียน</Typography>
        <ButtonBase
          disabled={!registration.recipient}
          aria-haspopup="dialog"
          onClick={() => setDialog('recipient-group')}
          sx={{
            justifyContent: 'flex-start',
            gap: 1.25,
            p: 1.25,
            bgcolor: 'background.neutral',
            borderRadius: 1,
            textAlign: 'start',
            '&:hover, &.Mui-focusVisible': { bgcolor: 'action.hover' },
            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
          }}
        >
          <RiGroupLine size={22} aria-hidden style={{ flexShrink: 0 }} />
          <Typography
            component="span"
            variant="subtitle2"
            sx={{ flex: 1, overflowWrap: 'anywhere' }}
          >
            {registration.recipient || '—'}
          </Typography>
          <RiArrowRightSLine size={20} aria-hidden style={{ flexShrink: 0 }} />
        </ButtonBase>
        {(data?.status === 'draft' ||
          data?.content?.incomingRequireRecipientAcknowledgment !== undefined ||
          data?.content?.incomingSendToRecipientGroup !== undefined) && (
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                checked={requireRecipientAcknowledgment}
                disabled={data?.status !== 'draft' || !data.content || saveDirectives.isPending}
                onChange={(_, checked) => setRecipientAcknowledgmentSelection(checked)}
              />
            }
            label="ให้สมาชิกกลุ่มกดรับทราบหนังสือ"
          />
        )}
      </Stack>
    </Card>
  );
  const workflow = data && registration && (
    <DocumentWorkflowCard
      document={data}
      authorName={registration.registeredByName}
      authorAvatarUrl={user.avatar_url ?? user.photoURL}
    />
  );

  if (isPreviewPage) {
    return (
      <Stack spacing={2}>
        <BackButton
          href={detailPath}
          label="กลับหน้ารายละเอียดหนังสือรับภายนอก"
          sx={{ alignSelf: 'flex-start' }}
        />
        {document.isError ? (
          <Alert severity="error">{document.error.message}</Alert>
        ) : data ? (
          preview
        ) : (
          <Alert severity="error">ไม่พบทะเบียนหนังสือรับ</Alert>
        )}
      </Stack>
    );
  }

  return (
    <RegistrationPage
      backPath={backPath}
      backLabel="กลับหน้าหนังสือรับ–ส่งภายนอก"
      title={registration?.subject || 'หนังสือรับภายนอก'}
      description={registration?.description}
      titleAction={
        registration && (
          <Tooltip title="ข้อมูลทะเบียนรับ">
            <IconButton
              type="button"
              aria-label="เปิดข้อมูลทะเบียนรับ"
              aria-haspopup="dialog"
              disabled={Boolean(textEdit) || saveDirectives.isPending}
              onClick={() => {
                if (canEditDocument && data) {
                  saveDirectives.reset();
                  registrationForm.reset({
                    ...registration,
                    documentNumber: registration.documentNumber ?? '',
                    description: registration.description ?? '',
                    referenceDocuments: registration.referenceDocuments ?? '',
                    attachments: registration.attachments ?? '',
                    dueDate: registration.dueDate ?? '',
                    remark: registration.remark ?? '',
                  });
                  setBookDetailsRevision(data.updated_at);
                  setDialog('edit-details');
                } else {
                  setDialog('details');
                }
              }}
              sx={{ border: 1, borderColor: 'divider', color: 'text.secondary', flexShrink: 0 }}
            >
              <RiAddLine size={22} aria-hidden />
            </IconButton>
          </Tooltip>
        )
      }
      actions={
        registration && (
          <>
            <Button
              variant="outlined"
              component={RouterLink}
              href={previewPath}
              disabled={Boolean(textEdit) || (!registration.documentFile && !data?.content)}
              sx={{ flexShrink: 0 }}
            >
              พรีวิวเอกสาร
            </Button>
            {data?.status === 'draft' && (
              <>
                <Button
                  variant="outlined"
                  disabled={Boolean(textEdit) || !data.content || saveDirectives.isPending}
                  loading={saveDirectives.isPending && saveDirectives.variables === 'save'}
                  onClick={() => saveDirectives.mutate('save')}
                >
                  บันทึกแบบร่าง
                </Button>
                <Button
                  variant="contained"
                  aria-haspopup="dialog"
                  disabled={Boolean(textEdit) || !data.content || saveDirectives.isPending}
                  onClick={() => {
                    saveDirectives.reset();
                    setDialog('submit');
                  }}
                >
                  ส่งดำเนินการต่อ
                </Button>
              </>
            )}
          </>
        )
      }
    >
      {data && registration && details ? (
        <>
          <RegistrationSections withSidebar>
            <Box sx={{ minWidth: 0 }}>{preview}</Box>
            <Stack component="aside" spacing={2} aria-label="ข้อมูลทะเบียนรับ">
              <Card variant="outlined" sx={{ p: 2 }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  ข้อมูลทะเบียนรับ
                </Typography>
                {registration.returnedToOriginAt && (
                  <Alert severity="error" sx={{ mb: 1.5 }}>
                    ส่งคืนต้นทาง
                  </Alert>
                )}
                <RegistrationValues values={[...details.summary, ...details.document]} />
                <Box sx={{ ...documentPersonCardSx, mt: 1.5 }}>
                  <DocumentPerson
                    name={registration.registeredByName || '—'}
                    description="ผู้ลงทะเบียนรับ"
                    avatarUrl={
                      registration.registeredBy === user.id
                        ? (user.avatar_url ?? user.photoURL)
                        : undefined
                    }
                  />
                </Box>
                {originalFile && (
                  <Box sx={{ mt: 2, pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
                    <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
                      เอกสารแนบ
                    </Typography>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{
                        alignItems: 'center',
                        p: 1,
                        borderRadius: 1,
                        bgcolor: 'background.neutral',
                      }}
                    >
                      <Box
                        component="img"
                        src={getFileIcon(originalFile.name)}
                        alt=""
                        sx={{ width: 24, height: 24, flexShrink: 0 }}
                      />
                      <Typography
                        variant="body2"
                        noWrap
                        title={originalFile.name}
                        sx={{ flex: 1, minWidth: 0 }}
                      >
                        {originalFile.name}
                      </Typography>
                      <Tooltip
                        title={
                          receiptStamped ? 'ดาวน์โหลด PDF ประทับตรารับเข้า' : 'ดาวน์โหลดต้นฉบับ'
                        }
                      >
                        <IconButton
                          component="a"
                          href={`${endpoint}?${new URLSearchParams({ id, download: '1' })}`}
                          size="small"
                          aria-label={`ดาวน์โหลดไฟล์ ${originalFile.name}`}
                        >
                          <RiDownloadLine size={20} aria-hidden />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Box>
                )}
              </Card>
              <ReceiptStampCard
                schoolName={registration.receiptStampSchoolName || school.data?.name || 'หน่วยงานผู้รับหนังสือ'}
                registrationNumber={registration.registrationNumber}
                receivedDate={registration.receivedDate}
                receivedTime={registration.receivedTime}
                color={displayedStampColor}
                position={displayedStampPosition}
                disabled={!originalFile || saveDirectives.isPending}
                onChange={data.status === 'draft' ? editReceiptStamp : undefined}
                hint={draftReceiptStamp
                  ? 'การเปลี่ยนแปลงตรารับเข้าจะบันทึกเมื่อกดบันทึกแบบร่างหรือยืนยันส่ง'
                  : undefined}
              />
              {recipientCard}
              <IncomingBookProposalCard
                schoolId={user.school_id}
                reviewerIds={reviewerIds}
                disabled={!canEditDocument || saveDirectives.isPending}
                subject={draftReviewers?.subject ?? data.content?.incomingProposalSubject ?? ''}
                onChange={(ids, subject) =>
                  setDraftReviewers((current) => ({
                    ids,
                    subject,
                    revision:
                      current?.revision ??
                      draftEdits?.revision ??
                      draftReceiptStamp?.revision ??
                      data.updated_at,
                  }))
                }
              />
              <DocumentDirectiveCard
                ref={directiveCard}
                schoolId={user.school_id}
                authorName={registration.registeredByName}
                compact
                allowSignature={isPdf}
                autoInsert={isPdf}
                disabled={data.status !== 'draft' || !data.content || saveDirectives.isPending}
                steps={steps}
                insertedIds={pdfDirectiveIds}
                onChange={(nextSteps) => {
                  const newIds = isPdf
                    ? nextSteps
                        .filter((nextStep) => !steps.some((step) => step.id === nextStep.id))
                        .map((step) => step.id)
                    : [];
                  editDraft(nextSteps, [...pdfDirectiveIds, ...newIds]);
                }}
                onInsert={
                  isPdf
                    ? ({ id: stepId }) => {
                        if (
                          steps.some((step) => step.id === stepId) &&
                          !pdfDirectiveIds.includes(stepId)
                        ) {
                          editDraft(steps, [...pdfDirectiveIds, stepId]);
                        }
                        return true;
                      }
                    : undefined
                }
              />
              {workflow}
            </Stack>
          </RegistrationSections>
          <Dialog
            open={dialog !== null}
            onClose={saveDirectives.isPending ? undefined : () => setDialog(null)}
            aria-labelledby={dialogTitleId}
            maxWidth={dialog === 'edit-details' ? 'md' : 'sm'}
            slotProps={{
              paper:
                dialog === 'edit-details'
                  ? {
                      sx: {
                        m: { xs: 2, sm: 4 },
                        width: { xs: 'calc(100% - 32px)', sm: undefined },
                      },
                    }
                  : undefined,
            }}
            fullWidth
          >
            <DialogTitle id={dialogTitleId}>
              {dialog === 'submit'
                ? 'ส่งหนังสือรับดำเนินการต่อ'
                : dialog === 'recipient-group'
                  ? registration.recipient
                  : 'ข้อมูลทะเบียนรับ'}
            </DialogTitle>
            <DialogContent dividers>
              {dialog === 'edit-details' ? (
                <Box
                  component="fieldset"
                  disabled={saveDirectives.isPending}
                  sx={{
                    border: 0,
                    m: 0,
                    p: 0,
                    pt: 1,
                    minWidth: 0,
                    display: 'grid',
                    gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
                    gap: 2,
                  }}
                >
                  <FormProvider {...registrationForm}>
                    <TextField
                      label="เลขทะเบียนรับ"
                      value={registration.registrationNumber}
                      slotProps={{ input: { readOnly: true } }}
                      disabled
                    />
                    <Field.Text name="documentNumber" label="เลขที่หนังสือ" />
                    <Field.Text
                      name="subject"
                      label="ชื่อเรื่อง"
                      required
                      sx={{ gridColumn: '1 / -1' }}
                    />
                    <Field.DatePicker
                      name="documentDate"
                      label="วันที่ลงหนังสือ"
                      format="DD/MM/YYYY"
                      required
                      disabled={saveDirectives.isPending}
                      onChange={(value) => changeRegistrationDate('documentDate', value)}
                    />
                    {(
                      [
                        {
                          name: 'senderOrganizationId',
                          label: 'จากหน่วยงาน',
                          options: organizations.data ?? [],
                          previous: {
                            id: registration.senderOrganizationId,
                            name: registration.senderOrganizationName,
                          },
                          loading: organizations.isFetching,
                        },
                        {
                          name: 'recipient',
                          label: 'ถึง / เรียน',
                          options:
                            recipientGroups.data?.map(({ name }) => ({ id: name, name })) ?? [],
                          previous: { id: registration.recipient, name: registration.recipient },
                          loading: recipientGroups.isFetching,
                        },
                        {
                          name: 'documentTypeId',
                          label: 'ประเภทหนังสือ',
                          options: externalTypes,
                          previous: {
                            id: registration.documentTypeId,
                            name: registration.documentTypeName,
                          },
                          loading: documentTypes.isFetching,
                        },
                      ] as const
                    ).map(({ name, label, options, previous, loading }) => {
                      const choices = options.some((option) => option.id === previous.id)
                        ? options
                        : [previous, ...options];

                      return (
                        <Field.Autocomplete
                          key={name}
                          name={name}
                          label={label}
                          required
                          disabled={saveDirectives.isPending}
                          loading={loading}
                          noOptionsText="ไม่พบรายการ"
                          options={choices}
                          value={
                            choices.find(({ id: optionId }) => optionId === editValues[name]) ??
                            null
                          }
                          onChange={(_, option) =>
                            registrationForm.setValue(name, option?.id ?? '', {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }
                        />
                      );
                    })}
                    <Field.DatePicker
                      name="receivedDate"
                      label="วันที่รับหนังสือ"
                      format="DD/MM/YYYY"
                      required
                      disabled={saveDirectives.isPending}
                      minDate={dayjs(`${receivingYear}-01-01`)}
                      maxDate={dayjs(`${receivingYear}-12-31`)}
                      onChange={(value) => changeRegistrationDate('receivedDate', value)}
                    />
                    <Field.TimePicker
                      name="receivedTime"
                      label="เวลารับหนังสือ"
                      format="HH:mm"
                      ampm={false}
                      timeSteps={{ minutes: 1 }}
                      required
                      disabled={saveDirectives.isPending}
                      value={
                        editValues.receivedTime
                          ? dayjs(`2000-01-01T${editValues.receivedTime}`)
                          : null
                      }
                      onChange={(value) =>
                        registrationForm.setValue(
                          'receivedTime',
                          value?.isValid() ? value.format('HH:mm') : '',
                          { shouldDirty: true, shouldValidate: true }
                        )
                      }
                    />
                    {(
                      [
                        ['receivedChannel', 'ช่องทางรับหนังสือ', INCOMING_CHANNELS],
                        ['urgencyLevel', 'ชั้นความเร็ว', INCOMING_URGENCY],
                        ['confidentialityLevel', 'ชั้นความลับ', INCOMING_CONFIDENTIALITY],
                      ] as const
                    ).map(([name, label, labels]) => {
                      const options = Object.entries(labels).map(([optionId, optionLabel]) => ({
                        id: optionId,
                        name: optionLabel,
                      }));
                      return (
                        <Field.Autocomplete
                          key={name}
                          name={name}
                          label={label}
                          required
                          disabled={saveDirectives.isPending}
                          options={options}
                          value={
                            options.find(({ id: optionId }) => optionId === editValues[name]) ??
                            null
                          }
                          onChange={(_, option) =>
                            registrationForm.setValue(name, option?.id ?? '', {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }
                        />
                      );
                    })}
                    <Field.DatePicker
                      name="dueDate"
                      label="กำหนดดำเนินการ"
                      format="DD/MM/YYYY"
                      disabled={saveDirectives.isPending}
                      onChange={(value) => changeRegistrationDate('dueDate', value)}
                    />
                    <Field.Text
                      name="description"
                      label="รายละเอียด / สรุปเนื้อหา"
                      multiline
                      minRows={2}
                      sx={{ gridColumn: '1 / -1' }}
                    />
                    <Field.Text name="referenceDocuments" label="หนังสืออ้างถึง" multiline />
                    <Field.Text name="attachments" label="สิ่งที่ส่งมาด้วย" multiline />
                    <Field.Text
                      name="remark"
                      label="หมายเหตุ"
                      multiline
                      sx={{ gridColumn: '1 / -1' }}
                    />
                  </FormProvider>
                  {saveDirectives.error && (
                    <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>
                      {saveDirectives.error.message}
                    </Alert>
                  )}
                </Box>
              ) : dialog === 'submit' ? (
                <Stack spacing={1.5}>
                  {readyToSubmit ? (
                    <Typography>
                      ระบบจะบันทึกฉบับล่าสุดและส่งหนังสือให้
                      {steps.length > 0 && 'ผู้รับผิดชอบที่เลือกไว้ในการเกษียน'}
                      {steps.length > 0 && hasRecipientGroup && ' และ'}
                      {hasRecipientGroup && `กลุ่ม ${registration.recipient}`}
                      {requireRecipientAcknowledgment && ' โดยขอให้สมาชิกกลุ่มกดรับทราบหนังสือ'}
                      {reviewerIds.length > 0 && ` และเสนอให้ผู้พิจารณา ${reviewerIds.length} คน`}
                    </Typography>
                  ) : (
                    <Alert severity="info">
                      {hasCompleteDirectives
                        ? 'กรุณาระบุกลุ่มผู้รับในช่อง ถึง / เรียน'
                        : 'เลือกประเภทการเกษียนและผู้รับผิดชอบให้ครบทุกเกษียน'}
                    </Alert>
                  )}
                  {saveDirectives.error && (
                    <Alert severity="error">{saveDirectives.error.message}</Alert>
                  )}
                </Stack>
              ) : dialog === 'recipient-group' ? (
                recipientGroups.isPending ? (
                  <Typography role="status">กำลังโหลดรายชื่อสมาชิก…</Typography>
                ) : recipientGroups.isError ? (
                  <Alert
                    severity="error"
                    action={<Button onClick={() => void recipientGroups.refetch()}>ลองใหม่</Button>}
                  >
                    {recipientGroups.error.message}
                  </Alert>
                ) : recipientGroup?.people.length ? (
                  <Stack spacing={1.5}>
                    {people.isLoading && (
                      <Typography role="status" variant="body2" color="text.secondary">
                        กำลังโหลดข้อมูลบุคลากร…
                      </Typography>
                    )}
                    {people.isError && (
                      <Alert
                        severity="warning"
                        action={<Button onClick={() => void people.refetch()}>ลองใหม่</Button>}
                      >
                        โหลดรูปโปรไฟล์และตำแหน่งไม่สำเร็จ
                      </Alert>
                    )}
                    <Stack
                      component="ul"
                      aria-label="สมาชิกกลุ่ม"
                      spacing={1}
                      sx={{ m: 0, p: 0, listStyle: 'none' }}
                    >
                      {recipientGroup.people.map(({ name }) => {
                        const normalized = name.trim().replace(/\s+/g, ' ');
                        const matches = people.data?.filter((person) =>
                          [person.name, person.fullName].some(
                            (candidate) => candidate?.trim().replace(/\s+/g, ' ') === normalized
                          )
                        );
                        const profile = matches?.length === 1 ? matches[0] : undefined;
                        return (
                          <Box component="li" key={name} sx={documentPersonCardSx}>
                            <DocumentPerson
                              name={name}
                              description={profile?.position ?? ''}
                              avatarUrl={profile?.avatarUrl}
                            />
                          </Box>
                        );
                      })}
                    </Stack>
                  </Stack>
                ) : (
                  <Typography color="text.secondary">
                    {recipientGroup ? 'กลุ่มนี้ยังไม่มีสมาชิก' : 'ไม่พบกลุ่มนี้ในข้อมูลหลัก'}
                  </Typography>
                )
              ) : (
                <Stack spacing={2} divider={<Divider />}>
                  <RegistrationValues values={[...details.summary, ...details.received]} />
                  {details.document.some(([, value]) => value) && (
                    <Stack spacing={1}>
                      <Typography component="h3" variant="subtitle1">
                        ข้อมูลหนังสือ
                      </Typography>
                      <RegistrationValues values={details.document} />
                    </Stack>
                  )}
                  {details.references.some(([, value]) => value) && (
                    <Stack spacing={1}>
                      <Typography component="h3" variant="subtitle1">
                        รายละเอียดและเอกสารอ้างอิง
                      </Typography>
                      <RegistrationValues values={details.references} />
                    </Stack>
                  )}
                </Stack>
              )}
            </DialogContent>
            <DialogActions>
              <Button disabled={saveDirectives.isPending} onClick={() => setDialog(null)}>
                {dialog === 'submit' || dialog === 'edit-details' ? 'ยกเลิก' : 'ปิด'}
              </Button>
              {dialog === 'edit-details' && (
                <Button
                  variant="contained"
                  disabled={!canEditDocument}
                  loading={saveDirectives.isPending}
                  onClick={registrationForm.handleSubmit((values) => {
                    if (values.receivedDate.slice(0, 4) !== receivingYear) {
                      registrationForm.setError('receivedDate', {
                        message: 'วันที่รับต้องอยู่ในปีเดียวกับเลขทะเบียนรับ',
                      });
                      return;
                    }
                    saveDirectives.mutate(values);
                  })}
                >
                  บันทึก
                </Button>
              )}
              {dialog === 'submit' && (
                <Button
                  variant="contained"
                  disabled={!readyToSubmit}
                  loading={saveDirectives.isPending}
                  onClick={() => saveDirectives.mutate('submit')}
                >
                  ยืนยันส่ง
                </Button>
              )}
            </DialogActions>
          </Dialog>
        </>
      ) : (
        <Alert severity="error">ไม่พบทะเบียนหนังสือรับ</Alert>
      )}
    </RegistrationPage>
  );
}
