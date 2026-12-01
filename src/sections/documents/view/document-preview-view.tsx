'use client';

import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useCallback, useSyncExternalStore } from 'react';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/components/loading-screen';
import { BackButton } from 'src/components/back-button/back-button';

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
  loading: () => <SplashScreen role="status" aria-label="กำลังเตรียมพรีวิวเอกสาร" />,
});

const subscribeToSnapshot = () => () => {};
const getServerSnapshot = () => undefined;

export function DocumentPreviewView({
  systemTemplateSlug,
}: {
  systemTemplateSlug?: string | null;
}) {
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
  if (systemTemplateSlug !== undefined && (snapshot === undefined || stored.isLoading)) {
    return <SplashScreen role="status" aria-label="กำลังโหลดพรีวิวแม่แบบกลาง" />;
  }

  const savedTemplate = stored.data?.draft ?? stored.data?.published;

  const title = preview?.title ?? savedTemplate?.title;
  const template = getSchoolDocumentTemplate(preview ? preview.templateSlug : 'memo') ?? undefined;

  let body;
  if (snapshot === undefined || stored.isLoading) {
    body = <Typography role="status">กำลังเตรียมพรีวิว…</Typography>;
  } else if (preview || savedTemplate) {
    const content = preview?.content ?? {
      ...templateDocumentContent(template),
      ...savedTemplate?.content,
    };
    body = (
      <Preview
        content={content}
        hidePageLabels
        title={title ?? ''}
        template={template}
        loadingIndicator={
          systemTemplateSlug !== undefined ? (
            <SplashScreen role="status" aria-label="กำลังสร้างพรีวิวแม่แบบกลาง" />
          ) : undefined
        }
      />
    );
  } else if (stored.error) {
    body = (
      <Alert severity="error" action={<Button onClick={() => stored.refetch()}>ลองใหม่</Button>}>
        {stored.error.message}
      </Alert>
    );
  } else {
    body = (
      <Alert severity="info">
        {systemTemplateSlug ? 'ไม่พบแม่แบบกลาง' : 'กรุณาเปิดพรีวิวจากหน้าเขียนเอกสาร'}
      </Alert>
    );
  }

  return (
    <Stack spacing={2}>
      {systemTemplateSlug !== undefined && (
        <Stack direction="row" spacing={1} alignItems="center">
          <BackButton
            href={`${paths.master.systemDocumentTemplates}/${encodeURIComponent(systemTemplateSlug ?? 'new')}`}
            label={systemTemplateSlug ? 'กลับไปแก้ไขแม่แบบ' : 'กลับไปสร้างแม่แบบ'}
            sx={{ flexShrink: 0 }}
          />
          {title && (
            <Typography component="h1" variant="h3" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {title}
            </Typography>
          )}
        </Stack>
      )}
      {body}
    </Stack>
  );
}
