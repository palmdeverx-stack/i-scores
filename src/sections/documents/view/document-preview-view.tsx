'use client';

import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useCallback, useSyncExternalStore } from 'react';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { RiArrowLeftLine } from 'src/components/remix-icon';

import { templateDocumentContent } from '../document-content';
import { getSchoolDocumentTemplate } from '../document-catalog';
import {
  getSavedDocumentTemplate,
  SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';
import {
  DocumentPreviewSchema,
  DOCUMENT_PREVIEW_STORAGE_KEY,
  systemTemplatePreviewStorageKey,
} from '../document-preview-session';

const Preview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิว…</Typography>,
});

const subscribeToSnapshot = () => () => {};
const getServerSnapshot = () => undefined;

export function DocumentPreviewView({
  systemTemplateSlug,
}: {
  systemTemplateSlug?: string | null;
}) {
  return (
    <Stack spacing={2}>
      {systemTemplateSlug !== undefined && (
        <Button
          component={RouterLink}
          href={`${paths.master.systemDocumentTemplates}/${encodeURIComponent(systemTemplateSlug ?? 'new')}`}
          startIcon={<RiArrowLeftLine size={18} />}
          sx={{ alignSelf: 'flex-start' }}
        >
          {systemTemplateSlug ? 'กลับไปแก้ไขแม่แบบ' : 'กลับไปสร้างแม่แบบ'}
        </Button>
      )}
      <DocumentPreviewContent systemTemplateSlug={systemTemplateSlug} />
    </Stack>
  );
}

function DocumentPreviewContent({ systemTemplateSlug }: { systemTemplateSlug?: string | null }) {
  const storageKey =
    systemTemplateSlug === undefined
      ? DOCUMENT_PREVIEW_STORAGE_KEY
      : systemTemplatePreviewStorageKey(systemTemplateSlug);
  const getPreviewSnapshot = useCallback(() => {
    try {
      return window.sessionStorage.getItem(storageKey);
    } catch {
      return null;
    }
  }, [storageKey]);
  const snapshot = useSyncExternalStore(subscribeToSnapshot, getPreviewSnapshot, getServerSnapshot);
  const preview = useMemo(() => {
    if (!snapshot) return null;
    try {
      const result = DocumentPreviewSchema.safeParse(JSON.parse(snapshot));
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  }, [snapshot]);
  const stored = useQuery({
    queryKey: [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY, 'master', systemTemplateSlug],
    queryFn: ({ signal }) => getSavedDocumentTemplate(systemTemplateSlug!, signal, true),
    enabled: snapshot !== undefined && !preview && Boolean(systemTemplateSlug),
  });
  const savedTemplate = stored.data?.draft ?? stored.data?.published;

  if (snapshot === undefined || stored.isLoading) {
    return <Typography role="status">กำลังเตรียมพรีวิว…</Typography>;
  }

  if (!preview) {
    if (savedTemplate) {
      const template = getSchoolDocumentTemplate('memo') ?? undefined;
      return (
        <Preview
          content={{ ...templateDocumentContent(template), ...savedTemplate.content }}
          title={savedTemplate.title}
          template={template}
        />
      );
    }
    if (stored.error) {
      return (
        <Alert severity="error" action={<Button onClick={() => stored.refetch()}>ลองใหม่</Button>}>
          {stored.error.message}
        </Alert>
      );
    }
    if (systemTemplateSlug) return <Alert severity="info">ไม่พบแม่แบบกลาง</Alert>;
    return <Alert severity="info">กรุณาเปิดพรีวิวจากหน้าเขียนเอกสาร</Alert>;
  }

  return (
    <Preview
      content={preview.content}
      title={preview.title}
      template={getSchoolDocumentTemplate(preview.templateSlug) ?? undefined}
    />
  );
}
