'use client';

import type { ReactNode } from 'react';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';
import { useRouter, useSearchParams } from 'src/routes/hooks';

import { RiArrowLeftLine } from 'src/components/remix-icon';

import { getSchool } from 'src/sections/school/school-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getMyDocument } from '../document-actions';
import { getSchoolDocumentTemplate } from '../document-catalog';
import { DocumentEditorForm } from '../components/document-editor-form';
import { DocumentEditorLoading } from '../components/document-editor-loading';
import {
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
  const systemSlug = !templateMode && !id ? params.get('systemTemplate') : null;
  const chosenSlug = templateMode ? templateEditorSlug : (systemSlug ?? params.get('template'));
  const needsSavedTemplate = Boolean(
    (systemSlug || user?.role === 'school_admin') &&
    !id &&
    chosenSlug &&
    (systemSlug || templateMode || !getSchoolDocumentTemplate(chosenSlug))
  );
  const storedTemplate = useQuery({
    queryKey: systemSlug
      ? [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY, 'published', schoolId, chosenSlug]
      : [DOCUMENT_TEMPLATES_QUERY_KEY, schoolId, chosenSlug],
    queryFn: ({ signal }) => getSavedDocumentTemplate(chosenSlug!, signal, Boolean(systemSlug)),
    enabled: Boolean(
      (systemSlug || user?.role === 'school_admin') && schoolId && !id && chosenSlug
    ),
  });
  const templateData = templateMode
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
  const loading =
    Boolean(schoolId) &&
    (school.isPending || Boolean(id && doc.isPending) || storedTemplate.isLoading);
  const error =
    (school.data ? null : school.error) ||
    (id && !doc.data ? doc.error : null) ||
    (needsSavedTemplate ? storedTemplate.error : null);
  const editorReady = Boolean(school.data && (!id || doc.data));
  const adminEditorLayout = user?.role === 'school_admin';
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
      </Box>
      <Typography
        color={description?.trim() ? 'text.secondary' : 'text.disabled'}
        sx={{ gridColumn: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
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
                if (needsSavedTemplate) storedTemplate.refetch();
              }}
            >
              ลองใหม่
            </Button>
          }
        >
          {error.message}
        </Alert>
      ) : templateEditorSlug && !templateData ? (
        <Alert severity="info">ไม่พบแม่แบบเอกสาร</Alert>
      ) : !templateMode && needsSavedTemplate && !templateData ? (
        <Alert severity="info">ยังไม่มีแม่แบบที่เผยแพร่สำหรับรายการนี้</Alert>
      ) : (
        school.data && (
          <DocumentEditorForm
            key={`${user?.id}:${user?.school_id}:${id ?? (templateMode ? `template:${templateEditorSlug ?? 'new'}` : `new:${chosenSlug ?? ''}`)}`}
            heading={heading}
            adminEditorLayout={adminEditorLayout}
            document={doc.data}
            school={school.data}
            initialTemplate={
              templateData || (templateMode && templateEditorSlug)
                ? 'memo'
                : templateMode
                  ? undefined
                  : (chosenSlug ?? undefined)
            }
            savedTemplate={templateData ?? undefined}
            templateEditorSlug={templateEditorSlug}
            initialExampleOpen={Boolean(
              (templateEditorSlug || systemSlug) && params.get('preview') === '1'
            )}
            onTemplateCreated={(slug) => router.replace(`${documents.templates}/${slug}`)}
            defaultTemplateSlug={templateMode || user?.role === 'teacher' ? 'memo' : undefined}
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
    </>
  );
}
