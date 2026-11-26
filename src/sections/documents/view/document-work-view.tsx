'use client';

import type { FormEvent } from 'react';
import type { DocumentElectronicSignatures } from 'src/lib/document-electronic-signatures';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Card from '@mui/material/Card';
import Tabs from '@mui/material/Tabs';
import Stack from '@mui/material/Stack';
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
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import LinearProgress from '@mui/material/LinearProgress';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';

import { toThaiDigits } from 'src/lib/document-numbering';
import { documentEditorText } from 'src/lib/document-rich-text';
import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';
import { renderDocumentElectronicSignatures } from 'src/lib/document-electronic-signatures';
import {
  getDocumentDirectiveSteps,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';

import { SignaturePad } from 'src/sections/schedule-approvals/components/signature-pad';

import { useAuthContext } from 'src/auth/hooks';

import {
  listMyDocuments,
  listDocumentSigners,
  listDocumentDirectiveTypes,
} from '../document-actions';

const endpoint = '/api/documents/work';
const resultLabels = {
  done: 'ดำเนินการแล้ว',
  approved: 'อนุมัติ',
  rejected: 'ไม่อนุมัติ',
  returned: 'ส่งกลับให้แก้ไข',
};
type Result = keyof typeof resultLabels;
type WorkTab = 'pending' | 'sent' | 'completed';
type Task = {
  id: string;
  assignee_id: string;
  assignee_name: string;
  role_code: string;
  role_name: string;
  due_date: string | null;
  completed_at: string | null;
  result: Result | null;
  note: string | null;
  document: { title: string; document_number: string | null; reference_number: string | null };
};
type WorkDetail = {
  title: string;
  number?: string;
  body?: string;
  bodyHtml?: string;
  status: string;
  revision: string;
  signatures: DocumentElectronicSignatures;
  signatureSlots: { key: string; index: number }[];
  files: { id: string; name: string }[];
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message ?? 'ดำเนินการไม่สำเร็จ');
  return data;
}

function sendWork(method: 'POST' | 'PATCH', body: object) {
  return requestJson(endpoint, {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

function formatDueDate(date: string | null) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('th-TH-u-nu-thai', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(date));
}

export function DocumentWorkView({ fullWidth = false }: { fullWidth?: boolean }) {
  const { user } = useAuthContext();
  const client = useQueryClient();
  const [tab, setTab] = useState<WorkTab>('pending');
  const [page, setPage] = useState(0);
  const [assigning, setAssigning] = useState(false);
  const [selected, setSelected] = useState<Task | null>(null);
  const scope = ['document-work', user?.school_id, user?.id];
  const list = useQuery({
    queryKey: [...scope, tab, page],
    queryFn: ({ signal }) =>
      requestJson<{ items: Task[]; count: number }>(`${endpoint}?tab=${tab}&page=${page}`, {
        signal,
      }),
  });

  return (
    <Container
      maxWidth={fullWidth ? false : 'lg'}
      disableGutters={fullWidth}
      sx={{ pb: fullWidth ? 0 : 5 }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        justifyContent="space-between"
        alignItems={{ sm: 'center' }}
        sx={{ mb: 3 }}
      >
        <Typography variant="h3" component="h1">
          งานของฉัน
        </Typography>
        <Button variant="contained" onClick={() => setAssigning(true)}>
          มอบหมายงานเอกสาร
        </Button>
      </Stack>
      <Card variant="outlined">
        <Tabs
          value={tab}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="สถานะงานเอกสาร"
          onChange={(_, next: WorkTab) => {
            setTab(next);
            setPage(0);
          }}
          sx={{ px: 2 }}
        >
          <Tab value="pending" label="ต้องทำ" />
          <Tab value="sent" label="รอดำเนินการต่อ" />
          <Tab value="completed" label="เสร็จแล้ว" />
        </Tabs>
        {list.isFetching && <LinearProgress />}
        {list.error && (
          <Alert
            severity="error"
            action={<Button onClick={() => list.refetch()}>ลองอีกครั้ง</Button>}
          >
            {list.error.message}
          </Alert>
        )}
        <TableContainer>
          <Table size="small" aria-label="รายการงานเอกสาร">
            <TableHead>
              <TableRow>
                <TableCell>เรื่อง / เลขที่หนังสือ</TableCell>
                <TableCell>ผู้รับผิดชอบ / หน้าที่</TableCell>
                <TableCell>กำหนดส่ง</TableCell>
                <TableCell align="right">ดำเนินการ</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.data?.items.map((task) => (
                <TableRow key={task.id}>
                  <TableCell component="th" scope="row">
                    <Typography variant="subtitle2">{task.document.title}</Typography>
                    {toThaiDigits(
                      task.document.document_number || task.document.reference_number || ''
                    )}
                  </TableCell>
                  <TableCell>
                    {task.role_name}
                    <Typography variant="body2" color="text.secondary">
                      {task.assignee_name}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {formatDueDate(task.due_date)}
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" onClick={() => setSelected(task)}>
                      {task.result
                        ? resultLabels[task.result]
                        : tab === 'sent'
                          ? 'ดูงาน'
                          : 'เปิดงาน'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!list.isFetching && !list.error && !list.data?.items.length && (
                <TableRow>
                  <TableCell colSpan={4} align="center" sx={{ py: 4 }}>
                    ไม่มีงานในรายการนี้
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={list.data?.count ?? -1}
          page={page}
          rowsPerPage={20}
          rowsPerPageOptions={[]}
          onPageChange={(_, next) => setPage(next)}
          labelDisplayedRows={({ from, to, count }) =>
            count <= 0 ? '–' : `${from}–${to} จาก ${count}`
          }
        />
      </Card>
      {assigning && (
        <AssignmentDialog
          onClose={() => setAssigning(false)}
          onSaved={async () => {
            setTab('sent');
            setPage(0);
            await client.invalidateQueries({ queryKey: scope });
            setAssigning(false);
          }}
        />
      )}
      {selected && (
        <WorkDetailDialog
          task={selected}
          canComplete={selected.assignee_id === user?.id && !selected.completed_at}
          onClose={() => setSelected(null)}
          onSaved={async () => {
            setPage(0);
            await client.invalidateQueries({ queryKey: scope });
            setSelected(null);
          }}
        />
      )}
    </Container>
  );
}

type DialogProps = { onClose: () => void; onSaved: () => Promise<void> };

function AssignmentDialog({ onClose, onSaved }: DialogProps) {
  const { user } = useAuthContext();
  const [documentId, setDocumentId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [role, setRole] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [directiveStep, setDirectiveStep] = useState('');
  const scope = [user?.school_id, user?.id];
  const documents = useQuery({
    queryKey: ['document-work-source', ...scope],
    queryFn: listMyDocuments,
  });
  const people = useQuery({
    queryKey: ['document-work-people', ...scope],
    queryFn: ({ signal }) => listDocumentSigners(signal, { forWork: true }),
  });
  const roles = useQuery({
    queryKey: ['document-work-roles', ...scope],
    queryFn: ({ signal }) =>
      requestJson<{ items: { code: string; name: string }[] }>('/api/documents/signature-roles', {
        signal,
      }),
  });
  const plan = documents.data?.find(({ id }) => id === documentId)?.content?.directivePlan;
  const plannedSteps = getDocumentDirectiveSteps(plan).flatMap((step, index) =>
    getDocumentDirectiveAssigneeIds(step).map((id) => ({
      key: `${step.id}:${id}`,
      label: step.label || `ขั้นที่ ${index + 1}`,
      directiveTypeId: step.directiveTypeId,
      assigneeId: id,
      role: step.role,
    }))
  );
  const directiveTypes = useQuery({
    queryKey: [DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY, user?.school_id, 'options'],
    queryFn: ({ signal }) => listDocumentDirectiveTypes(signal),
    enabled: plannedSteps.length > 0,
  });
  const assign = useMutation({
    mutationFn: () =>
      sendWork('POST', { documentId, assigneeId, role, dueDate: dueDate || undefined }),
    onSuccess: onSaved,
  });
  const optionsError = documents.error || people.error || roles.error;
  const loading = documents.isPending || people.isPending || roles.isPending;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!assign.isPending) assign.mutate();
  }

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={assign.isPending ? undefined : onClose}>
      <Box component="form" onSubmit={submit}>
        <DialogTitle>มอบหมายงานเอกสาร</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {loading && <LinearProgress />}
            {optionsError && (
              <Alert
                severity="error"
                action={
                  <Button
                    onClick={() => {
                      void Promise.all([documents.refetch(), people.refetch(), roles.refetch()]);
                    }}
                  >
                    ลองอีกครั้ง
                  </Button>
                }
              >
                {optionsError.message}
              </Alert>
            )}
            {assign.error && <Alert severity="error">{assign.error.message}</Alert>}
            <TextField
              select
              required
              label="เอกสาร"
              value={documentId}
              onChange={(event) => {
                setDocumentId(event.target.value);
                setDirectiveStep('');
                setAssigneeId('');
                setRole('');
              }}
              disabled={loading || assign.isPending}
            >
              {documents.data
                ?.filter(({ status }) => status !== 'reserved' && status !== 'cancelled')
                .map((doc) => (
                  <MenuItem key={doc.id} value={doc.id}>
                    {doc.title}
                    {doc.document_number ? ` · ${toThaiDigits(doc.document_number)}` : ''}
                  </MenuItem>
                ))}
            </TextField>
            {plannedSteps.length > 0 && (
              <TextField
                select
                label="ขั้นการเกษียนจากเอกสาร"
                value={directiveStep}
                disabled={loading || assign.isPending}
                onChange={(event) => {
                  const step = plannedSteps.find(({ key }) => key === event.target.value);
                  setDirectiveStep(step?.key ?? '');
                  const personId = step?.assigneeId ?? '';
                  setAssigneeId(
                    people.data?.some(({ id }) => id === personId) ? (personId ?? '') : ''
                  );
                  setRole(
                    roles.data?.items.some(({ code }) => code === step?.role)
                      ? (step?.role ?? '')
                      : ''
                  );
                }}
              >
                <MenuItem value="">กำหนดเอง</MenuItem>
                {plannedSteps.map(({ key, label, directiveTypeId, assigneeId: stepAssigneeId }) => {
                  const name = directiveTypes.data?.find(({ id }) => id === directiveTypeId)?.name;
                  const person = people.data?.find(({ id }) => id === stepAssigneeId);
                  return (
                    <MenuItem key={key} value={key}>
                      {[label, name !== label && name, person?.name || 'ผู้รับผิดชอบเดิม']
                        .filter(Boolean)
                        .join(' · ')}
                    </MenuItem>
                  );
                })}
              </TextField>
            )}
            <TextField
              select
              required
              label="ผู้รับผิดชอบ"
              value={assigneeId}
              onChange={(event) => {
                setAssigneeId(event.target.value);
                setDirectiveStep('');
              }}
              disabled={loading || assign.isPending}
            >
              {people.data?.map((person) => (
                <MenuItem key={person.id} value={person.id}>
                  {person.name}
                  {person.position ? ` · ${person.position}` : ''}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              required
              label="หน้าที่"
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setDirectiveStep('');
              }}
              disabled={loading || assign.isPending}
            >
              {roles.data?.items.map((item) => (
                <MenuItem key={item.code} value={item.code}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              type="date"
              label="กำหนดส่ง"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              disabled={assign.isPending}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={assign.isPending}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={assign.isPending}
            disabled={!documentId || !assigneeId || !role || Boolean(optionsError)}
          >
            ส่งมอบหมาย
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function WorkDetailDialog({
  task,
  canComplete,
  onClose,
  onSaved,
}: DialogProps & {
  task: Task;
  canComplete: boolean;
}) {
  const { user } = useAuthContext();
  const [note, setNote] = useState('');
  const client = useQueryClient();
  const [drawSignature, setDrawSignature] = useState(false);
  const [signatureImage, setSignatureImage] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const isSignatory = task.role_code === 'SIGNATORY';
  const isApprover = task.role_code === 'APPROVER';
  const [result, setResult] = useState<Result>(isApprover ? 'approved' : 'done');
  const detailUrl = `${endpoint}?id=${task.id}`;
  const detail = useQuery({
    queryKey: ['document-work-detail', user?.school_id, user?.id, task.id],
    queryFn: ({ signal }) => requestJson<WorkDetail>(detailUrl, { signal }),
  });
  const complete = useMutation({
    mutationFn: () => sendWork('PATCH', { id: task.id, result, note }),
    onSuccess: onSaved,
  });
  const slots = detail.data?.signatureSlots ?? [];
  const activeSlot = slots.find(({ key }) => key === selectedSlot)?.key ?? slots[0]?.key;
  const sign = useMutation({
    mutationFn: () =>
      requestJson<{ completed: boolean }>(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: task.id,
          result: 'done',
          note: '',
          signature: { slot: activeSlot, revision: detail.data?.revision, image: signatureImage },
        }),
      }),
    onSuccess: async ({ completed }) => {
      setDrawSignature(false);
      setSignatureImage('');
      setSelectedSlot('');
      await client.invalidateQueries({ queryKey: ['my-document'] });
      if (completed) await onSaved();
      else await detail.refetch();
    },
  });
  const pending = complete.isPending || sign.isPending;
  const html = detail.data?.bodyHtml
    ? renderDocumentElectronicSignatures(
        documentEditorText(detail.data.bodyHtml, 'html'),
        detail.data.signatures
      )
    : documentEditorText(detail.data?.body ?? '');

  return (
    <Dialog open fullWidth maxWidth="md" onClose={pending ? undefined : onClose}>
      <DialogTitle>{task.document.title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="subtitle2">
            {task.role_name} · {task.assignee_name}
          </Typography>
          {detail.data?.number && (
            <Typography>เลขที่ {toThaiDigits(detail.data.number)}</Typography>
          )}
          {detail.isFetching && <LinearProgress />}
          {detail.error && (
            <Alert
              severity="error"
              action={<Button onClick={() => detail.refetch()}>ลองอีกครั้ง</Button>}
            >
              {detail.error.message}
            </Alert>
          )}
          {html && (
            <Box sx={{ overflowWrap: 'anywhere' }} dangerouslySetInnerHTML={{ __html: html }} />
          )}
          {detail.data?.files.map((file) => (
            <Button
              key={file.id}
              href={`${detailUrl}&attachment=${encodeURIComponent(file.id)}`}
              sx={{ alignSelf: 'flex-start' }}
            >
              {file.name}
            </Button>
          ))}
          {task.result && <Typography>{resultLabels[task.result]}</Typography>}
          {task.note && <Typography sx={{ whiteSpace: 'pre-wrap' }}>{task.note}</Typography>}
          {canComplete && !isSignatory && (
            <>
              {isApprover && (
                <TextField
                  select
                  label="ผลการพิจารณา"
                  value={result}
                  onChange={(event) => setResult(event.target.value as Result)}
                  disabled={complete.isPending}
                >
                  <MenuItem value="approved">อนุมัติ</MenuItem>
                  <MenuItem value="rejected">ไม่อนุมัติ</MenuItem>
                  <MenuItem value="returned">ส่งกลับให้แก้ไข</MenuItem>
                </TextField>
              )}
              <TextField
                multiline
                minRows={2}
                label={task.role_code === 'ENDORSER' ? 'ความเห็น' : 'หมายเหตุ'}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={complete.isPending}
                slotProps={{ htmlInput: { maxLength: 2000 } }}
              />
            </>
          )}
          {canComplete && isSignatory && detail.data && !slots.length && (
            <Alert severity="info">
              {detail.data.status !== 'submitted'
                ? 'รอให้เจ้าของส่งเอกสารดำเนินการก่อนลงนาม'
                : 'ไม่มีบล็อกที่รอลงนามสำหรับบัญชีของคุณ'}
            </Alert>
          )}
          {drawSignature && activeSlot && (
            <>
              {slots.length > 1 && (
                <TextField
                  select
                  label="บล็อกที่ต้องการลงนาม"
                  value={activeSlot}
                  disabled={pending}
                  onChange={(event) => setSelectedSlot(event.target.value)}
                >
                  {slots.map(({ key, index }) => (
                    <MenuItem key={key} value={key}>
                      บล็อกในย่อหน้าที่ {index + 1}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <SignaturePad
                value={signatureImage}
                onChange={setSignatureImage}
                disabled={pending}
              />
            </>
          )}
          {sign.error && (
            <Alert
              severity="error"
              action={<Button onClick={() => detail.refetch()}>โหลดเอกสารใหม่</Button>}
            >
              {sign.error.message}
            </Alert>
          )}
          {complete.error && <Alert severity="error">{complete.error.message}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>
          ปิด
        </Button>
        {canComplete && isSignatory && activeSlot && (
          <Button
            variant="contained"
            loading={sign.isPending}
            disabled={!detail.data || Boolean(detail.error) || (drawSignature && !signatureImage)}
            onClick={() => (drawSignature ? sign.mutate() : setDrawSignature(true))}
          >
            {drawSignature ? 'ยืนยันลงนาม' : 'ลงนาม'}
          </Button>
        )}
        {canComplete && !isSignatory && (
          <Button
            variant="contained"
            loading={complete.isPending}
            disabled={!detail.data || !!detail.error}
            onClick={() => complete.mutate()}
          >
            {task.role_code === 'ACKNOWLEDGER' ? 'ยืนยันรับทราบ' : 'บันทึกผลดำเนินการ'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
