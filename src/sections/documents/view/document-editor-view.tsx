'use client';

import type { ReactNode } from 'react';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';
import { useRouter, useSearchParams } from 'src/routes/hooks';

import { RiArrowLeftLine } from 'src/components/remix-icon';

import { getSchool } from 'src/sections/school/school-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getMyDocument } from '../document-actions';
import { DocumentEditorForm } from '../components/document-editor-form';
import { DocumentEditorLoading } from '../components/document-editor-loading';

export function DocumentEditorView({ id }: { id?: string }) {
  const { user } = useAuthContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const schoolId = user?.school_id;
  const params = useSearchParams();
  const documents = user?.role === 'school_admin' ? paths.admin.documents : paths.teacher.documents;
  const fromExternalCorrespondence =
    (Boolean(id) || user?.role === 'teacher') && params.get('from') === 'external-correspondence';
  const outgoingTab = params.get('direction') === 'outgoing';
  const backPath = fromExternalCorrespondence
    ? `${documents.externalCorrespondence}${outgoingTab ? '?direction=outgoing' : ''}`
    : documents.my;
  const backLabel = fromExternalCorrespondence
    ? 'กลับไปหนังสือรับ–ส่งภายนอก'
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
  const loading = Boolean(schoolId) && (school.isPending || Boolean(id && doc.isPending));
  const error = (school.data ? null : school.error) || (id && !doc.data ? doc.error : null);
  const editorReady = Boolean(school.data && (!id || doc.data));
  const adminCreate = user?.role === 'school_admin' && !id;
  const heading = (action?: ReactNode, title = doc.data?.title, description?: string) => (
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
          {title?.trim() || (id && loading ? 'กำลังโหลดเอกสาร…' : 'ไม่มีชื่อเอกสาร')}
        </Typography>
        {action}
      </Box>
      {!adminCreate && (
        <Typography
          color={description?.trim() ? 'text.secondary' : 'text.disabled'}
          sx={{ gridColumn: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {description?.trim() || 'รายละเอียดเอกสาร'}
        </Typography>
      )}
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
              }}
            >
              ลองใหม่
            </Button>
          }
        >
          {error.message}
        </Alert>
      ) : (
        school.data && (
          <DocumentEditorForm
            key={`${user?.id}:${user?.school_id}:${id ?? 'new'}`}
            heading={heading}
            adminCreate={adminCreate}
            document={doc.data}
            school={school.data}
            initialTemplate={params.get('template') ?? undefined}
            defaultTemplateSlug={user?.role === 'teacher' ? 'memo' : undefined}
            initialDocumentType={
              user?.role === 'teacher' && fromExternalCorrespondence
                ? (params.get('documentType') ?? undefined)
                : undefined
            }
            authorName={[user?.first_name, user?.last_name].filter(Boolean).join(' ')}
            authorAvatarUrl={user?.avatar_url ?? user?.photoURL}
            onSaved={(savedId) =>
              router.replace(
                `${documents.my}/${savedId}${fromExternalCorrespondence ? `?from=external-correspondence${outgoingTab ? '&direction=outgoing' : ''}` : ''}`
              )
            }
            onCancel={() => router.push(backPath)}
          />
        )
      )}
    </>
  );
}
