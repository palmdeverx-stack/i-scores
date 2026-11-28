'use client';

import type { FormEvent, PointerEvent } from 'react';
import type { VirtualElement } from '@popperjs/core';
import type { DocumentContent } from '../document-content';
import type { UserDocument, UserDocumentStatus } from '../document-actions';
import type { DocumentDirectiveStep } from 'src/lib/document-directive-plan';
import type { DocumentDirectiveCardHandle } from '../components/document-directive-card';
import type {
  DirectiveLineFormat,
  DirectiveTextFormatting,
} from 'src/lib/document-directive-block';

import dynamic from 'next/dynamic';
import { useRef, useMemo, useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Chip from '@mui/material/Chip';
import Menu from '@mui/material/Menu';
import Card from '@mui/material/Card';
import Tabs from '@mui/material/Tabs';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Popper from '@mui/material/Popper';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import ToggleButton from '@mui/material/ToggleButton';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import ListItemButton from '@mui/material/ListItemButton';
import LinearProgress from '@mui/material/LinearProgress';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { toThaiDigits } from 'src/lib/document-numbering';
import { readDocumentImageSource } from 'src/lib/document-image';
import { applyIssuedNumberToHtml } from 'src/lib/document-number-field';
import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';
import { readElectronicSignatureImage } from 'src/lib/document-electronic-signatures';
import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';
import {
  DEFAULT_DOCUMENT_FONT_SIZE,
  DEFAULT_DOCUMENT_FONT_FAMILY,
} from 'src/lib/document-text-format';
import {
  getDocumentDirectiveSteps,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';
import {
  isDocumentLink,
  readDirectiveLine,
  DIRECTIVE_LINE_ATTRIBUTE,
  documentDirectiveBlockHtml,
  appendDocumentDirectiveBlocks,
} from 'src/lib/document-directive-block';
import {
  readDocumentSignatureDate,
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_DATE_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';

import { toast } from 'src/components/snackbar';
import { editorClasses } from 'src/components/editor/classes';
import { getFileIcon } from 'src/components/file-thumbnail/utils';
import { RemixIcon, RiArrowLeftLine } from 'src/components/remix-icon';
import { LinkControls } from 'src/components/editor/components/link-block';
import { toolbarIcons } from 'src/components/editor/components/toolbar-icons';
import { DocumentColorPalette } from 'src/components/editor/components/document-text-colors';
import { BubbleToolbarSurface } from 'src/components/editor/components/bubble-toolbar-surface';
import { TextAlignmentButtons } from 'src/components/editor/components/text-alignment-controls';
import { DocumentFontSizeControl } from 'src/components/editor/components/document-font-size-select';
import { DocumentFontMenuControl } from 'src/components/editor/components/document-font-menu-control';
import {
  BubbleMarkButtons,
  BubbleClearButton,
  BubbleTransformButtons,
} from 'src/components/editor/components/bubble-text-buttons';

import { getSchool } from 'src/sections/school/school-actions';
import { SignaturePad } from 'src/sections/schedule-approvals/components/signature-pad';
import { listDocumentSignatureRoleOptions } from 'src/sections/document-master/document-signature-role-actions';

import { useAuthContext } from 'src/auth/hooks';

import { getSchoolDocumentTemplate } from '../document-catalog';
import { useDocumentWorkCounts } from '../use-document-work-counts';
import { DocumentWorkflowCard } from '../components/document-workflow-card';
import { DocumentDirectiveCard } from '../components/document-directive-card';
import { DocumentPerson, documentPersonCardSx } from '../components/document-person';
import {
  DocumentListCard,
  documentCardMenuButtonSx,
} from '../components/document-list-card';
import {
  listMyDocuments,
  assignDocumentWork,
  listDocumentSigners,
  listDocumentDirectiveTypes,
} from '../document-actions';

const DocumentCanvas = dynamic(() => import('src/components/editor').then(({ Editor }) => Editor), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมเอกสาร…</Typography>,
});

const DocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: () => <Typography role="status">กำลังเตรียมพรีวิวเอกสาร…</Typography>,
});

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
  assignee_id: string | null;
  assignee_name: string;
  role_code: string;
  role_name: string;
  due_date: string | null;
  completed_at: string | null;
  result: Result | null;
  note: string | null;
  document: {
    title: string;
    purpose: string | null;
    status: UserDocumentStatus;
    template_slug: string;
    updated_at: string;
    document_number: string | null;
    reference_number: string | null;
    author: {
      first_name: string | null;
      last_name: string | null;
      avatar_url: string | null;
    } | null;
  };
};
function WorkDocumentNumber({ document }: { document: Task['document'] }) {
  const number = document.document_number?.trim() || document.reference_number?.trim();
  return (
    <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
      {number ? `เลขที่หนังสือ ${toThaiDigits(number)}` : 'ยังไม่มีเลขที่หนังสือ'}
    </Typography>
  );
}

function WorkStatusChip({ task, tab }: { task: Task; tab: WorkTab }) {
  if (task.completed_at) {
    const label = task.role_code === 'SIGNATORY' && task.result === 'done'
      ? 'ลงนามแล้ว'
      : task.result ? resultLabels[task.result] : 'เสร็จแล้ว';
    const color = task.result === 'rejected' ? 'error' : task.result === 'returned' ? 'warning' : 'success';
    return <Chip size="small" variant="soft" color={color} label={label} />;
  }

  const label = tab === 'sent'
    ? 'รอผู้รับดำเนินการ'
    : task.role_code === 'SIGNATORY' ? 'รอลงนาม' : 'รอดำเนินการ';
  return <Chip size="small" variant="soft" color={tab === 'sent' ? 'info' : 'warning'} label={label} />;
}

type WorkDetail = {
  documentId: string;
  createdAt: string;
  submittedAt: string | null;
  author: Task['document']['author'];
  canManageWork: boolean;
  forwardedFrom: { assignee_name: string; note: string | null } | null;
  task: Pick<Task, 'role_code' | 'role_name' | 'assignee_name' | 'result' | 'note'>;
  title: string;
  number?: string;
  content: DocumentContent | null;
  templateSlug: string;
  purpose: string | null;
  status: UserDocumentStatus;
  revision: string;
  canComplete: boolean;
  signatureSlots: { key: string; index: number }[];
  files: { id: string; name: string }[];
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message ?? 'ดำเนินการไม่สำเร็จ');
  return data;
}

function sendWork(method: 'PATCH', body: object) {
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

const updatedAtFormat = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});

export function DocumentWorkView({
  fullWidth = false,
  allowGrid = false,
  receivedOnly = false,
}: {
  fullWidth?: boolean;
  allowGrid?: boolean;
  receivedOnly?: boolean;
}) {
  const { user } = useAuthContext();
  const router = useRouter();
  const workPath =
    user?.role === 'school_admin' ? paths.admin.documents.work : paths.teacher.documents.work;
  const openTask = (task: Task) => router.push(`${workPath}/${encodeURIComponent(task.id)}`);
  const client = useQueryClient();
  const [tab, setTab] = useState<WorkTab>('pending');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [page, setPage] = useState(0);
  const [assigning, setAssigning] = useState(false);
  const [cardMenu, setCardMenu] = useState<{ anchor: HTMLElement; task: Task } | null>(null);
  const scope = ['document-work', user?.school_id, user?.id];
  const list = useQuery({
    queryKey: [...scope, tab, page],
    queryFn: ({ signal }) =>
      requestJson<{ items: Task[]; count: number }>(`${endpoint}?tab=${tab}&page=${page}`, {
        signal,
      }),
  });

  const schoolId = user?.school_id;
  const { data: school } = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => getSchool(schoolId),
    enabled: allowGrid && viewMode === 'grid' && Boolean(schoolId),
  });

  const { data: counts } = useDocumentWorkCounts();
  const tabLabel = (key: WorkTab, label: string) => {
    const count = counts?.[key] ?? (key === tab ? list.data?.count : undefined);
    return (
      <Stack component="span" direction="row" spacing={0.75} alignItems="center">
        {label}
        {count !== undefined && (
          <Chip
            component="span"
            size="small"
            variant="soft"
            color={key === tab ? 'primary' : 'default'}
            label={count}
          />
        )}
      </Stack>
    );
  };

  const items = list.data?.items ?? [];
  const empty = !list.isFetching && !list.error && items.length === 0;

  const openTaskButton = (task: Task) => (
    <Button size="small" onClick={() => openTask(task)}>
      {task.completed_at || tab === 'sent' ? 'ดูงาน' : 'เปิดงาน'}
    </Button>
  );

  return (
    <Container
      maxWidth={fullWidth ? false : 'lg'}
      disableGutters={fullWidth}
      sx={{ pb: fullWidth ? 0 : 5 }}
    >
      {!receivedOnly && (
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
      )}
      <Card
        variant="outlined"
        sx={
          viewMode === 'grid' ? { bgcolor: 'transparent', border: 0, boxShadow: 'none' } : undefined
        }
      >
        {receivedOnly ? (
          <Typography component="h2" variant="h6" sx={{ px: 3, py: 2 }}>
            งานเอกสารที่ได้รับ
          </Typography>
        ) : (
          <Tabs
            value={tab}
            variant="scrollable"
            scrollButtons="auto"
            aria-label="สถานะงานเอกสาร"
            onChange={(_, next: WorkTab) => {
              setTab(next);
              setPage(0);
            }}
            sx={{ px: viewMode === 'grid' ? 0 : 2 }}
          >
            <Tab value="pending" label={tabLabel('pending', 'ต้องทำ')} />
            <Tab value="sent" label={tabLabel('sent', 'รอดำเนินการต่อ')} />
            <Tab value="completed" label={tabLabel('completed', 'เสร็จแล้ว')} />
          </Tabs>
        )}

        {allowGrid && (
          <Box
            sx={{
              gap: 2,
              py: 2.5,
              px: viewMode === 'grid' ? 0 : 2.5,
              display: 'flex',
              alignItems: { xs: 'flex-start', sm: 'center' },
              flexDirection: { xs: 'column', sm: 'row' },
              justifyContent: 'space-between',
            }}
          >
            <Box>
              <Typography component="h2" variant="h6">
                รายการงานเอกสาร
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {list.isPending ? 'กำลังโหลด...' : list.data && `${list.data.count} รายการ`}
              </Typography>
            </Box>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={viewMode}
              aria-label="รูปแบบการแสดงงานเอกสาร"
              onChange={(_, mode: 'table' | 'grid' | null) => {
                if (mode) setViewMode(mode);
              }}
            >
              <ToggleButton value="table" sx={{ gap: 0.75, px: 1.25 }}>
                <RemixIcon icon="solar:list-bold" width={18} />
                ตาราง
              </ToggleButton>
              <ToggleButton value="grid" sx={{ gap: 0.75, px: 1.25 }}>
                <RemixIcon icon="solar:widget-bold" width={18} />
                กริด
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        )}
        {viewMode === 'grid' ? (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'minmax(0, 1fr)',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(3, minmax(0, 1fr))',
                lg: 'repeat(4, minmax(0, 1fr))',
              },
              gap: 2,
              pb: 2.5,
            }}
          >
            {items.map((task) => {
              const { author, updated_at: updatedAt, purpose } = task.document;
              const authorName =
                [author?.first_name, author?.last_name].filter(Boolean).join(' ') || 'ผู้จัดทำ';
              return (
                <DocumentListCard
                  key={task.id}
                  title={task.document.title}
                  onOpen={() => openTask(task)}
                  logoUrl={school?.logo_url}
                  badge={<WorkStatusChip task={task} tab={tab} />}
                  footer={
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                      <Avatar
                        src={author?.avatar_url ?? undefined}
                        alt=""
                        sx={{ width: 28, height: 28, fontSize: 12, flexShrink: 0 }}
                      >
                        {authorName.trim().charAt(0)}
                      </Avatar>
                      <Stack sx={{ minWidth: 0 }}>
                        <Typography
                          variant="caption"
                          fontWeight="fontWeightSemiBold"
                          noWrap
                          title={authorName}
                        >
                          {authorName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {updatedAtFormat.format(new Date(updatedAt))}
                        </Typography>
                        {task.due_date && (
                          <Typography variant="caption" color="text.secondary" noWrap>
                            กำหนดส่ง {formatDueDate(task.due_date)}
                          </Typography>
                        )}
                      </Stack>
                    </Stack>
                  }
                  actions={
                    <IconButton
                      size="small"
                      aria-label={`เมนูเพิ่มเติม ${task.document.title}`}
                      aria-haspopup="menu"
                      aria-expanded={cardMenu?.task.id === task.id ? true : undefined}
                      onClick={(event) => setCardMenu({ anchor: event.currentTarget, task })}
                      sx={documentCardMenuButtonSx}
                    >
                      <RemixIcon icon="eva:more-vertical-fill" width={20} />
                    </IconButton>
                  }
                >
                  <WorkDocumentNumber document={task.document} />
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    component="div"
                    sx={{ mt: 0.5 }}
                  >
                    {task.assignee_name} · {task.role_name}
                  </Typography>
                  {purpose && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{
                        mt: 0.5,
                        display: '-webkit-box',
                        WebkitBoxOrient: 'vertical',
                        WebkitLineClamp: 2,
                        overflow: 'hidden',
                      }}
                    >
                      {purpose}
                    </Typography>
                  )}
                </DocumentListCard>
              );
            })}
            {empty && (
              <Typography align="center" sx={{ gridColumn: '1 / -1', py: 2 }}>
                ไม่มีงานในรายการนี้
              </Typography>
            )}
          </Box>
        ) : (
          <TableContainer>
            <Table size="small" aria-label="รายการงานเอกสาร">
              <TableHead>
                <TableRow>
                  <TableCell>เรื่อง / เลขที่หนังสือ</TableCell>
                  <TableCell>ผู้รับผิดชอบ / หน้าที่</TableCell>
                  <TableCell>กำหนดส่ง</TableCell>
                  <TableCell>สถานะงาน</TableCell>
                  <TableCell align="right">ดำเนินการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell component="th" scope="row">
                      <Typography variant="subtitle2">{task.document.title}</Typography>
                      <WorkDocumentNumber document={task.document} />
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
                    <TableCell><WorkStatusChip task={task} tab={tab} /></TableCell>
                    <TableCell align="right">{openTaskButton(task)}</TableCell>
                  </TableRow>
                ))}
                {empty && (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                      ไม่มีงานในรายการนี้
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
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
      <Menu
        anchorEl={cardMenu?.anchor}
        open={Boolean(cardMenu)}
        onClose={() => setCardMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          sx={{ gap: 1 }}
          onClick={() => {
            if (cardMenu) openTask(cardMenu.task);
            setCardMenu(null);
          }}
        >
          <RemixIcon icon="solar:file-check-outline" width={18} aria-hidden />
          {tab === 'pending' ? 'เปิดงาน' : 'ดูงาน'}
        </MenuItem>
      </Menu>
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
      assignDocumentWork({
        documentId,
        assigneeId,
        role,
        dueDate: dueDate || undefined,
      }),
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

type PendingSignature = { slot: string; revision: string; image: string; signedAt: string };

export function DocumentWorkDetailView({ workId }: { workId: string }) {
  const { user } = useAuthContext();
  const [directives, setDirectives] = useState<DocumentDirectiveStep[]>([]);
  const directiveCard = useRef<DocumentDirectiveCardHandle>(null);
  const [directiveBlocks, setDirectiveBlocks] = useState<
    Record<string, Parameters<typeof documentDirectiveBlockHtml>[0]>
  >({});
  const [directiveToolbar, setDirectiveToolbar] = useState<{
    id: string;
    anchor: VirtualElement;
    lines: string[];
  } | null>(null);
  const directiveToolbarRef = useRef<HTMLDivElement>(null);
  const [showDirectivePdf, setShowDirectivePdf] = useState(false);
  const [workflowRequested, setWorkflowRequested] = useState(false);
  const [note, setNote] = useState('');
  const client = useQueryClient();
  const [drawSignature, setDrawSignature] = useState(false);
  const [signatureImage, setSignatureImage] = useState('');
  const [pendingSignature, setPendingSignature] = useState<PendingSignature | null>(null);
  const [selectedSlot, setSelectedSlot] = useState('');
  const workPath =
    user?.role === 'school_admin' ? paths.admin.documents.work : paths.teacher.documents.work;
  const [chosenResult, setResult] = useState<Result>();
  const detailUrl = `${endpoint}?id=${encodeURIComponent(workId)}`;
  const detail = useQuery({
    queryKey: ['document-work-detail', user?.school_id, user?.id, workId],
    queryFn: ({ signal }) => requestJson<WorkDetail>(detailUrl, { signal }),
  });
  const workflowKey = ['document-work-workflow', user?.school_id, user?.id, workId];
  const workflow = useQuery({
    queryKey: workflowKey,
    queryFn: ({ signal }) =>
      requestJson<{ workflow: UserDocument['workflow'] }>(`${detailUrl}&workflow=1`, { signal }),
    enabled: workflowRequested,
  });
  useEffect(() => {
    // Start loading the canvas while the work API checks access and fetches the document.
    void import('src/components/editor').catch(() => {});
  }, []);

  const signatureRoles = useQuery({
    queryKey: [DOCUMENT_SIGNATURE_ROLES_QUERY_KEY, user?.school_id, 'options'],
    queryFn: ({ signal }) => listDocumentSignatureRoleOptions(signal),
    enabled: workflowRequested && Boolean(user?.school_id),
  });
  const task = detail.data?.task;
  const isSignatory = task?.role_code === 'SIGNATORY';
  const isApprover = task?.role_code === 'APPROVER';
  const result = chosenResult ?? (isApprover ? 'approved' : 'done');
  const onSaved = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: workflowKey }),
      client.invalidateQueries({ queryKey: ['document-work', user?.school_id, user?.id] }),
      client.invalidateQueries({ queryKey: ['my-document'] }),
      client.invalidateQueries({ queryKey: ['my-documents'] }),
      client.invalidateQueries({ queryKey: ['outgoing-registration'] }),
      detail.refetch(),
    ]);
  };
  const canComplete = detail.data?.canComplete ?? false;
  const directiveNeedsInsert = directives.some(({ id }) => !directiveBlocks[id]);
  const directiveConfirmation =
    directives.length && !directiveNeedsInsert
      ? {
          revision: detail.data?.revision,
          steps: directives.map((step) => ({
            id: step.id,
            directiveTypeId: step.directiveTypeId,
            assigneeIds: getDocumentDirectiveAssigneeIds(step),
            addressee: step.addressee ?? '',
            details: step.details ?? '',
            signatureImage: step.signatureImage,
            signatureDate: step.signatureDate,
            blockDate: directiveBlocks[step.id]?.blockDate,
            position: directiveBlocks[step.id]?.position,
            alignment: directiveBlocks[step.id]?.alignment,
            fontSize: directiveBlocks[step.id]?.fontSize,
            formatting: directiveBlocks[step.id]?.formatting,
            lineFormats: directiveBlocks[step.id]?.lineFormats,
          })),
        }
      : undefined;
  function clearDirectives() {
    setDirectives([]);
    setDirectiveBlocks({});
    setShowDirectivePdf(false);
  }
  const complete = useMutation({
    mutationFn: () =>
      sendWork('PATCH', { id: workId, result, note, directives: directiveConfirmation }),
    onSuccess: async () => {
      if (directives.length) toast.success('บันทึกการเกษียนและส่งงานแล้ว');
      clearDirectives();
      setNote('');
      setResult(undefined);
      await onSaved();
    },
  });
  const slots = detail.data?.signatureSlots ?? [];
  const activeSlot = slots.find(({ key }) => key === selectedSlot)?.key ?? slots[0]?.key;
  const sign = useMutation({
    mutationFn: ({ slot, revision, image }: PendingSignature) =>
      requestJson<{ completed: boolean }>(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: workId,
          result: 'done',
          note: '',
          signature: { slot, revision, image },
          directives: slots.length === 1 ? directiveConfirmation : undefined,
        }),
      }),
    onSuccess: async ({ completed }) => {
      toast.success(
        completed && directives.length ? 'ลงนามสำเร็จและส่งงานแล้ว' : 'บันทึกลายเซ็นสำเร็จ'
      );
      closeSignature();
      setPendingSignature(null);
      await client.invalidateQueries({ queryKey: ['my-document'] });
      if (completed) {
        clearDirectives();
        await onSaved();
      } else await detail.refetch();
    },
    onError: (error) => {
      toast.error(`ลงนามไม่สำเร็จ — ${error.message}`);
    },
  });
  function closeSignature() {
    setDrawSignature(false);
    setSignatureImage('');
    setSelectedSlot('');
  }
  const pending = complete.isPending || sign.isPending;
  const preview = detail.data;
  const previewContent = useMemo(() => {
    const content = preview?.content;
    if (!content) return content;
    const issuedNumber = preview?.number;
    const bodyHtml = content.bodyHtml === undefined || !issuedNumber
      ? content.bodyHtml
      : applyIssuedNumberToHtml(content.bodyHtml, issuedNumber);
    if (bodyHtml === content.bodyHtml && !directives.length && !pendingSignature) return content;
    const blocks = directives.flatMap(({ id }) =>
      directiveBlocks[id] ? [documentDirectiveBlockHtml(directiveBlocks[id])] : []
    );
    return {
      ...content,
      bodyHtml: blocks.length ? appendDocumentDirectiveBlocks({ ...content, bodyHtml }, blocks) : bodyHtml,
      ...(pendingSignature && {
        electronicSignatures: {
          ...content.electronicSignatures,
          [pendingSignature.slot]: {
            image: pendingSignature.image,
            signedAt: pendingSignature.signedAt,
          },
        },
      }),
    };
  }, [preview?.content, preview?.number, pendingSignature, directives, directiveBlocks]);
  const canArrangeDirectives = preview?.canManageWork ?? false;
  const activeDirective = directiveToolbar ? directiveBlocks[directiveToolbar.id] : undefined;
  const activeLineFormat =
    activeDirective && directiveToolbar
      ? (activeDirective.lineFormats?.[directiveToolbar.lines[0]] ?? activeDirective)
      : undefined;

  function openDirectiveToolbar(event: PointerEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof Element) || target.closest('button')) return;
    const block = target.closest(`p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}]`);
    const id = block?.getAttribute(DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE);
    if (!block || !id || !directiveBlocks[id]) {
      setDirectiveToolbar(null);
      return;
    }

    const selection = block.ownerDocument.getSelection();
    const range = selection && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    const lineSelector = `span[${DIRECTIVE_LINE_ATTRIBUTE}]`;
    const selectionRange = range && block.contains(range.commonAncestorContainer) ? range : null;
    const clickedLine = target.closest(lineSelector);
    const selectedLines = selectionRange
      ? Array.from(block.querySelectorAll(lineSelector)).filter((line) =>
          selectionRange.intersectsNode(line)
        )
      : clickedLine
        ? [clickedLine]
        : [];
    const lines = [
      ...new Set(
        selectedLines.flatMap((line) => {
          const key = readDirectiveLine(line.getAttribute(DIRECTIVE_LINE_ATTRIBUTE));
          return key ? [key] : [];
        })
      ),
    ];
    if (!lines.length) {
      setDirectiveToolbar(null);
      return;
    }
    const bounds =
      selectionRange?.getBoundingClientRect() ?? selectedLines[0].getBoundingClientRect();
    const viewport = block.closest(`.${editorClasses.content.root}`) ?? event.currentTarget;
    const origin = viewport.getBoundingClientRect();
    const left = bounds.left - origin.left + viewport.scrollLeft;
    const top = bounds.top - origin.top + viewport.scrollTop;
    setDirectiveToolbar({
      id,
      lines,
      anchor: {
        contextElement: viewport,
        getBoundingClientRect: () => {
          const current = viewport.getBoundingClientRect();
          return new DOMRect(
            current.left + left - viewport.scrollLeft,
            current.top + top - viewport.scrollTop,
            bounds.width,
            bounds.height
          );
        },
      },
    });
  }

  function formatDirective(update: (previous: DirectiveLineFormat) => DirectiveLineFormat) {
    if (!directiveToolbar || pending) return;
    const { id, lines } = directiveToolbar;
    setDirectiveBlocks((current) => {
      const block = current[id];
      if (!block) return current;
      const lineFormats = { ...block.lineFormats };
      for (const line of lines) {
        lineFormats[line] = update(
          lineFormats[line] ?? {
            alignment: block.alignment,
            fontSize: block.fontSize,
            formatting: block.formatting,
          }
        );
      }
      return { ...current, [id]: { ...block, lineFormats } };
    });
  }

  function formatDirectiveText(formatting: DirectiveTextFormatting) {
    formatDirective((previous) => ({
      ...previous,
      formatting: { ...previous.formatting, ...formatting },
    }));
  }

  function updateDirectiveLayout(html: string) {
    const nodes = new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelectorAll(`p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}]`);
    const byId = new Map(
      Array.from(nodes, (node) => [node.getAttribute(DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE), node])
    );

    setDirectiveBlocks((current) => {
      const updated = { ...current };
      let changed = false;
      for (const [id, block] of Object.entries(current)) {
        const node = byId.get(id);
        if (!node) {
          delete updated[id];
          changed = true;
          continue;
        }
        const rawPosition = node.getAttribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE);
        const position = readDocumentSignaturePosition(rawPosition)
          ? (rawPosition ?? undefined)
          : undefined;
        const blockDate = readDocumentSignatureDate(
          node.getAttribute(DOCUMENT_SIGNATURE_DATE_ATTRIBUTE)
        );
        if (position === block.position && blockDate === block.blockDate) continue;
        updated[id] = { ...block, position, blockDate };
        changed = true;
      }
      return changed ? updated : current;
    });
  }
  const validSignature =
    readElectronicSignatureImage(signatureImage) && readDocumentImageSource(signatureImage);
  const signatureNeedsReview =
    pendingSignature !== null &&
    (pendingSignature.revision !== preview?.revision ||
      !slots.some(({ key }) => key === pendingSignature.slot));
  const template = getSchoolDocumentTemplate(preview?.templateSlug ?? '') ?? undefined;
  const authorName = [preview?.author?.first_name, preview?.author?.last_name]
    .filter(Boolean)
    .join(' ');
  const signers = preview?.content?.signers?.filter(({ name }) => name.trim()) ?? [];

  return (
    <Container maxWidth={false} disableGutters sx={{ pb: 4 }}>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        alignItems={{ xs: 'stretch', md: 'flex-start' }}
        justifyContent="space-between"
        sx={{
          mb: 2.5,
          ...(user?.role === 'teacher' && {
            position: 'sticky',
            top: 0,
            zIndex: 2,
            py: 1,
            bgcolor: 'background.default',
          }),
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
          <IconButton component={RouterLink} href={workPath} aria-label="กลับไปงานของฉัน">
            <RiArrowLeftLine size={22} aria-hidden />
          </IconButton>
          <Typography variant="h3" component="h1" sx={{ overflowWrap: 'anywhere' }}>
            {detail.data?.title ?? 'รายละเอียดงานเอกสาร'}
          </Typography>
        </Stack>
        <Stack
          direction="row"
          justifyContent="flex-end"
          spacing={1.5}
          useFlexGap
          sx={{ flexWrap: 'wrap', flexShrink: 0 }}
        >
          {canArrangeDirectives && previewContent && (
            <Button variant="outlined" onClick={() => setShowDirectivePdf((current) => !current)}>
              {showDirectivePdf ? 'จัดวางบล็อกเกษียน' : 'พรีวิวเอกสาร'}
            </Button>
          )}
          {pendingSignature ? (
            <>
              <Button
                disabled={sign.isPending}
                onClick={() => {
                  sign.reset();
                  setPendingSignature(null);
                }}
              >
                ยกเลิกลายเซ็น
              </Button>
              <Button
                variant="contained"
                loading={sign.isPending}
                disabled={
                  !canComplete ||
                  signatureNeedsReview ||
                  (slots.length === 1 && directiveNeedsInsert) ||
                  detail.isFetching ||
                  Boolean(detail.error)
                }
                onClick={() => sign.mutate(pendingSignature)}
              >
                ยืนยันลงนาม
              </Button>
            </>
          ) : (
            canComplete &&
            isSignatory &&
            activeSlot && (
              <Button
                variant="contained"
                aria-haspopup="dialog"
                disabled={pending || Boolean(detail.error)}
                onClick={() => {
                  sign.reset();
                  setDrawSignature(true);
                }}
              >
                เซ็นเอกสาร
              </Button>
            )
          )}
          {canComplete && !isSignatory && (
            <Button
              variant="contained"
              loading={complete.isPending}
              disabled={!detail.data || detail.isFetching || !!detail.error || directiveNeedsInsert}
              onClick={() => complete.mutate()}
            >
              {directiveConfirmation
                ? 'ยืนยันเอกสาร'
                : task?.role_code === 'WORKFLOW_NUMBER'
                  ? 'ยืนยันออกเลขหนังสือ'
                  : ['ACKNOWLEDGER', 'WORKFLOW_NOTICE'].includes(task?.role_code ?? '')
                    ? 'ยืนยันรับทราบ'
                    : 'บันทึกผลดำเนินการ'}
            </Button>
          )}
        </Stack>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(280px, 320px)' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        <Card variant="outlined">
          <Box sx={{ p: { xs: 2, md: 3 } }}>
            <Stack spacing={2}>
              {detail.isPending && (
                <LinearProgress aria-label="กำลังโหลดเอกสาร" />
              )}
              {preview && previewContent ? (
                <>
                  {canArrangeDirectives && !showDirectivePdf ? (
                    <ClickAwayListener onClickAway={() => setDirectiveToolbar(null)}>
                      <Box
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setDirectiveToolbar(null);
                        }}
                      >
                        {activeLineFormat && directiveToolbar && !pending && (
                          <Popper
                            open
                            anchorEl={directiveToolbar.anchor}
                            placement="top"
                            modifiers={[{ name: 'offset', options: { offset: [0, 8] } }]}
                            sx={{ zIndex: 5 }}
                          >
                            <BubbleToolbarSurface
                              ref={directiveToolbarRef}
                              role="toolbar"
                              aria-label="จัดรูปแบบบล็อกเกษียน"
                            >
                              <DocumentFontMenuControl
                                family={
                                  activeLineFormat.formatting?.fontFamily ??
                                  DEFAULT_DOCUMENT_FONT_FAMILY
                                }
                                weight={
                                  activeLineFormat.formatting?.bold
                                    ? 700
                                    : (activeLineFormat.formatting?.fontWeight ?? 400)
                                }
                                onChange={(fontFamily, fontWeight) =>
                                  formatDirectiveText({ fontFamily, fontWeight, bold: false })
                                }
                                container={() => directiveToolbarRef.current}
                              />
                              <DocumentFontSizeControl
                                fontSizePx={activeLineFormat.fontSize ?? DEFAULT_DOCUMENT_FONT_SIZE}
                                onChange={(fontSize) =>
                                  formatDirective((previous) => ({ ...previous, fontSize }))
                                }
                                container={() => directiveToolbarRef.current}
                              />
                              <BubbleMarkButtons
                                isActive={(mark) => Boolean(activeLineFormat.formatting?.[mark])}
                                onToggle={(mark) =>
                                  formatDirectiveText({
                                    [mark]: !activeLineFormat.formatting?.[mark],
                                  })
                                }
                              />
                              <Divider
                                orientation="vertical"
                                flexItem
                                sx={{ height: 16, my: 'auto' }}
                              />
                              <TextAlignmentButtons
                                isAlign={(alignment) =>
                                  alignment === (activeLineFormat.alignment ?? 'center')
                                }
                                onAlign={(alignment) =>
                                  formatDirective((previous) => ({ ...previous, alignment }))
                                }
                              />
                              <DocumentColorPalette
                                value={activeLineFormat.formatting?.color ?? ''}
                                onChange={(color) => formatDirectiveText({ color })}
                                container={() => directiveToolbarRef.current}
                              />
                              <DocumentColorPalette
                                highlight
                                value={activeLineFormat.formatting?.backgroundColor ?? ''}
                                onChange={(backgroundColor) =>
                                  formatDirectiveText({ backgroundColor })
                                }
                                container={() => directiveToolbarRef.current}
                              />
                              <LinkControls
                                active={Boolean(activeLineFormat.formatting?.link)}
                                linkIcon={toolbarIcons.link}
                                unlinkIcon={toolbarIcons.unlink}
                                getUrl={() => activeLineFormat.formatting?.link ?? ''}
                                isValidUrl={(url) => isDocumentLink(url.trim())}
                                onApply={(url) => formatDirectiveText({ link: url.trim() })}
                                onRemove={() => formatDirectiveText({ link: undefined })}
                                container={() => directiveToolbarRef.current}
                              />
                              <BubbleTransformButtons
                                isActive={(value) =>
                                  activeLineFormat.formatting?.transform === value
                                }
                                onToggle={(value) =>
                                  formatDirectiveText({
                                    transform:
                                      activeLineFormat.formatting?.transform === value
                                        ? undefined
                                        : value,
                                  })
                                }
                              />
                              <Divider
                                orientation="vertical"
                                flexItem
                                sx={{ height: 16, my: 'auto' }}
                              />
                              <BubbleClearButton
                                onClear={() =>
                                  formatDirective(() => ({
                                    alignment: undefined,
                                    fontSize: undefined,
                                    formatting: undefined,
                                  }))
                                }
                              />
                            </BubbleToolbarSurface>
                          </Popper>
                        )}
                        <Box onPointerUp={openDirectiveToolbar}>
                          <DocumentCanvas
                            documentFormat
                            hideDocumentRulers
                            editable={false}
                            value={
                              previewContent.bodyHtml ??
                              appendDocumentDirectiveBlocks(previewContent, [])
                            }
                            documentSignatures={previewContent.electronicSignatures}
                            onEditDirective={(id) => directiveCard.current?.edit(id)}
                            canEditDirective={(id) => !pending && Boolean(directiveBlocks[id])}
                            changeDelay={0}
                            onChange={updateDirectiveLayout}
                            documentPage={{
                              landscape: previewContent.pageOrientation
                                ? previewContent.pageOrientation === 'landscape'
                                : template?.paper === 'A4 แนวนอน',
                              size: previewContent.pageSize,
                              color: previewContent.pageColor,
                              margin: previewContent.pageMargin ?? 'template',
                              header: previewContent.pageHeader,
                              footer: previewContent.pageFooter,
                              verticalMargins: previewContent.pageVerticalMargins ?? undefined,
                              horizontalMargins: previewContent.pageHorizontalMargins ?? undefined,
                              onPageSetup: () => {},
                              onHorizontalMarginsChange: () => {},
                              onPreview: () => setShowDirectivePdf(true),
                            }}
                          />
                        </Box>
                      </Box>
                    </ClickAwayListener>
                  ) : (
                    <DocumentPreview
                      hidePageLabels
                      content={previewContent}
                      template={template}
                      title={preview.title}
                    />
                  )}
                </>
              ) : (
                preview && (
                  <Alert severity="info">
                    {preview.purpose || 'เอกสารฉบับนี้ยังไม่มีเนื้อหาสำหรับพรีวิว'}
                  </Alert>
                )
              )}
              {canComplete && isSignatory && detail.data && !slots.length && (
                <Alert severity="info">
                  {detail.data.status !== 'submitted'
                    ? 'รอให้เจ้าของส่งเอกสารดำเนินการก่อนลงนาม'
                    : 'ไม่มีบล็อกที่รอลงนามสำหรับบัญชีของคุณ'}
                </Alert>
              )}
              {complete.error && <Alert severity="error">{complete.error.message}</Alert>}
            </Stack>
          </Box>
        </Card>
        <Stack component="aside" spacing={2} aria-label="จัดการเอกสาร" sx={{ minWidth: 0 }}>
          <Card variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1.5}>
              <Typography component="h2" variant="subtitle1">
                รายละเอียดอื่น ๆ
              </Typography>
              {detail.data?.number && (
                <Typography>เลขที่ {toThaiDigits(detail.data.number)}</Typography>
              )}
              {preview?.forwardedFrom && (
                <Box
                  sx={{
                    p: 1.25,
                    bgcolor: 'background.neutral',
                    borderRadius: 1,
                    overflowWrap: 'anywhere',
                  }}
                >
                  <Typography variant="caption" color="text.secondary">
                    ส่งต่อจาก {preview.forwardedFrom.assignee_name}
                  </Typography>
                  {preview.forwardedFrom.note && (
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                      {preview.forwardedFrom.note}
                    </Typography>
                  )}
                </Box>
              )}
              {task?.result && <Typography>{resultLabels[task.result]}</Typography>}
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
                    label="หมายเหตุประกอบผลดำเนินการ"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    disabled={complete.isPending}
                    slotProps={{ htmlInput: { maxLength: 2000 } }}
                  />
                </>
              )}
              <Divider />
              <Typography component="h3" variant="subtitle2">
                เอกสารแนบ
              </Typography>
              {preview?.files.length ? (
                <Stack spacing={0.75}>
                  {preview.files.map((file) => (
                    <ListItemButton
                      key={file.id}
                      component="a"
                      href={`${detailUrl}&attachment=${encodeURIComponent(file.id)}`}
                      sx={{
                        gap: 1,
                        py: 0.75,
                        px: 1,
                        borderRadius: 1,
                        bgcolor: 'background.neutral',
                      }}
                    >
                      <Box
                        component="img"
                        src={getFileIcon(file.name)}
                        alt=""
                        sx={{ width: 22, height: 22, flexShrink: 0 }}
                      />
                      <Typography
                        variant="body2"
                        sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
                      >
                        {file.name}
                      </Typography>
                      <RemixIcon icon="solar:download-minimalistic-bold" width={18} aria-hidden />
                    </ListItemButton>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  ยังไม่มีไฟล์แนบ
                </Typography>
              )}
            </Stack>
          </Card>
          {preview && (
            <>
              <Card variant="outlined" sx={{ p: 2 }}>
                <Stack spacing={1.5}>
                  <Typography component="h2" variant="subtitle1">
                    การลงนาม
                  </Typography>
                  <Box sx={documentPersonCardSx}>
                    <DocumentPerson
                      name={authorName || '—'}
                      description="ผู้จัดทำหนังสือ"
                      avatarUrl={preview.author?.avatar_url}
                    />
                  </Box>
                  <Typography component="h3" variant="subtitle2">
                    ผู้ลงนาม
                  </Typography>
                  {signers.map((signer, index) => (
                    <Box
                      key={`${signer.personId ?? signer.name}-${index}`}
                      sx={documentPersonCardSx}
                    >
                      <DocumentPerson
                        name={signer.name}
                        description={[signer.position, 'ผู้ลงนาม'].filter(Boolean).join(' · ')}
                        avatarUrl={
                          signer.personId === user?.id
                            ? (user?.avatar_url ?? user?.photoURL)
                            : undefined
                        }
                      />
                    </Box>
                  ))}
                  {!signers.length && (
                    <Typography variant="body2" color="text.secondary">
                      ยังไม่มีผู้ลงนาม
                    </Typography>
                  )}
                </Stack>
              </Card>
              {preview.canManageWork && preview.content && user?.school_id && (
                <DocumentDirectiveCard
                  ref={directiveCard}
                  schoolId={user.school_id}
                  authorName={task?.assignee_name ?? ''}
                  compact
                  disabled={pending}
                  steps={directives}
                  insertedIds={Object.keys(directiveBlocks)}
                  onChange={setDirectives}
                  onInsert={(block) => {
                    setDirectiveBlocks((current) => ({
                      ...current,
                      [block.id]: {
                        ...block,
                        position: current[block.id]?.position,
                        blockDate: current[block.id]?.blockDate,
                        alignment: current[block.id]?.alignment,
                        fontSize: current[block.id]?.fontSize,
                        formatting: current[block.id]?.formatting,
                        lineFormats: current[block.id]?.lineFormats,
                      },
                    }));
                    return true;
                  }}
                  onRemoveBlock={(id) => {
                    setDirectiveBlocks((current) =>
                      Object.fromEntries(Object.entries(current).filter(([key]) => key !== id))
                    );
                    return true;
                  }}
                />
              )}
              <DocumentWorkflowCard
                onOpen={() => {
                  if (workflowRequested) void workflow.refetch();
                  setWorkflowRequested(true);
                }}
                loading={workflow.isPending}
                roles={signatureRoles.data}
                authorName={authorName || '—'}
                authorAvatarUrl={preview.author?.avatar_url}
                document={{
                  title: preview.title,
                  status: preview.status,
                  created_at: preview.createdAt,
                  submitted_at: preview.submittedAt,
                  document_number: preview.number ?? null,
                  content: preview.content,
                  workflow: workflow.data?.workflow ?? null,
                }}
              />
              {directiveNeedsInsert && (
                <Alert severity="warning">
                  กรุณาแทรกการเกษียนทุกขั้นลงในหนังสือก่อนยืนยันเอกสาร
                </Alert>
              )}
            </>
          )}
        </Stack>
      </Box>
      <Dialog
        open={drawSignature}
        onClose={sign.isPending ? undefined : closeSignature}
        aria-labelledby="work-signature-title"
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle id="work-signature-title">ลงนามเอกสาร</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            {task && (
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar src={user?.avatar_url ?? user?.photoURL} alt="">
                  {task.assignee_name.trim().charAt(0)}
                </Avatar>
                <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <Typography variant="subtitle2">{task.assignee_name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {task.role_name}
                  </Typography>
                </Box>
              </Stack>
            )}
            {slots.length > 1 && (
              <TextField
                select
                label="บล็อกที่ต้องการลงนาม"
                value={activeSlot ?? ''}
                disabled={sign.isPending}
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
              disabled={sign.isPending}
              showInkControls
            />
            {signatureImage && !validSignature && (
              <Alert severity="warning">บันทึกลายเซ็นนี้ไม่ได้ กรุณาล้างแล้วลองวาดใหม่</Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeSignature} disabled={sign.isPending}>
            ยกเลิก
          </Button>
          <Button
            variant="contained"
            disabled={
              !canComplete ||
              !activeSlot ||
              !validSignature ||
              detail.isFetching ||
              Boolean(detail.error)
            }
            onClick={() => {
              if (!activeSlot || !validSignature || !preview?.revision) return;
              setPendingSignature({
                slot: activeSlot,
                revision: preview.revision,
                image: signatureImage,
                signedAt: new Date().toISOString(),
              });
              closeSignature();
            }}
          >
            ใส่ลายเซ็นในเอกสาร
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
