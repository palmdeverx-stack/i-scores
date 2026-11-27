'use client';

import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { useAuthContext } from 'src/auth/hooks';

import { getMyDocument } from '../document-actions';
import { getSchoolDocumentTemplate } from '../document-catalog';

const DocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิวเอกสาร…</Typography>,
});

export function SavedDocumentPreviewView({ id }: { id: string }) {
  const { user } = useAuthContext();
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['my-document', user?.school_id, user?.id, id],
    queryFn: () => getMyDocument(id),
    enabled: Boolean(user?.school_id && user?.id),
  });
  const template = getSchoolDocumentTemplate(data?.template_slug ?? '') ?? undefined;

  return (
    <>
      <Typography component="h1" variant="h3" sx={{ mb: 3 }}>
        {data?.title ?? 'พรีวิวเอกสาร'}
      </Typography>
      {isPending ? (
        <Typography role="status">กำลังโหลดเอกสาร…</Typography>
      ) : error ? (
        <Alert severity="error" action={<Button onClick={() => refetch()}>ลองใหม่</Button>}>
          {error.message}
        </Alert>
      ) : data?.content ? (
        <DocumentPreview content={data.content} template={template} title={data.title} />
      ) : (
        <Alert severity="info">เอกสารฉบับนี้ยังไม่มีเนื้อหาสำหรับพรีวิว</Alert>
      )}
    </>
  );
}
