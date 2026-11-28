'use client';

import type { ReactNode } from 'react';
import type { UserDocument } from '../document-actions';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';
import { useRouter, useSearchParams } from 'src/routes/hooks';

import { RiArrowLeftLine } from 'src/components/remix-icon';

import { getSchool } from 'src/sections/school/school-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getSchoolDocumentTemplate } from '../document-catalog';
import { getMyDocument, listMyDocuments } from '../document-actions';
import { DocumentEditorForm } from '../components/document-editor-form';
import { DOCUMENT_ATTACHMENT_TYPES } from '../incoming-registration-schema';
import { DocumentEditorLoading } from '../components/document-editor-loading';
import {
  copyTemplateAttachments,
  getSavedDocumentTemplate,
  DOCUMENT_TEMPLATES_QUERY_KEY,
  SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';

export function DocumentEditorView({
  id,
  templateEditorSlug,
}: {
  id?: string;
  templateEditorSlug?: string | null;
}) {
  const { user } = useAuthContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const schoolId = user?.school_id;
  const params = useSearchParams();
  const templateMode = templateEditorSlug !== undefined;
  const teacherView = user?.role === 'teacher';
  const adminEditorLayout = user?.role === 'school_admin' || (teacherView && !templateMode);
  const schoolTemplateScope = teacherView ? [{ publishedOnly: true }] : [];
  const copyDocumentId = !id && !templateMode ? params.get('copyDocument') : null;
  const copiedSchoolSlug = templateEditorSlug === null ? params.get('copyTemplate') : null;
  const copiedSystemSlug = templateEditorSlug === null ? params.get('copySystemTemplate') : null;
  const copyTitle = Boolean(copiedSchoolSlug || copiedSystemSlug || params.get('copy') === '1');
  const [copyPickerOpen, setCopyPickerOpen] = useState(false);
  const [copySource, setCopySource] = useState<UserDocument | null>(null);
  const systemSlug =
    copiedSystemSlug ??
    (!templateMode && !id && !copyDocumentId ? params.get('systemTemplate') : null);
  const chosenSlug =
    copiedSchoolSlug ??
    systemSlug ??
    (templateMode ? templateEditorSlug : copyDocumentId ? null : params.get('template'));
  const needsSavedTemplate = Boolean(
    (systemSlug || adminEditorLayout) &&
    !id &&
    chosenSlug &&
    (systemSlug || templateMode || !getSchoolDocumentTemplate(chosenSlug))
  );
  const storedTemplate = useQuery({
    queryKey: systemSlug
      ? [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY, 'published', schoolId, chosenSlug]
      : [DOCUMENT_TEMPLATES_QUERY_KEY, schoolId, chosenSlug, ...schoolTemplateScope],
    queryFn: ({ signal }) => getSavedDocumentTemplate(chosenSlug!, signal, Boolean(systemSlug)),
    enabled: Boolean(
      (systemSlug || adminEditorLayout) && schoolId && !id && chosenSlug
    ),
  });
  const templateData =
    templateMode && !copiedSystemSlug
      ? (storedTemplate.data?.draft ?? storedTemplate.data?.published)
      : storedTemplate.data?.published;
  const documents = user?.role === 'school_admin' ? paths.admin.documents : paths.teacher.documents;
  const fromExternalCorrespondence =
    (Boolean(id) || user?.role === 'teacher') && params.get('from') === 'external-correspondence';
  const outgoingTab = params.get('direction') === 'outgoing';
  const backPath = fromExternalCorrespondence
    ? `${documents.externalCorrespondence}${outgoingTab ? '?direction=outgoing' : ''}`
    : systemSlug
      ? documents.templates
      : templateMode
        ? documents.templates
        : documents.my;
  const backLabel = fromExternalCorrespondence
    ? 'กลับไปหนังสือรับ–ส่งภายนอก'
    : systemSlug
      ? 'กลับไปแม่แบบและตัวอย่างเอกสาร'
      : templateMode
        ? 'กลับไปแม่แบบเอกสาร'
        : 'กลับไปเอกสารของฉัน';
  const school = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => getSchool(schoolId!),
    enabled: Boolean(schoolId),
    initialData: () =>
      queryClient.getQueryData<Awaited<ReturnType<typeof getSchool>>>(['nav-school', schoolId]),
    initialDataUpdatedAt: () => queryClient.getQueryState(['nav-school', schoolId])?.dataUpdatedAt,
  });
  const doc = useQuery({
    queryKey: ['my-document', user?.school_id, user?.id, id],
    queryFn: () => getMyDocument(id!),
    enabled: Boolean(id && user?.school_id),
  });
  const copyDocument = useQuery({
    queryKey: ['document-copy-source', schoolId, user?.id, copyDocumentId],
    queryFn: async ({ signal }) => {
      const source = await getMyDocument(copyDocumentId!, signal);
      if (!source.content || source.status === 'reserved') {
        throw new Error('เอกสารต้นทางยังไม่มีเนื้อหาสำหรับทำสำเนา');
      }
      const attachments = await Promise.all(
        (source.content.attachmentFiles ?? []).map(async ({ id: fileId, name }) => {
          const response = await fetch(
            `/api/documents/${encodeURIComponent(source.id)}?attachment=${encodeURIComponent(fileId)}`,
            { signal, cache: 'no-store' }
          );
          if (!response.ok) throw new Error(`คัดลอกไฟล์แนบ ${name} ไม่สำเร็จ`);
          const blob = await response.blob();
          const type =
            Object.entries(DOCUMENT_ATTACHMENT_TYPES).find(([, extensions]) =>
              extensions.some((extension) => name.toLowerCase().endsWith(extension))
            )?.[0] ?? blob.type;
          return new File([blob], name, { type });
        })
      );
      return { source, attachments };
    },
    enabled: Boolean(schoolId && copyDocumentId),
  });
  const copyOptions = useQuery({
    queryKey: ['my-documents', schoolId, user?.id],
    queryFn: listMyDocuments,
    enabled: Boolean(schoolId && copyPickerOpen),
  });
  const attachmentVersion = copiedSchoolSlug && storedTemplate.data?.draft ? 'draft' : 'published';
  const templateFiles = templateData?.content.attachmentFiles;
  const importTemplateFiles = Boolean(
    !id && !systemSlug && !templateEditorSlug && chosenSlug && templateFiles?.length
  );
  const templateAttachments = useQuery({
    queryKey: [
      'template-attachment-copy',
      schoolId,
      user?.id,
      chosenSlug,
      attachmentVersion,
      templateFiles,
    ],
    queryFn: ({ signal }) =>
      copyTemplateAttachments(chosenSlug!, templateFiles!, attachmentVersion, signal),
    enabled: importTemplateFiles,
  });
  const loading =
    Boolean(schoolId) &&
    (school.isPending ||
      Boolean(id && doc.isPending) ||
      storedTemplate.isLoading ||
      copyDocument.isLoading ||
      templateAttachments.isLoading);
  const error =
    (school.data ? null : school.error) ||
    (id && !doc.data ? doc.error : null) ||
    (needsSavedTemplate ? storedTemplate.error : null) ||
    (copyDocumentId ? copyDocument.error : null) ||
    (importTemplateFiles ? templateAttachments.error : null);
  const editorReady = Boolean(
    school.data && (!id || doc.data) && (!copyDocumentId || copyDocument.data)
  );
  const heading = (
    action?: ReactNode,
    title = doc.data?.title,
    description = doc.data?.purpose ?? '',
    onTitleClick?: () => void,
    titleDisabled = false
  ) => (
    <Box
      sx={{
        minWidth: 0,
        display: 'grid',
        alignItems: 'center',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        gap: 1,
      }}
    >
      <Tooltip title={backLabel}>
        <IconButton component={RouterLink} href={backPath} aria-label={backLabel}>
          <RiArrowLeftLine size={22} />
        </IconButton>
      </Tooltip>
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography
          component="h1"
          variant="h3"
          color={title?.trim() ? 'text.primary' : 'text.disabled'}
          sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
        >
          {onTitleClick ? (
            <ButtonBase
              type="button"
              aria-haspopup="dialog"
              disabled={titleDisabled}
              onClick={onTitleClick}
              sx={{
                display: 'inline',
                font: 'inherit',
                color: 'inherit',
                textAlign: 'start',
                overflowWrap: 'inherit',
                '&.Mui-focusVisible': { bgcolor: 'action.focus' },
              }}
            >
              {title?.trim() || 'ไม่มีชื่อเอกสาร'}
            </ButtonBase>
          ) : (
            title?.trim() || (id && loading ? 'กำลังโหลดเอกสาร…' : 'ไม่มีชื่อเอกสาร')
          )}
        </Typography>
        {action}
        {/* {!id && !templateMode && editorReady && (
          <Button
            type="button"
            size="small"
            variant="outlined"
            onClick={() => {
              setCopySource(null);
              setCopyPickerOpen(true);
            }}
          >
            ทำสำเนาจากเอกสาร
          </Button>
        )} */}
      </Box>
      <Typography
        color={description?.trim() ? 'text.secondary' : 'text.disabled'}
        noWrap
        title={description?.trim() || undefined}
        sx={{ gridColumn: 2, minWidth: 0 }}
      >
        {description?.trim() || 'รายละเอียดเอกสาร'}
      </Typography>
    </Box>
  );
  return (
    <>
      {!editorReady && <Box sx={{ mb: 3 }}>{heading()}</Box>}
      {!schoolId ? (
        <Alert severity="error">ไม่พบข้อมูลโรงเรียนของบัญชีนี้</Alert>
      ) : loading ? (
        <DocumentEditorLoading />
      ) : error ? (
        <Alert
          severity="error"
          action={
            <Button
              onClick={() => {
                school.refetch();
                if (id) doc.refetch();
                if (copyDocumentId) void copyDocument.refetch();
                if (importTemplateFiles) void templateAttachments.refetch();
                if (needsSavedTemplate) storedTemplate.refetch();
              }}
            >
              ลองใหม่
            </Button>
          }
        >
          {error.message}
        </Alert>
      ) : templateMode && chosenSlug && !templateData ? (
        <Alert severity="info">ไม่พบแม่แบบเอกสาร</Alert>
      ) : !templateMode && needsSavedTemplate && !templateData ? (
        <Alert severity="info">ยังไม่มีแม่แบบที่เผยแพร่สำหรับรายการนี้</Alert>
      ) : (
        school.data && (
          <DocumentEditorForm
            key={`${user?.id}:${user?.school_id}:${id ?? (templateMode ? `template:${chosenSlug ?? 'new'}:${copyTitle}` : `new:${copyDocumentId ?? chosenSlug ?? ''}:${copyTitle}`)}`}
            heading={heading}
            adminEditorLayout={adminEditorLayout}
            teacherView={teacherView}
            document={doc.data}
            copiedDocument={copyDocument.data?.source}
            copiedAttachments={copyDocument.data?.attachments ?? templateAttachments.data}
            copyTitle={copyTitle}
            school={school.data}
            initialTemplate={
              templateData || (templateMode && templateEditorSlug)
                ? 'memo'
                : templateMode
                  ? undefined
                  : (chosenSlug ?? undefined)
            }
            savedTemplate={templateData ?? undefined}
            initialTemplateSourceKey={
              !templateMode && !id && chosenSlug && (templateData || getSchoolDocumentTemplate(chosenSlug))
                ? (systemSlug ? `system:${systemSlug}` : chosenSlug)
                : undefined
            }
            templateEditorSlug={templateEditorSlug}
            initialExampleOpen={Boolean(
              (templateEditorSlug || systemSlug) && params.get('preview') === '1'
            )}
            onTemplateCreated={(slug) => router.replace(`${documents.templates}/${slug}`)}
            defaultTemplateSlug={templateMode || (teacherView && fromExternalCorrespondence) ? 'memo' : undefined}
            initialDocumentType={
              user?.role === 'teacher' && fromExternalCorrespondence
                ? (params.get('documentType') ?? undefined)
                : undefined
            }
            authorName={[user?.first_name, user?.last_name].filter(Boolean).join(' ')}
            authorAvatarUrl={user?.avatar_url ?? user?.photoURL}
            onSaved={(saved) => {
              if (id === saved.id) return;
              queryClient.setQueryData(
                ['my-document', user?.school_id, user?.id, saved.id],
                saved,
                {
                  updatedAt: 0,
                }
              );
              router.replace(
                `${documents.my}/${saved.id}${fromExternalCorrespondence ? `?from=external-correspondence${outgoingTab ? '&direction=outgoing' : ''}` : ''}`
              );
            }}
            onCancel={() => router.push(backPath)}
          />
        )
      )}
      <Dialog
        open={copyPickerOpen}
        onClose={() => setCopyPickerOpen(false)}
        fullWidth
        maxWidth="sm"
        aria-labelledby="copy-document-title"
      >
        <DialogTitle id="copy-document-title">ทำสำเนาจากเอกสาร</DialogTitle>
        <DialogContent dividers>
          {copyOptions.isError ? (
            <Alert
              severity="error"
              action={<Button onClick={() => void copyOptions.refetch()}>ลองใหม่</Button>}
            >
              โหลดรายการเอกสารไม่สำเร็จ
            </Alert>
          ) : (
            <Autocomplete
              options={(copyOptions.data ?? []).filter(
                ({ content, status }) => content && status !== 'reserved'
              )}
              value={copySource}
              onChange={(_, value) => setCopySource(value)}
              getOptionLabel={({ title, document_number: number }) =>
                number ? `${title} · ${number}` : title
              }
              getOptionKey={({ id: sourceId }) => sourceId}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              loading={copyOptions.isLoading}
              loadingText="กำลังโหลดเอกสาร…"
              noOptionsText="ไม่พบเอกสาร"
              renderInput={(input) => <TextField {...input} label="เลือกเอกสาร" autoFocus />}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCopyPickerOpen(false)}>ยกเลิก</Button>
          <Button
            variant="contained"
            disabled={!copySource}
            onClick={() => {
              if (!copySource) return;
              setCopyPickerOpen(false);
              router.push(
                `${documents.detail('new')}?copyDocument=${encodeURIComponent(copySource.id)}`
              );
            }}
          >
            ทำสำเนา
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
