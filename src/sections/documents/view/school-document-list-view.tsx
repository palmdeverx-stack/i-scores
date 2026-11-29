'use client';

import type { SchoolDocumentListItem } from '../school-document-list';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { toThaiDigits } from 'src/lib/document-numbering';

import { TablePaginationCustom } from 'src/components/table';

import { useAuthContext } from 'src/auth/hooks';

import { getDocumentCardStatus } from '../components/document-list-card';

type SchoolDocumentPage = { items: SchoolDocumentListItem[]; total: number; pageSize: number };

const documentDateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});

function DocumentPersonDate({ name, date }: { name: string | null; date: string | null }) {
  return (
    <>
      <Typography variant="body2">{name ?? '—'}</Typography>
      {date && (
        <Typography component="time" dateTime={date} variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          {documentDateTime.format(new Date(date))}
        </Typography>
      )}
    </>
  );
}

function getStatus(document: SchoolDocumentListItem) {
  if (document.archived) return { label: 'จัดเก็บแล้ว', color: 'success' } as const;
  if (document.returnedToOrigin) return { label: 'ส่งคืนต้นทาง', color: 'error' } as const;
  if (document.returnedForReview) return { label: 'ไม่รับพิจารณา', color: 'error' } as const;
  return getDocumentCardStatus({
    status: document.status,
    forwarding_status: document.forwardingStatus,
    workflow_rejected: document.rejected,
  });
}

function getLocation(document: SchoolDocumentListItem) {
  if (document.archived) return 'จัดเก็บโดยผู้จัดทำ';
  if (document.returnedToOrigin) return 'ส่งคืนต้นทาง';
  if (document.status === 'cancelled') return 'สิ้นสุดเส้นทาง';
  if (document.status === 'submitted' && !document.rejected) return 'รอขั้นตอนถัดไป';
  return document.creator ?? 'ผู้จัดทำ';
}

export function SchoolDocumentListView() {
  const { user } = useAuthContext();
  const [queryText, setQueryText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const documents = useQuery({
    queryKey: ['school-documents', user?.school_id, user?.id, page, search],
    enabled: user?.role === 'school_admin' && Boolean(user.school_id),
    queryFn: async ({ signal }): Promise<SchoolDocumentPage> => {
      const params = new URLSearchParams({ page: String(page), search });
      const response = await fetch(`/api/documents/all?${params}`, { signal, cache: 'no-store' });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message ?? 'โหลดเอกสารในระบบไม่สำเร็จ');
      }
      return response.json();
    },
  });

  return (
    <Stack spacing={3} sx={{ pb: 5 }}>
      <Typography component="h1" variant="h3">เอกสารในระบบ</Typography>
      <Card variant="outlined">
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          sx={{ p: 2.5, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
        >
          <Box>
            <Typography component="h2" variant="h6">รายการเอกสารของโรงเรียน</Typography>
            {documents.data && (
              <Typography variant="body2" color="text.secondary">{documents.data.total} รายการ</Typography>
            )}
          </Box>
          <Stack
            component="form"
            direction="row"
            spacing={1}
            onSubmit={(event) => {
              event.preventDefault();
              setPage(0);
              setSearch(queryText.trim());
            }}
          >
            <TextField
              size="small"
              label="ค้นหาชื่อเอกสาร"
              value={queryText}
              slotProps={{ htmlInput: { maxLength: 200 } }}
              onChange={(event) => setQueryText(event.target.value)}
            />
            <Button type="submit" variant="outlined">ค้นหา</Button>
          </Stack>
        </Stack>
        {documents.isError ? (
          <Alert severity="error" sx={{ m: 2.5 }} action={
            <Button color="inherit" onClick={() => void documents.refetch()}>ลองใหม่</Button>
          }>
            {documents.error.message}
          </Alert>
        ) : (
          <TableContainer>
            <Table sx={{ minWidth: 960 }}>
              <TableHead>
                <TableRow>
                  <TableCell>เอกสาร</TableCell>
                  <TableCell>ประเภทเอกสาร</TableCell>
                  <TableCell>ผู้สร้าง</TableCell>
                  <TableCell>ผู้ส่งล่าสุด</TableCell>
                  <TableCell>ตำแหน่งปัจจุบัน</TableCell>
                  <TableCell>สถานะเอกสาร</TableCell>
                  <TableCell align="right">ดูเอกสาร</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {documents.isPending && (
                  <TableRow><TableCell colSpan={7}>กำลังโหลดเอกสาร…</TableCell></TableRow>
                )}
                {documents.data?.items.length === 0 && (
                  <TableRow><TableCell colSpan={7}>ไม่พบเอกสาร</TableCell></TableRow>
                )}
                {documents.data?.items.map((document) => {
                  const status = getStatus(document);
                  const holders = document.archived || document.returnedToOrigin || document.status === 'cancelled'
                    ? []
                    : [...new Set(document.holders.map(({ name, duty }) => [name, duty].filter(Boolean).join(' · ')))];
                  return (
                    <TableRow key={document.id} hover>
                      <TableCell sx={{ minWidth: 240, maxWidth: 380, overflowWrap: 'anywhere' }}>
                        <Typography variant="subtitle2">{document.title}</Typography>
                        {document.number && (
                          <Typography variant="caption" color="text.secondary">{toThaiDigits(document.number)}</Typography>
                        )}
                      </TableCell>
                      <TableCell>{document.documentType}</TableCell>
                      <TableCell><DocumentPersonDate name={document.creator} date={document.createdAt} /></TableCell>
                      <TableCell><DocumentPersonDate name={document.sender} date={document.sentAt} /></TableCell>
                      <TableCell>
                        {holders.length ? holders.map((holder) => (
                          <Typography key={holder} variant="body2">{holder}</Typography>
                        )) : getLocation(document)}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" variant="soft" label={status.label} color={status.color} />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size="small"
                          aria-label={`ดูรายละเอียด ${document.title}`}
                          component={RouterLink}
                          href={`${paths.admin.documents.all}/${encodeURIComponent(document.id)}/preview`}
                        >
                          ดูรายละเอียด
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {documents.data && documents.data.total > documents.data.pageSize && (
          <TablePaginationCustom
            page={page}
            count={documents.data.total}
            rowsPerPage={documents.data.pageSize}
            rowsPerPageOptions={[]}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} จาก ${count}`}
          />
        )}
      </Card>
    </Stack>
  );
}
