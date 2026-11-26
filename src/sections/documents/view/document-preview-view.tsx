'use client';

import dynamic from 'next/dynamic';
import { useMemo, useSyncExternalStore } from 'react';

import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';

import { getSchoolDocumentTemplate } from '../document-catalog';
import { DocumentPreviewSchema, DOCUMENT_PREVIEW_STORAGE_KEY } from '../document-preview-session';

const Preview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิว…</Typography>,
});

const subscribeToSnapshot = () => () => {};
const getServerSnapshot = () => undefined;

function getPreviewSnapshot() {
  try {
    return window.sessionStorage.getItem(DOCUMENT_PREVIEW_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function DocumentPreviewView() {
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

  if (snapshot === undefined) return <Typography role="status">กำลังเตรียมพรีวิว…</Typography>;

  if (!preview) {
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
