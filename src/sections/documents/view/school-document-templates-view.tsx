'use client';

import { useQuery } from '@tanstack/react-query';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/components/loading-screen';

import { useAuthContext } from 'src/auth/hooks';

import { DocumentListView } from './document-list-view';
import { SCHOOL_DOCUMENT_TEMPLATES, getSchoolDocumentTemplate } from '../document-catalog';
import {
  listSavedDocumentTemplates,
  PP5_REGISTRAR_TEMPLATE_SLUG,
  DOCUMENT_TEMPLATES_QUERY_KEY,
  SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';

export function SchoolDocumentTemplatesView({ system = false }: { system?: boolean }) {
  const { user } = useAuthContext();
  const schoolId = user?.school_id;
  const master = system && user?.role === 'master_admin';
  const documents = user?.role === 'teacher' ? paths.teacher.documents : paths.admin.documents;
  const teacher = user?.role === 'teacher';
  const detailBasePath = master ? paths.master.systemDocumentTemplates : documents.templates;
  const schoolTemplates = useQuery({
    queryKey: [DOCUMENT_TEMPLATES_QUERY_KEY, schoolId],
    queryFn: ({ signal }) => listSavedDocumentTemplates(signal),
    enabled: Boolean(schoolId && !system && !teacher),
  });
  const systemTemplates = useQuery({
    queryKey: [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY, master ? 'master' : 'published', schoolId],
    queryFn: ({ signal }) => listSavedDocumentTemplates(signal, true),
    enabled: master || Boolean(schoolId),
  });

  if (master && systemTemplates.isLoading) {
    return <SplashScreen role="status" aria-label="กำลังโหลดแม่แบบกลาง" />;
  }

  const base = getSchoolDocumentTemplate('memo')!;
  const templates = [
    ...(teacher
      ? SCHOOL_DOCUMENT_TEMPLATES.map((template) => ({
          ...template,
          detailBasePath: documents.root,
        }))
      : []),
    ...(schoolTemplates.data ?? []).filter(({ slug }) => slug !== PP5_REGISTRAR_TEMPLATE_SLUG).map(({ slug, title, purpose, published }) => ({
      ...base,
      slug,
      code: slug,
      name: title,
      description: purpose,
      published,
    })),
    ...(systemTemplates.data ?? []).map(({ slug, title, purpose, published }) => ({
      ...base,
      slug,
      code: slug,
      name: title,
      description: purpose,
      published,
      system: true,
      detailBasePath: master ? detailBasePath : documents.systemTemplates,
    })),
  ];
  const error = schoolTemplates.error ?? systemTemplates.error;

  return (
    <>
      {(schoolTemplates.isLoading || systemTemplates.isLoading) && (
        <Typography role="status">กำลังโหลดแม่แบบ…</Typography>
      )}
      {error && (
        <Alert
          severity="error"
          action={
            <Button
              onClick={() => {
                if (schoolTemplates.isError) void schoolTemplates.refetch();
                if (systemTemplates.isError) void systemTemplates.refetch();
              }}
            >
              ลองใหม่
            </Button>
          }
        >
          {error.message}
        </Alert>
      )}
      <DocumentListView
        allowGrid
        alwaysPaginate={master}
        filterBySource={!master && !teacher}
        pageTitle={master ? 'แม่แบบติดระบบ' : 'แม่แบบและตัวอย่างเอกสาร'}
        detailBasePath={detailBasePath}
        myDocumentsPath={master ? undefined : documents.my}
        showMyDocuments={!master}
        createPath={master ? '' : documents.detail('new')}
        createTemplatePath={master || (!system && !teacher) ? `${detailBasePath}/new` : undefined}
        templates={templates}
      />
    </>
  );
}
