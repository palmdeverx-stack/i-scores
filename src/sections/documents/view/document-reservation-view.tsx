'use client';

import type { UserDocument } from '../document-actions';

import { z } from 'zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Card from '@mui/material/Card';
import Tabs from '@mui/material/Tabs';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';

import { RouterLink } from 'src/routes/components';

import { toast } from 'src/components/snackbar';
import { RemixIcon } from 'src/components/remix-icon';
import { Form, Field } from 'src/components/hook-form';
import { BackButton } from 'src/components/back-button/back-button';
import { useTable, rowInPage, TablePaginationCustom } from 'src/components/table';

import { useAuthContext } from 'src/auth/hooks';

import { useDocumentNumberPermission } from '../use-document-number-permission';
import { listMyDocuments, applyReservedDocumentNumber } from '../document-actions';
import { DocumentReservationDialog } from '../components/document-reservation-dialog';
import { getDocumentIssueStatus, DOCUMENT_ISSUE_STATUSES } from '../document-issue-status';

export function DocumentReservationView() {
  const { user } = useAuthContext();
  const numberingPermission = useDocumentNumberPermission();
  const [tab, setTab] = useState<'reservations' | 'orders'>('reservations');
  const [open, setOpen] = useState(false);
  const [reservationToUse, setReservationToUse] = useState<UserDocument | null>(null);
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
      <Box
        sx={{
          mb: 3,
          gap: 2,
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
          <BackButton href={`${root}/my`} label="กลับหน้าเอกสารของฉัน" />
          <Box>
            <Typography component="h1" variant="h3">
              จองเลขเอกสารล่วงหน้า
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              จองเลขสำหรับเรื่องหรือโครงการที่วางแผนไว้ แล้วเลือกแม่แบบและเติมเนื้อหาในภายหลัง
            </Typography>
          </Box>
        </Box>
        <Button
          variant="contained"
          startIcon={<RemixIcon icon="mingcute:add-line" />}
          disabled={numberingPermission.data !== true}
          onClick={() => setOpen(true)}
          sx={{ flexShrink: 0 }}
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
      {user?.role === 'school_admin' && (
        <Tabs
          value={tab}
          onChange={(_, value: 'reservations' | 'orders') => setTab(value)}
          aria-label="รายการเลขเอกสาร"
          sx={{ mb: 2 }}
        >
          <Tab
            value="reservations"
            label="รายการจองเลข"
            id="reservation-tab"
            aria-controls="reservation-panel"
          />
          <Tab
            value="orders"
            label="รายการเลขคำสั่ง"
            id="order-number-tab"
            aria-controls="order-number-panel"
          />
        </Tabs>
      )}
      {tab === 'orders' && user?.role === 'school_admin' && (
        <Box role="tabpanel" id="order-number-panel" aria-labelledby="order-number-tab">
          <OrderNumberList schoolId={user.school_id} />
        </Box>
      )}
      <Box
        hidden={tab === 'orders'}
        id="reservation-panel"
        role={user?.role === 'school_admin' ? 'tabpanel' : undefined}
        aria-labelledby={user?.role === 'school_admin' ? 'reservation-tab' : undefined}
      >
        {error ? (
          <Alert severity="error" action={<Button onClick={() => refetch()}>ลองอีกครั้ง</Button>}>
            {error.message}
          </Alert>
        ) : (
          <Card variant="outlined">
            <Box
              sx={{
                gap: 2,
                py: 2.5,
                px: 2.5,
                display: 'flex',
                alignItems: { xs: 'stretch', sm: 'center' },
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Typography component="h2" variant="h6">
                  รายการจองเลขเอกสาร
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {isLoading ? 'กำลังโหลด...' : `${reservations.length} รายการ`}
                </Typography>
              </Box>
              <TextField
                size="small"
                placeholder="ค้นหาเลขเอกสาร / เรื่อง"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  table.onResetPage();
                }}
                sx={{ width: { xs: 1, sm: 340 } }}
                slotProps={{
                  htmlInput: { 'aria-label': 'ค้นหาเลขเอกสาร / เรื่อง' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <RemixIcon icon="eva:search-fill" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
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
                          ? new Date(`${document.planned_date}T00:00:00`).toLocaleDateString(
                              'th-TH'
                            )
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
                        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                          {document.status === 'reserved' &&
                            document.document_number &&
                            numberingPermission.data === true && (
                              <Button size="small" onClick={() => setReservationToUse(document)}>
                                เลือกเอกสาร
                              </Button>
                            )}
                          <Button
                            component={RouterLink}
                            href={`${root}/my/${document.id}`}
                            size="small"
                          >
                            {document.status === 'reserved' ? 'เติมเนื้อหา' : 'ดูเอกสาร'}
                          </Button>
                        </Box>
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
      </Box>
      {reservationToUse && (
        <ApplyNumberDialog
          reservation={reservationToUse}
          drafts={documents.filter(
            (document) =>
              document.status === 'draft' &&
              document.content &&
              !document.document_number &&
              !document.reserved_at &&
              !document.incoming_registration &&
              !document.outgoing_registration
          )}
          onClose={() => setReservationToUse(null)}
        />
      )}
      {open && numberingPermission.data === true && (
        <DocumentReservationDialog onClose={() => setOpen(false)} onSuccess={table.onResetPage} />
      )}
    </>
  );
}

type OrderNumberPage = {
  items: Pick<UserDocument, 'id' | 'document_number' | 'title'>[];
  total: number;
  pageSize: number;
};

function OrderNumberList({ schoolId }: { schoolId: string | null | undefined }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const orders = useQuery({
    queryKey: ['numbered-orders', schoolId, page, search.trim()],
    queryFn: async ({ signal }): Promise<OrderNumberPage> => {
      const params = new URLSearchParams({
        scope: 'numbered-orders',
        page: String(page),
        search: search.trim(),
      });
      const response = await fetch(`/api/documents/all?${params}`, { cache: 'no-store', signal });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message ?? 'โหลดรายการเลขคำสั่งไม่สำเร็จ');
      return body;
    },
  });

  return (
    <Card variant="outlined">
      <Box sx={{ p: 2.5 }}>
        <TextField
          size="small"
          label="ค้นหาเลขคำสั่ง / เรื่อง"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          slotProps={{ htmlInput: { maxLength: 200 } }}
          sx={{ width: { xs: 1, sm: 340 } }}
        />
      </Box>
      {orders.error ? (
        <Alert
          severity="error"
          action={<Button onClick={() => orders.refetch()}>ลองอีกครั้ง</Button>}
        >
          {orders.error.message}
        </Alert>
      ) : (
        <TableContainer>
          <Table aria-label="รายการเลขคำสั่ง">
            <TableHead>
              <TableRow>
                <TableCell>เลขคำสั่ง</TableCell>
                <TableCell>เรื่อง</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.data?.items.map((order) => (
                <TableRow key={order.id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{order.document_number}</TableCell>
                  <TableCell>
                    <Button
                      component={RouterLink}
                      href={`/admin/documents/all/${encodeURIComponent(order.id)}/preview`}
                      size="small"
                      sx={{ textAlign: 'left' }}
                    >
                      {order.title}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!orders.data?.items.length && (
                <TableRow>
                  <TableCell colSpan={2} align="center" sx={{ py: 6 }}>
                    {orders.isPending
                      ? 'กำลังโหลดรายการ…'
                      : search.trim()
                        ? 'ไม่พบรายการที่ค้นหา'
                        : 'ยังไม่มีเอกสารที่ออกเลขคำสั่ง'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {orders.data && orders.data.total > orders.data.pageSize && (
        <TablePaginationCustom
          page={page}
          rowsPerPage={orders.data.pageSize}
          count={orders.data.total}
          rowsPerPageOptions={[]}
          onPageChange={(_, nextPage) => setPage(nextPage)}
        />
      )}
    </Card>
  );
}

const applyNumberSchema = z.object({
  documentId: z.uuid({ error: 'กรุณาเลือกเอกสารฉบับร่าง' }),
});

function ApplyNumberDialog({
  reservation,
  drafts,
  onClose,
}: {
  reservation: UserDocument;
  drafts: UserDocument[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const methods = useForm({
    resolver: zodResolver(applyNumberSchema),
    defaultValues: { documentId: '' },
  });
  const apply = useMutation({
    mutationFn: ({ documentId }: z.infer<typeof applyNumberSchema>) =>
      applyReservedDocumentNumber(documentId, reservation.id),
    onSuccess: async (document) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['my-document'] }),
      ]);
      toast.success(`ใช้เลขที่จอง ${document.document_number} แล้ว`);
      onClose();
    },
  });

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={apply.isPending ? undefined : onClose}
      aria-labelledby="apply-reserved-number-title"
    >
      <Form methods={methods} onSubmit={methods.handleSubmit((values) => apply.mutate(values))}>
        <DialogTitle id="apply-reserved-number-title">
          ใช้เลขที่จอง {reservation.document_number}
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ pt: 1, display: 'grid', gap: 2 }}>
            {drafts.length ? (
              <Field.Select
                name="documentId"
                label="เอกสารฉบับร่าง"
                required
                disabled={apply.isPending}
              >
                {drafts.map((draft) => (
                  <MenuItem key={draft.id} value={draft.id} sx={{ whiteSpace: 'normal' }}>
                    {draft.title}
                  </MenuItem>
                ))}
              </Field.Select>
            ) : (
              <Alert severity="info">ยังไม่มีฉบับร่างที่ยังไม่ได้ออกเลขหนังสือ</Alert>
            )}
            {apply.error && <Alert severity="error">{apply.error.message}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button type="button" color="inherit" disabled={apply.isPending} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={apply.isPending}
            disabled={!drafts.length}
          >
            ใช้เลขที่จอง
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  );
}
