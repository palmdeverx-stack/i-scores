'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { RouterLink } from 'src/routes/components';

import { BackButton } from 'src/components/back-button/back-button';
import { useTable, rowInPage, TablePaginationCustom } from 'src/components/table';

import { useAuthContext } from 'src/auth/hooks';

import { listMyDocuments } from '../document-actions';
import { useDocumentNumberPermission } from '../use-document-number-permission';
import { DocumentReservationDialog } from '../components/document-reservation-dialog';
import { getDocumentIssueStatus, DOCUMENT_ISSUE_STATUSES } from '../document-issue-status';

export function DocumentReservationView() {
  const { user } = useAuthContext();
  const numberingPermission = useDocumentNumberPermission();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const table = useTable({ defaultRowsPerPage: 10 });
  const {
    data: documents = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['my-documents', user?.school_id, user?.id],
    queryFn: listMyDocuments,
  });
  const reservations = documents.filter(
    (document) =>
      (document.reserved_at || document.status === 'reserved') &&
      `${document.document_number ?? ''} ${document.title}`
        .toLocaleLowerCase('th')
        .includes(search.trim().toLocaleLowerCase('th'))
  );
  const root = user?.role === 'school_admin' ? '/admin/documents' : '/teacher/documents';
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <BackButton href={`${root}/my`} label="กลับหน้าเอกสารของฉัน" />
        <Typography component="h1" variant="h3">
          จองเลขเอกสารล่วงหน้า
        </Typography>
      </Box>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        จองเลขสำหรับเรื่องหรือโครงการที่วางแผนไว้ แล้วเลือกแม่แบบและเติมเนื้อหาในภายหลัง
      </Typography>
      <Box
        sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', justifyContent: 'space-between' }}
      >
        <TextField
          size="small"
          label="ค้นหาเลขเอกสาร / เรื่อง"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            table.onResetPage();
          }}
        />
        <Button
          variant="contained"
          disabled={numberingPermission.data !== true}
          onClick={() => {
            setOpen(true);
          }}
        >
          จองเลขใหม่
        </Button>
      </Box>
      {numberingPermission.isSuccess && !numberingPermission.data && (
        <Alert severity="info" sx={{ mb: 2 }}>
          ตำแหน่งของคุณยังไม่มีสิทธิ์จองเลขเอกสาร
        </Alert>
      )}
      {numberingPermission.isError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={<Button onClick={() => numberingPermission.refetch()}>ลองอีกครั้ง</Button>}
        >
          {numberingPermission.error.message}
        </Alert>
      )}
      {error ? (
        <Alert severity="error" action={<Button onClick={() => refetch()}>ลองอีกครั้ง</Button>}>
          {error.message}
        </Alert>
      ) : (
        <Card>
          <TableContainer>
            <Table sx={{ minWidth: 700 }}>
              <TableHead>
                <TableRow>
                  <TableCell>เลขที่เอกสาร</TableCell>
                  <TableCell>เรื่อง / โครงการ</TableCell>
                  <TableCell>วันที่วางแผนจัดทำ</TableCell>
                  <TableCell>สถานะการออกเลข</TableCell>
                  <TableCell align="right">จัดการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rowInPage(reservations, table.page, table.rowsPerPage).map((document) => (
                  <TableRow key={document.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {document.document_number ?? '-'}
                    </TableCell>
                    <TableCell>{document.title}</TableCell>
                    <TableCell>
                      {document.planned_date
                        ? new Date(`${document.planned_date}T00:00:00`).toLocaleDateString('th-TH')
                        : '-'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        color={document.status === 'reserved' ? 'info' : 'default'}
                        label={
                          DOCUMENT_ISSUE_STATUSES[
                            getDocumentIssueStatus(document.document_number, document.status)
                          ]
                        }
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        component={RouterLink}
                        href={`${root}/my/${document.id}`}
                        size="small"
                      >
                        {document.status === 'reserved' ? 'เติมเนื้อหา' : 'ดูเอกสาร'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!reservations.length && (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                      {isLoading
                        ? 'กำลังโหลดรายการ…'
                        : search
                          ? 'ไม่พบรายการที่ค้นหา'
                          : 'ยังไม่มีรายการจองเลขเอกสาร'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePaginationCustom
            page={table.page}
            rowsPerPage={table.rowsPerPage}
            count={reservations.length}
            onPageChange={table.onChangePage}
            onRowsPerPageChange={table.onChangeRowsPerPage}
          />
        </Card>
      )}
      {open && numberingPermission.data === true && (
        <DocumentReservationDialog onClose={() => setOpen(false)} onSuccess={table.onResetPage} />
      )}
    </>
  );
}
