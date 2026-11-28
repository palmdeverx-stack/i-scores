'use client';

import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { SplashScreen } from 'src/components/loading-screen';

import { useAuthContext } from 'src/auth/hooks';

import { getMyDocument } from '../document-actions';
import { getSchoolDocumentTemplate } from '../document-catalog';

const DocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <SplashScreen role="status" aria-label="กำลังเตรียมพรีวิวเอกสาร" />,
});

export function SavedDocumentPreviewView({ id }: { id: string }) {
  const { user } = useAuthContext();
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['my-document', user?.school_id, user?.id, id],
    queryFn: ({ signal }) => getMyDocument(id, signal),
    enabled: Boolean(user?.school_id && user?.id),
  });
  const template = getSchoolDocumentTemplate(data?.template_slug ?? '') ?? undefined;

  if (!user?.school_id || !user.id) {
    return <Alert severity="error">ไม่พบข้อมูลโรงเรียนของบัญชีนี้</Alert>;
  }

  if (isPending) {
    return <SplashScreen role="status" aria-label="กำลังโหลดเอกสาร" />;
  }

  return (
    <>
      <Typography component="h1" variant="h3" sx={{ mb: 3 }}>
        {data?.title ?? 'พรีวิวเอกสาร'}
      </Typography>
      {error ? (
        <Alert severity="error" action={<Button onClick={() => refetch()}>ลองใหม่</Button>}>
          {error.message}
        </Alert>
      ) : data?.content ? (
        <DocumentPreview content={data.content} template={template} title={data.title} showPrint />
      ) : (
        <Alert severity="info">เอกสารฉบับนี้ยังไม่มีเนื้อหาสำหรับพรีวิว</Alert>
      )}
    </>
  );
}
