'use client';

import type { UserDocument } from '../document-actions';

import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import ListItemButton from '@mui/material/ListItemButton';

import { paths } from 'src/routes/paths';

import { toThaiDigits } from 'src/lib/document-numbering';
import { applyIssuedNumberToHtml } from 'src/lib/document-number-field';

import { RiDownloadLine } from 'src/components/remix-icon';
import { getFileIcon } from 'src/components/file-thumbnail/utils';
import { BackButton } from 'src/components/back-button/back-button';

import { useAuthContext } from 'src/auth/hooks';

import { DocumentWorkflowCard } from '../components/document-workflow-card';
import { EXTERNAL_DOCUMENT_TYPES, getSchoolDocumentTemplate } from '../document-catalog';

const Preview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิว…</Typography>,
});

const PdfFilePreview = dynamic(
  () => import('src/components/pdf-document-preview/pdf-document-preview').then((mod) => mod.PdfFilePreview),
  { ssr: false, loading: () => <Typography role="status">กำลังเตรียมพรีวิว…</Typography> }
);

type SchoolDocumentDetail = UserDocument & {
  school_creator_name: string | null;
  school_sender_name: string | null;
};

export function SchoolDocumentDetailView({ id }: { id: string }) {
  const { user } = useAuthContext();
  const endpoint = `/api/documents/${encodeURIComponent(id)}?scope=school`;
  const detail = useQuery({
    queryKey: ['school-document-detail', user?.school_id, user?.id, id],
    enabled: user?.role === 'school_admin' && Boolean(user.school_id),
    queryFn: async ({ signal }): Promise<SchoolDocumentDetail> => {
      const response = await fetch(endpoint, { signal, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message ?? 'โหลดรายละเอียดเอกสารไม่สำเร็จ');
      return body.document;
    },
  });
  const document = detail.data;
  const incoming = document?.incoming_registration;
  const outgoing = document?.outgoing_registration;
  const content = document?.content;
  const documentNumber = document?.document_number;
  const template = getSchoolDocumentTemplate(document?.template_slug ?? '') ?? undefined;
  const documentType = incoming
    ? incoming.documentTypeName?.trim() || EXTERNAL_DOCUMENT_TYPES.incoming
    : outgoing
      ? EXTERNAL_DOCUMENT_TYPES.outgoing
      : content?.documentTypeName?.trim() || template?.code || 'ยังไม่ระบุประเภท';
  const authorName = document?.school_creator_name || incoming?.registeredByName || content?.authorName;
  const original = incoming?.documentFile;
  const originalEndpoint = `/api/documents/incoming-registration?id=${encodeURIComponent(id)}&scope=school`;
  const originalPreviewUrl = `${originalEndpoint}&preview=1`;
  const originalDownloadUrl = `${originalEndpoint}&download=1`;
  const stamped = Boolean(incoming?.receiptStampSchoolName);
  const files = content?.attachmentFiles ?? [];
  const number = documentNumber || incoming?.documentNumber;
  const fields = [
    ['ประเภทเอกสาร', documentType],
    ['ผู้สร้าง', authorName],
    ['ผู้ส่งล่าสุด', document?.school_sender_name],
    ['เลขที่หนังสือ', number ? toThaiDigits(number) : null],
    ['เลขทะเบียนรับ', incoming?.registrationNumber ? toThaiDigits(incoming.registrationNumber) : null],
    ['จากหน่วยงาน', incoming?.senderOrganizationName],
    ['หน่วยงานปลายทาง', outgoing?.organizationName],
    ['ถึง / เรียน', incoming?.recipient ?? outgoing?.recipient],
    ['รายละเอียด', incoming?.description || document?.purpose],
  ].filter(([, value]) => Boolean(value));

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <BackButton
          href={paths.admin.documents.all}
          label="กลับไปหน้าเอกสารในระบบ"
          sx={{ flexShrink: 0 }}
        />
        <Typography component="h1" variant="h3" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {document?.title || 'พรีวิวเอกสาร'}
        </Typography>
      </Stack>
      {detail.isPending && <Typography role="status">กำลังโหลดรายละเอียดเอกสาร…</Typography>}
      {detail.isError && (
        <Alert severity="error" action={<Button onClick={() => void detail.refetch()}>ลองใหม่</Button>}>
          {detail.error.message}
        </Alert>
      )}
      {document && (
        <Stack spacing={2}>
          {original && (stamped || /\.pdf$/i.test(original.name) ? (
            <PdfFilePreview
              url={originalPreviewUrl}
              downloadUrl={originalDownloadUrl}
              fileName={stamped ? original.name.replace(/\.[^.]+$/, '') + '.pdf' : original.name}
              label={documentType}
              hidePageLabels
              showPrint
            />
          ) : (
            <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
              <Button component="a" href={originalDownloadUrl} variant="outlined">ดาวน์โหลดต้นฉบับ</Button>
              <Box component="img" src={originalPreviewUrl} alt={original.name} sx={{ maxWidth: '100%' }} />
            </Stack>
          ))}
          {content && !incoming && (
            <Preview
              content={documentNumber ? {
                ...content,
                documentNumber,
                bodyHtml: content.bodyHtml
                  ? applyIssuedNumberToHtml(content.bodyHtml, documentNumber)
                  : content.bodyHtml,
              } : content}
              template={template}
              title={document.title}
              hidePageLabels
              showPrint
            />
          )}
          {!original && (!content || incoming) && (
            <Alert severity="info">เอกสารฉบับนี้ยังไม่มีเนื้อหาสำหรับพรีวิว</Alert>
          )}
          <Card variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={2}>
              <Typography component="h2" variant="h6">ข้อมูลเอกสาร</Typography>
              <Box component="dl" sx={{
                m: 0,
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
              }}>
                {fields.map(([label, value]) => (
                  <Box key={label} sx={{ gridColumn: label === 'รายละเอียด' ? '1 / -1' : undefined }}>
                    <Typography component="dt" variant="caption" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography component="dd" variant="body2" sx={{ m: 0, mt: 0.25, fontWeight: 600, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                      {value}
                    </Typography>
                  </Box>
                ))}
              </Box>
              {files.length > 0 && (
                <>
                  <Divider />
                  <Stack spacing={0.75}>
                    <Typography component="h3" variant="subtitle2">เอกสารแนบ</Typography>
                    {files.map((file) => (
                      <ListItemButton
                        key={file.id}
                        component="a"
                        href={`${endpoint}&attachment=${encodeURIComponent(file.id)}`}
                        aria-label={`ดาวน์โหลด ${file.name}`}
                        sx={{ gap: 1, borderRadius: 1, bgcolor: 'background.neutral' }}
                      >
                        <Box component="img" src={getFileIcon(file.name)} alt="" sx={{ width: 22, height: 22, flexShrink: 0 }} />
                        <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                          {file.name}
                        </Typography>
                        <RiDownloadLine size={18} aria-hidden />
                      </ListItemButton>
                    ))}
                  </Stack>
                </>
              )}
            </Stack>
          </Card>
          <DocumentWorkflowCard document={document} authorName={authorName ?? '—'} />
        </Stack>
      )}
    </Stack>
  );
}
