'use client';

import type { FormEvent, PointerEvent } from 'react';
import type { VirtualElement } from '@popperjs/core';
import type { DocumentContent } from '../document-content';
import type { DirectiveBounds } from '../components/incoming-directive-pdf';
import type { UserDocument, UserDocumentStatus } from '../document-actions';
import type { DocumentDirectiveStep } from 'src/lib/document-directive-plan';
import type { DocumentWorkResult as Result } from '../document-workflow-decisions';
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
import Skeleton from '@mui/material/Skeleton';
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

import { toThaiDigits } from 'src/lib/document-numbering';
import { readDocumentImageSource } from 'src/lib/document-image';
import { sanitizeDocumentRichText } from 'src/lib/document-rich-text';
import { applyIssuedNumberToHtml } from 'src/lib/document-number-field';
import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';
import { readElectronicSignatureImage } from 'src/lib/document-electronic-signatures';
import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';
import { getDocumentProposalAction, DOCUMENT_PROPOSAL_ACTIONS } from 'src/lib/document-proposal-types';
import {
  DEFAULT_DOCUMENT_FONT_SIZE,
  DEFAULT_DOCUMENT_FONT_FAMILY,
} from 'src/lib/document-text-format';
import {
  DirectiveBlockTextSchema,
  getDocumentDirectiveSteps,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';
import {
  readDocumentSignatureDate,
  readDocumentSignaturePosition,
  DOCUMENT_SIGNATURE_DATE_ATTRIBUTE,
  DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE,
  DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE,
  DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE,
} from 'src/lib/document-signature-slot';
import {
  isDocumentLink,
  readDirectiveLine,
  cleanDirectiveBlockText,
  DIRECTIVE_LINE_ATTRIBUTE,
  getDocumentBodyTypography,
  documentDirectiveBlockHtml,
  INCOMING_DIRECTIVE_FONT_SIZE,
  appendDocumentDirectiveBlocks,
  INCOMING_DIRECTIVE_FONT_FAMILY,
  insertProposalApprovalSignature,
  incomingDirectiveSignatureCaption,
} from 'src/lib/document-directive-block';

import { toast } from 'src/components/snackbar';
import { RemixIcon } from 'src/components/remix-icon';
import { editorClasses } from 'src/components/editor/classes';
import { useFilePreview } from 'src/components/file-thumbnail';
import { getFileIcon } from 'src/components/file-thumbnail/utils';
import { BackButton } from 'src/components/back-button/back-button';
import { documentBodyTypographySx } from 'src/components/editor/styles';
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
import { getDocumentWorkResultLabel } from '../document-workflow-decisions';
import { DocumentWorkflowCard } from '../components/document-workflow-card';
import { DocumentDirectiveCard } from '../components/document-directive-card';
import { IncomingBookProposalCard } from '../components/incoming-book-proposal-card';
import { DocumentPerson, documentPersonCardSx } from '../components/document-person';
import {
  directiveContentSx,
  DirectivePreviewControls,
} from '../components/directive-preview-controls';
import {
  DocumentListCard,
  DOCUMENT_CARD_STATUS,
  documentCardMenuButtonSx,
} from '../components/document-list-card';
import {
  listMyDocuments,
  assignDocumentWork,
  listDocumentSigners,
  listDocumentDirectiveTypes,
} from '../document-actions';
import {
  SignatureBoundary,
  splitDirectiveEditorHtml,
  signatureBoundaryAttribute,
} from '../components/directive-editor-signature';

function WorkPreviewLoading() {
  return (
    <Box
      role="status"
      aria-label="กำลังโหลดเอกสาร"
      sx={{ maxWidth: '210mm', mx: 'auto', width: 1 }}
    >
      <Skeleton variant="rectangular" sx={{ height: 'auto', aspectRatio: '210 / 297' }} />
    </Box>
  );
}

const DocumentCanvas = dynamic(() => import('src/components/editor').then(({ Editor }) => Editor), {
  ssr: false,
  loading: WorkPreviewLoading,
});

const DocumentPreview = dynamic(() => import('../components/editable-document-preview'), {
  ssr: false,
  loading: WorkPreviewLoading,
});

const WorkPdfFilePreview = dynamic(
  () =>
    import('src/components/pdf-document-preview/pdf-document-preview').then(
      ({ PdfFilePreview }) => PdfFilePreview
    ),
  {
    ssr: false,
    loading: WorkPreviewLoading,
  }
);

const endpoint = '/api/documents/work';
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
    <Typography
      variant="caption"
      color="text.secondary"
      component="div"
      sx={{ overflowWrap: 'anywhere' }}
    >
      {number ? `เลขที่หนังสือ ${toThaiDigits(number)}` : 'ยังไม่มีเลขที่หนังสือ'}
    </Typography>
  );
}

function workDutyLabel(task: Pick<Task, 'role_code' | 'role_name'>) {
  if (task.role_code === 'CONTACT_GROUP') return 'รับทราบหนังสือ';
  if (task.role_code === 'CONTACT_GROUP_NOTICE') return 'แจ้งเพื่อทราบ';
  return task.role_name;
}

function WorkStatusChip({
  task,
  tab,
}: {
  task: Pick<Task, 'completed_at' | 'result' | 'role_code' | 'role_name'>;
  tab: WorkTab;
}) {
  if (task.completed_at) {
    const label = getDocumentWorkResultLabel(task) ?? 'เสร็จแล้ว';
    const color =
      task.result === 'rejected'
        ? 'error'
        : task.result === 'returned'
          ? 'warning'
          : task.role_code.startsWith('INCOMING_REVIEW_RETURN_')
            ? 'default'
            : 'success';
    return <Chip size="small" variant="soft" color={color} label={label} />;
  }

  if (task.role_code === 'CONTACT_GROUP_NOTICE') {
    return <Chip size="small" variant="soft" color="info" label="แจ้งเพื่อทราบ" />;
  }

  const label =
    ['CONTACT_GROUP', 'READY_ACKNOWLEDGE'].includes(task.role_code)
      ? 'รอรับทราบ'
      : tab === 'sent'
        ? 'รอผู้รับดำเนินการ'
        : task.role_code === 'SIGNATORY'
          ? 'รอลงนาม'
          : 'รอดำเนินการ';
  return (
    <Chip size="small" variant="soft" color={tab === 'sent' ? 'info' : 'warning'} label={label} />
  );
}

type WorkDetail = {
  documentId: string;
  documentTypeName: string;
  isIncomingDocument: boolean;
  createdAt: string;
  submittedAt: string | null;
  author: Task['document']['author'];
  canManageWork: boolean;
  forwardedFrom: { assignee_name: string; avatar_url?: string | null; note: string | null } | null;
  task: Pick<Task, 'role_code' | 'role_name' | 'assignee_id' | 'assignee_name' | 'completed_at' | 'result' | 'note'>;
  title: string;
  number?: string;
  issuedNumber?: string | null;
  content: DocumentContent | null;
  templateSlug: string;
  purpose: string | null;
  forwardPurpose?: string | null;
  archiveLocation?: UserDocument['archive_location'];
  status: UserDocumentStatus;
  revision: string;
  canComplete: boolean;
  signatureSlots: { key: string; index: number }[];
  proposalApprovalSignatureSlot?: { key: string; index: number };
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
      {task.role_code === 'CONTACT_GROUP_NOTICE'
        ? 'ดูหนังสือ'
        : task.completed_at || tab === 'sent'
          ? 'ดูงาน'
          : 'เปิดงาน'}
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
                    {task.assignee_name} · {workDutyLabel(task)}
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
                      {workDutyLabel(task)}
                      <Typography variant="body2" color="text.secondary">
                        {task.assignee_name}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {formatDueDate(task.due_date)}
                    </TableCell>
                    <TableCell>
                      <WorkStatusChip task={task} tab={tab} />
                    </TableCell>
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

// The saved editor position uses A4 centimetres. The PDF renderer scales to the source page.
const pdfPositionWidth = 21;
const pdfPositionHeight = 29.7;

function encodeWorkPdfPosition({ page, x, y }: Pick<DirectiveBounds, 'page' | 'x' | 'y'>) {
  return `${page}:${(x * pdfPositionWidth).toFixed(2)}:${(y * pdfPositionHeight).toFixed(2)}`;
}

export function DocumentWorkDetailView({ workId }: { workId: string }) {
  const router = useRouter();
  const { user } = useAuthContext();
  const [directives, setDirectives] = useState<DocumentDirectiveStep[]>([]);
  const directiveCard = useRef<DocumentDirectiveCardHandle>(null);
  const [directiveBlocks, setDirectiveBlocks] = useState<
    Record<string, Parameters<typeof documentDirectiveBlockHtml>[0]>
  >({});
  const [pdfTextEdit, setPdfTextEdit] = useState<{
    id: string;
    html: string;
    initialHtml: string;
  } | null>(null);
  const [directiveTextEdit, setDirectiveTextEdit] = useState<{
    id: string;
    lines: { key: string; value: string; originalText: string }[];
  } | null>(null);
  const [directiveToolbar, setDirectiveToolbar] = useState<{
    id: string;
    anchor: VirtualElement;
    lines: string[];
  } | null>(null);
  const directiveToolbarRef = useRef<HTMLDivElement>(null);
  const [showDirectivePdf, setShowDirectivePdf] = useState(false);
  const [arrangeIncomingDirectives, setArrangeIncomingDirectives] = useState(false);
  const [workflowRequested, setWorkflowRequested] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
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
  const detailKey = ['document-work-detail', user?.school_id, user?.id, workId];
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: ({ signal }) => requestJson<WorkDetail>(detailUrl, { signal }),
  });
  const originalFile = detail.data?.files.find(({ id }) => id === 'original');
  const original = useQuery({
    queryKey: ['document-work-original', user?.school_id, user?.id, workId, detail.data?.revision],
    queryFn: async ({ signal }) => {
      const response = await fetch(`${detailUrl}&attachment=original&preview=1`, {
        signal,
        cache: 'no-store',
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message ?? 'เปิดไฟล์หนังสือรับไม่สำเร็จ');
      }
      const blob = await response.blob();
      return new File([blob], originalFile?.name ?? 'หนังสือรับ', { type: blob.type });
    },
    enabled: Boolean(originalFile),
    staleTime: Infinity,
  });
  const isIncomingPdf = original.data?.type === 'application/pdf';
  const showIncomingOriginal = Boolean(
    originalFile && (isIncomingPdf || !arrangeIncomingDirectives)
  );
  const savedBody = detail.data?.content?.bodyHtml;
  const draftPdfBlocks = useMemo(
    () =>
      Object.values(directiveBlocks).map((block) => ({
        id: block.id,
        html: documentDirectiveBlockHtml(block),
        position: block.position,
        draft: true,
      })),
    [directiveBlocks]
  );
  const arrangedPdf = useQuery({
    queryKey: [
      'document-work-directive-pdf',
      user?.school_id,
      user?.id,
      workId,
      original.dataUpdatedAt,
      detail.data?.revision,
      draftPdfBlocks,
    ],
    queryFn: async () => {
      if (!original.data) throw new Error('ไม่พบไฟล์ PDF ต้นฉบับ');
      const template = document.createElement('template');
      template.innerHTML = sanitizeDocumentRichText(savedBody ?? '', true);
      const saved = Array.from(
        template.content.querySelectorAll(
          `[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}][${DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE}]`
        )
      ).map((node) => ({
        id: node.getAttribute(DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE) ?? '',
        html: node.tagName === 'DIV' ? node.innerHTML : node.outerHTML,
        position: node.getAttribute(DOCUMENT_SIGNATURE_POSITION_ATTRIBUTE),
        draft: false,
      }));
      const blocks = [...saved, ...draftPdfBlocks];
      if (!blocks.length) return null;
      const { insertIncomingDirectives } = await import('../components/incoming-directive-pdf');
      const pdf = await insertIncomingDirectives(
        original.data,
        blocks,
        blocks.flatMap(({ id, position }) => {
          const parsed = readDocumentSignaturePosition(position);
          return parsed
            ? [
                {
                  id,
                  page: parsed.page,
                  x: parsed.x / pdfPositionWidth,
                  y: parsed.y / pdfPositionHeight,
                },
              ]
            : [];
        }),
        { showBorder: false }
      );
      return { ...pdf, blocks };
    },
    enabled: isIncomingPdf && Boolean(savedBody || draftPdfBlocks.length),
    placeholderData: (previous, query) =>
      query?.queryKey[4] === original.dataUpdatedAt && query.queryKey[5] === detail.data?.revision
        ? previous
        : undefined,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  const { previewUrl: arrangedPdfUrl } = useFilePreview(arrangedPdf.data?.file);
  const { previewUrl: originalUrl } = useFilePreview(original.data);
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
  const isIncomingReview = task?.role_code === 'INCOMING_REVIEW';
  const proposalAction = getDocumentProposalAction(task?.role_code);
  const proposalApproval = proposalAction === DOCUMENT_PROPOSAL_ACTIONS.approve;
  const proposalApprovalSignatureSlot = detail.data?.proposalApprovalSignatureSlot;
  const hasPendingApprovalSignature = Boolean(
    pendingSignature && pendingSignature.slot === proposalApprovalSignatureSlot?.key
  );
  const hasPendingSigningSignature = isSignatory && Boolean(pendingSignature);
  const proposalComment = proposalAction === DOCUMENT_PROPOSAL_ACTIONS.comment;
  const proposalInstruction = proposalAction === DOCUMENT_PROPOSAL_ACTIONS.instruct;
  const canEditWorkDirectives = !proposalAction || proposalInstruction || proposalApproval;
  const declineLabel = isSignatory
    ? 'ปฏิเสธลงนาม'
    : isIncomingReview
      ? 'ไม่รับพิจารณา'
      : proposalAction && 'decline' in proposalAction
        ? proposalAction.decline
        : undefined;
  const isIncomingReviewReturn = task?.role_code.startsWith('INCOMING_REVIEW_RETURN_');
  const requiresGroupAcknowledgment = task?.role_code === 'CONTACT_GROUP';
  const isGroupNotice = task?.role_code === 'CONTACT_GROUP_NOTICE';
  const result = chosenResult ?? (isApprover || proposalApproval ? 'approved' : 'done');
  const returnToWorkList = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: workflowKey, refetchType: 'none' }),
      client.invalidateQueries({ queryKey: ['document-work', user?.school_id, user?.id] }),
      client.invalidateQueries({ queryKey: ['my-document'] }),
      client.invalidateQueries({ queryKey: ['my-documents'] }),
      client.invalidateQueries({ queryKey: ['outgoing-registration'] }),
      client.invalidateQueries({ queryKey: detailKey, refetchType: 'none' }),
    ]);
    router.replace(workPath);
  };
  const canComplete = detail.data?.canComplete ?? false;
  const pdfBounds = new Map(arrangedPdf.data?.bounds.map((block) => [block.id, block]));
  const directiveNeedsInsert = directives.some(({ id }) => !directiveBlocks[id]);
  const directivePdfPending =
    directives.length > 0 &&
    Boolean(originalFile) &&
    (!original.data ||
      (isIncomingPdf &&
        (arrangedPdf.isFetching ||
          arrangedPdf.isError ||
          directives.some(({ id }) => !pdfBounds.has(id)))));
  const editedPdfText = useMemo(() => {
    if (!pdfTextEdit || pdfTextEdit.html === pdfTextEdit.initialHtml) return undefined;
    const current = splitDirectiveEditorHtml(pdfTextEdit.html);
    const initial = splitDirectiveEditorHtml(pdfTextEdit.initialHtml);
    if (
      !DirectiveBlockTextSchema.safeParse(current.body).success ||
      !DirectiveBlockTextSchema.safeParse(current.caption).success ||
      !new DOMParser().parseFromString(current.body, 'text/html').body.textContent?.trim()
    ) {
      return null;
    }

    return {
      ...(current.body !== initial.body && {
        blockTextHtml: current.body,
        blockTextIncludesAssignee: true,
      }),
      ...(current.caption !== initial.caption && { signatureCaptionHtml: current.caption }),
    };
  }, [pdfTextEdit]);
  const directiveConfirmation =
    directives.length && !directiveNeedsInsert && !directivePdfPending && editedPdfText !== null
      ? {
          revision: detail.data?.revision,
          steps: directives.map((step) => {
            const block = directiveBlocks[step.id];
            const edited = pdfTextEdit?.id === step.id ? editedPdfText : undefined;
            return {
              id: step.id,
              directiveTypeId: step.directiveTypeId,
              assigneeIds: getDocumentDirectiveAssigneeIds(step),
              addressee: step.addressee ?? '',
              details: step.details ?? '',
              signatureImage: step.signatureImage,
              signatureDate: step.signatureDate,
              blockDate: directiveBlocks[step.id]?.blockDate,
              blockTextHtml: isIncomingPdf
                ? (edited?.blockTextHtml ?? block?.blockTextHtml)
                : undefined,
              signatureCaptionHtml: isIncomingPdf
                ? (edited?.signatureCaptionHtml ?? block?.signatureCaptionHtml)
                : undefined,
              position: isIncomingPdf
                ? encodeWorkPdfPosition(pdfBounds.get(step.id)!)
                : directiveBlocks[step.id]?.position,
              alignment: directiveBlocks[step.id]?.alignment,
              fontSize: directiveBlocks[step.id]?.fontSize,
              formatting: directiveBlocks[step.id]?.formatting,
              lineFormats: directiveBlocks[step.id]?.lineFormats,
              lineText: block?.lineText,
            };
          }),
        }
      : undefined;
  function clearDirectives() {
    setPdfTextEdit(null);
    setDirectiveTextEdit(null);
    setDirectives([]);
    setDirectiveBlocks({});
    setShowDirectivePdf(false);
  }
  const complete = useMutation({
    mutationFn: (action: 'acknowledge' | 'forward' | 'complete' | 'decline' | 'end-return') =>
      sendWork('PATCH', {
        id: workId,
        result:
          action === 'decline'
            ? isSignatory || proposalApproval
              ? 'rejected'
              : 'returned'
            : action === 'end-return'
              ? 'done'
              : result,
        note: action === 'decline' ? declineReason.trim() : note,
        ...(action === 'complete' && proposalApprovalSignatureSlot && pendingSignature && {
          signature: {
            slot: pendingSignature.slot,
            revision: pendingSignature.revision,
            image: pendingSignature.image,
          },
        }),
        directives:
          action === 'complete' || action === 'forward' ? directiveConfirmation : undefined,
      }),
    onSuccess: async (_, action) => {
      if (action === 'acknowledge') {
        toast.success('รับทราบหนังสือแล้ว');
        setNote('');
        await returnToWorkList();
        return;
      }
      if (action === 'decline') {
        toast.success(
          isSignatory
            ? 'บันทึกผลปฏิเสธลงนามแล้ว'
            : proposalApproval
              ? 'บันทึกผลไม่อนุมัติแล้ว'
              : 'ส่งหนังสือคืนผู้ส่งแล้ว'
        );
      } else if (action === 'end-return') {
        toast.success('ยุติการดำเนินการแล้ว');
      } else if (proposalAction) {
        toast.success(proposalAction.done);
      } else if (directives.length) {
        toast.success('บันทึกการเกษียนและส่งงานแล้ว');
      }
      clearDirectives();
      setNote('');
      setResult(undefined);
      await returnToWorkList();
    },
    onError: (error, action) => {
      if (action === 'end-return' || (proposalAction && action !== 'decline')) toast.error(error.message);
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
      if (completed) {
        clearDirectives();
        await returnToWorkList();
      } else {
        await Promise.all([
          client.invalidateQueries({ queryKey: ['my-document'] }),
          detail.refetch(),
        ]);
      }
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
  const documentStatus = preview && (preview.archiveLocation
    ? { label: 'จัดเก็บแล้ว', color: 'success' } as const
    : DOCUMENT_CARD_STATUS[preview.status]);
  const previewContent = useMemo(() => {
    const content = preview?.content;
    if (!content) return content;
    const issuedNumber = preview?.number;
    let bodyHtml =
      content.bodyHtml === undefined || !issuedNumber
        ? content.bodyHtml
        : applyIssuedNumberToHtml(content.bodyHtml, issuedNumber);
    const proposalSignature =
      pendingSignature && proposalApprovalSignatureSlot?.key === pendingSignature.slot
        ? pendingSignature
        : undefined;
    if (proposalSignature && proposalApprovalSignatureSlot) {
      bodyHtml = insertProposalApprovalSignature(bodyHtml, proposalApprovalSignatureSlot.index, proposalSignature.image) ?? bodyHtml;
    }
    if (bodyHtml === content.bodyHtml && !directives.length && !pendingSignature) return content;
    const blocks = directives.flatMap(({ id }) =>
      directiveBlocks[id] ? [documentDirectiveBlockHtml(directiveBlocks[id])] : []
    );
    return {
      ...content,
      bodyHtml: blocks.length
        ? appendDocumentDirectiveBlocks({ ...content, bodyHtml }, blocks)
        : bodyHtml,
      ...(pendingSignature && !proposalSignature && {
        electronicSignatures: {
          ...content.electronicSignatures,
          [pendingSignature.slot]: {
            image: pendingSignature.image,
            signedAt: pendingSignature.signedAt,
          },
        },
      }),
    };
  }, [preview?.content, preview?.number, pendingSignature, proposalApprovalSignatureSlot, directives, directiveBlocks]);
  const actionableSignatureSlots = useMemo(
    () =>
      (isSignatory || proposalApprovalSignatureSlot) && canComplete && !pending && !pendingSignature && !detail.error
        ? detail.data?.signatureSlots.map(({ key }) => key)
        : undefined,
    [isSignatory, proposalApprovalSignatureSlot, canComplete, pending, pendingSignature, detail.error, detail.data?.signatureSlots]
  );

  function openSignatureDialog(slot: string) {
    if (!actionableSignatureSlots?.includes(slot)) return;
    sign.reset();
    setSelectedSlot(slot);
    setDrawSignature(true);
  }

  const pp5ApprovalSlots = isSignatory && preview?.templateSlug === 'pp5'
    ? actionableSignatureSlots ?? []
    : [];
  const pp5DecisionSelector =
    '[data-document-field="pp5-approve"], [data-document-field="pp5-reject"]';
  const pp5ApprovalSelector = pp5ApprovalSlots.map((slot) =>
    `& tr:has([${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}="${slot}"]) :is(${pp5DecisionSelector})`
  ).join(', ');

  function openDeclineDialog() {
    complete.reset();
    setDeclineReason('');
    setDeclineOpen(true);
  }

  const canArrangeDirectives = Boolean(preview?.canManageWork && canEditWorkDirectives);
  const canShowDocumentCanvas =
    canArrangeDirectives || Boolean(previewContent && !preview?.isIncomingDocument && !originalFile);
  const activeDirective = directiveToolbar ? directiveBlocks[directiveToolbar.id] : undefined;
  const activeLineFormat =
    activeDirective && directiveToolbar
      ? (activeDirective.lineFormats?.[directiveToolbar.lines[0]] ?? activeDirective)
      : undefined;

  function finishPdfTextEdit() {
    if (!pdfTextEdit || pending || editedPdfText === null) return;
    if (editedPdfText !== undefined) {
      setDirectiveBlocks((current) => {
        const block = current[pdfTextEdit.id];
        if (!block) return current;
        return {
          ...current,
          [block.id]: { ...block, ...editedPdfText },
        };
      });
    }
    setPdfTextEdit((current) => (current?.id === pdfTextEdit.id ? null : current));
  }

  function renderWorkPdfOverlay(page: number) {
    return arrangedPdf.data?.bounds
      .filter((block) => block.page === page)
      .map((block) => {
        const entry = arrangedPdf.data?.blocks.find(({ id }) => id === block.id);
        if (!entry) return null;
        const draft = directiveBlocks[block.id];
        if (!draft && entry.draft) return null;
        const pendingPosition = arrangedPdf.isPlaceholderData
          ? readDocumentSignaturePosition(draft?.position)
          : undefined;
        const displayedBlock = pendingPosition
          ? {
              ...block,
              x: Math.min(pendingPosition.x / pdfPositionWidth, 1 - block.width),
              y: Math.min(pendingPosition.y / pdfPositionHeight, 1 - block.height),
            }
          : block;
        const signatureImageSource = readDocumentImageSource(draft?.signatureImage);
        const signatureCaption = draft ? incomingDirectiveSignatureCaption(draft) : '';
        return (
          <DirectivePreviewControls
            key={block.id}
            block={displayedBlock}
            showBorder={false}
            html={draft ? documentDirectiveBlockHtml(draft) : entry.html}
            disabled={pending || !draft}
            blockDate={draft?.blockDate}
            edit={() => directiveCard.current?.edit(block.id)}
            editText={() => {
              if (!draft || editedPdfText === null) return;
              finishPdfTextEdit();
              const html = cleanDirectiveBlockText(
                documentDirectiveBlockHtml({
                  ...draft,
                  addressee: undefined,
                  blockDate: undefined,
                  signatureImage: undefined,
                  signedByName: undefined,
                  signatureDate: undefined,
                  signatureCaptionHtml: undefined,
                  position: undefined,
                })
              );
              const boundary =
                signatureImageSource || signatureCaption || draft.signatureCaptionHtml !== undefined
                  ? `<div ${signatureBoundaryAttribute}></div>`
                  : '';
              const editorHtml = html + boundary + signatureCaption;
              setPdfTextEdit({ id: draft.id, html: editorHtml, initialHtml: editorHtml });
            }}
            onFinishTextEdit={finishPdfTextEdit}
            textEditor={
              pdfTextEdit?.id === block.id && draft ? (
                <Box
                  sx={{ ...directiveContentSx, pointerEvents: 'auto' }}
                  onKeyDown={(event) => {
                    if (!(event.target instanceof HTMLElement) || !event.target.closest('.tiptap'))
                      return;
                    if (event.key === 'Escape') {
                      event.stopPropagation();
                      finishPdfTextEdit();
                    }
                  }}
                >
                  {draft.addressee && <Box>เรียน {draft.addressee}</Box>}
                  <DocumentCanvas
                    key={block.id}
                    documentFormat
                    hideDocumentRulers
                    inlineDocument
                    immediatelyRender
                    autofocus="start"
                    additionalExtensions={[
                      SignatureBoundary.configure({ image: signatureImageSource ?? undefined }),
                    ]}
                    allowMedia={false}
                    changeDelay={0}
                    value={pdfTextEdit.html}
                    onCreate={({ editor }) => {
                      const html = editor.getHTML();
                      setPdfTextEdit((current) =>
                        current?.id === block.id && current.html === current.initialHtml
                          ? { ...current, html, initialHtml: html }
                          : current
                      );
                    }}
                    onChange={(html) =>
                      setPdfTextEdit((current) =>
                        current?.id === block.id ? { ...current, html } : current
                      )
                    }
                    editorProps={{ attributes: { 'aria-label': 'ข้อความบล็อกเกษียน' } }}
                    sx={{
                      minHeight: 0,
                      border: 0,
                      overflow: 'visible',
                      [`&& .${editorClasses.content.root}`]: {
                        p: 0,
                        overflow: 'visible',
                        bgcolor: 'transparent',
                      },
                      [`&& .${editorClasses.content.root} > .tiptap.ProseMirror`]: {
                        width: '100%',
                        minHeight: 0,
                        p: 0,
                        background: 'none',
                        font: 'inherit',
                        '& p': { margin: 0, font: 'inherit' },
                        [`& [${signatureBoundaryAttribute}]`]: {
                          m: 0,
                          '& img': { display: 'block', width: 150, height: 39, m: '0 auto' },
                        },
                      },
                    }}
                  />
                  {editedPdfText === null && (
                    <Typography role="alert" variant="caption" color="error">
                      กรุณากรอกข้อความบล็อกเกษียนไม่เกิน 12,000 ตัวอักษร
                    </Typography>
                  )}
                </Box>
              ) : undefined
            }
            changeDate={(blockDate) =>
              setDirectiveBlocks((current) => ({
                ...current,
                [block.id]: { ...current[block.id], blockDate, signatureCaptionHtml: undefined },
              }))
            }
            move={(position) =>
              setDirectiveBlocks((current) => ({
                ...current,
                [block.id]: {
                  ...current[block.id],
                  position: encodeWorkPdfPosition({ ...position, page }),
                },
              }))
            }
            remove={() =>
              setDirectiveBlocks((current) =>
                Object.fromEntries(Object.entries(current).filter(([id]) => id !== block.id))
              )
            }
          />
        );
      });
  }

  function openDirectiveEdit(id: string) {
    if (!canArrangeDirectives || pending || !directiveBlocks[id]) return;
    setDirectiveToolbar(null);
    directiveCard.current?.edit(id);
  }

  function openDirectiveTextEdit(id: string, selectedLines?: string[]) {
    const block = directiveBlocks[id];
    if (!canArrangeDirectives || pending || !block) return;
    const html = new DOMParser().parseFromString(documentDirectiveBlockHtml(block), 'text/html');
    const lines = Array.from(html.querySelectorAll(`[${DIRECTIVE_LINE_ATTRIBUTE}]`)).flatMap((line) => {
      const key = readDirectiveLine(line.getAttribute(DIRECTIVE_LINE_ATTRIBUTE));
      return key && (!selectedLines || selectedLines.includes(key))
        ? [{ key, value: line.textContent ?? '', originalText: line.textContent ?? '' }]
        : [];
    });
    if (!lines.length) return;
    setDirectiveToolbar(null);
    setDirectiveTextEdit({ id, lines });
  }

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
          <BackButton href={workPath} label="กลับไปงานของฉัน" />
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
          {canShowDocumentCanvas && previewContent && !showIncomingOriginal && (
            <Button
              variant="outlined"
              onClick={() => {
                if (originalFile) {
                  setArrangeIncomingDirectives(false);
                  setShowDirectivePdf(false);
                } else {
                  setShowDirectivePdf((current) => !current);
                }
              }}
            >
              {!originalFile && showDirectivePdf
                ? canArrangeDirectives ? 'จัดวางบล็อกเกษียน' : 'กลับไปดูเอกสาร'
                : 'พรีวิวเอกสาร'}
            </Button>
          )}
          {declineLabel && canComplete && (
            <Button
              variant="outlined"
              color="error"
              aria-haspopup="dialog"
              disabled={pending || detail.isFetching || Boolean(detail.error)}
              onClick={openDeclineDialog}
            >
              {isSignatory ? 'ปฏิเสธ' : declineLabel}
            </Button>
          )}
          {isSignatory && canComplete && (
            <Button
              variant="contained"
              loading={sign.isPending}
              disabled={
                !pendingSignature ||
                signatureNeedsReview ||
                (slots.length === 1 &&
                  (directiveNeedsInsert || directivePdfPending || editedPdfText === null)) ||
                detail.isFetching ||
                Boolean(detail.error)
              }
              onClick={() => {
                if (pendingSignature) sign.mutate(pendingSignature);
              }}
            >
              ยืนยันลงนาม
            </Button>
          )}
          {requiresGroupAcknowledgment && canComplete && (
            <Button
              variant="contained"
              color="primary"
              startIcon={<RemixIcon icon="solar:check-circle-linear" width={18} aria-hidden />}
              loading={complete.isPending && complete.variables === 'acknowledge'}
              disabled={pending || detail.isFetching || Boolean(detail.error)}
              onClick={() => complete.mutate('acknowledge')}
            >
              รับทราบหนังสือ
            </Button>
          )}
          {isGroupNotice && canArrangeDirectives && directives.length > 0 && (
            <Button
              variant="contained"
              loading={complete.isPending && complete.variables === 'forward'}
              disabled={
                pending || detail.isFetching || Boolean(detail.error) || !directiveConfirmation
              }
              onClick={() => complete.mutate('forward')}
            >
              เกษียนและส่งต่อ
            </Button>
          )}
          {isIncomingReviewReturn && canComplete && (
            <>
              <Button
                variant="outlined"
                disabled={pending || detail.isFetching || Boolean(detail.error)}
                loading={complete.isPending && complete.variables === 'end-return'}
                onClick={() => complete.mutate('end-return')}
              >
                ยุติการดำเนินการ
              </Button>
              {user?.role === 'school_admin' && (
                <Button
                  variant="contained"
                  disabled={pending}
                  onClick={() => router.push(`${paths.admin.documents.externalCorrespondence}/new`)}
                >
                  ส่งหนังสือใหม่
                </Button>
              )}
            </>
          )}
          {canComplete &&
            !isSignatory &&
            !requiresGroupAcknowledgment &&
            !isGroupNotice &&
            !isIncomingReviewReturn && (
              <Button
                variant="contained"
                loading={complete.isPending && complete.variables === 'complete'}
                disabled={
                  pending ||
                  !detail.data ||
                  detail.isFetching ||
                  !!detail.error ||
                  (Boolean(proposalApprovalSignatureSlot) && (!pendingSignature || signatureNeedsReview)) ||
                  ((proposalComment || (proposalInstruction && !directiveConfirmation)) && !note.trim()) ||
                  directiveNeedsInsert ||
                  directivePdfPending ||
                  editedPdfText === null
                }
                onClick={() => complete.mutate('complete')}
              >
                {proposalAction?.button ?? (isIncomingReview
                  ? 'ยืนยันการพิจารณา'
                  : directiveConfirmation
                    ? 'ยืนยันเอกสาร'
                    : task?.role_code === 'WORKFLOW_NUMBER'
                      ? (preview?.documentTypeName === 'คำสั่ง' ? 'ยืนยันออกเลขคำสั่ง' : 'ยืนยันออกเลขหนังสือ')
                      : ['ACKNOWLEDGER', 'WORKFLOW_NOTICE', 'READY_ACKNOWLEDGE'].includes(task?.role_code ?? '')
                        ? 'ยืนยันรับทราบ'
                        : 'บันทึกผลดำเนินการ')}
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
              {detail.isPending ? (
                <WorkPreviewLoading />
              ) : detail.isError && !preview ? (
                <Alert
                  severity="error"
                  action={<Button onClick={() => void detail.refetch()}>ลองใหม่</Button>}
                >
                  {detail.error.message}
                </Alert>
              ) : showIncomingOriginal ? (
                original.isError && !original.data ? (
                  <Alert
                    severity="error"
                    action={<Button onClick={() => void original.refetch()}>ลองใหม่</Button>}
                  >
                    {original.error.message}
                  </Alert>
                ) : !original.data || !originalUrl ? (
                  <WorkPreviewLoading />
                ) : isIncomingPdf ? (
                  <>
                    {arrangedPdf.isError && (
                      <Alert
                        severity="error"
                        action={<Button onClick={() => void arrangedPdf.refetch()}>ลองใหม่</Button>}
                      >
                        {arrangedPdf.error.message}
                      </Alert>
                    )}
                    <WorkPdfFilePreview
                      url={originalUrl}
                      downloadUrl={
                        arrangedPdf.isFetching || arrangedPdf.isError || pdfTextEdit
                          ? null
                          : arrangedPdfUrl || originalUrl
                      }
                      fileName={
                        arrangedPdf.data?.file.name ?? originalFile?.name ?? 'หนังสือรับ.pdf'
                      }
                      label={`A4 · ${preview?.documentTypeName ?? 'หนังสือรับภายนอก'}`}
                      hidePageLabels
                      loading={<WorkPreviewLoading />}
                      renderPageOverlay={arrangedPdf.data ? renderWorkPdfOverlay : undefined}
                    />
                  </>
                ) : (
                  <Box
                    component="img"
                    src={originalUrl}
                    alt={originalFile?.name ?? 'หนังสือรับ'}
                    sx={{
                      display: 'block',
                      width: 1,
                      maxWidth: '210mm',
                      height: 'auto',
                      mx: 'auto',
                    }}
                  />
                )
              ) : preview && previewContent ? (
                <>
                  {canShowDocumentCanvas && !showDirectivePdf ? (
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
                              <IconButton
                                size="small"
                                aria-label="แก้ไขข้อความเกษียน"
                                title="แก้ไขข้อความเกษียน"
                                aria-haspopup="dialog"
                                onClick={() => openDirectiveTextEdit(directiveToolbar.id, directiveToolbar.lines)}
                              >
                                <RemixIcon icon="solar:pen-linear" width={18} />
                              </IconButton>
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
                        <Box
                          onPointerUp={canArrangeDirectives ? openDirectiveToolbar : undefined}
                          sx={pp5ApprovalSelector ? {
                            [pp5ApprovalSelector]: {
                              color: 'primary.main',
                              cursor: 'pointer',
                              textDecoration: 'underline',
                            },
                          } : undefined}
                          onClick={pp5ApprovalSlots.length ? (event) => {
                            if (!(event.target instanceof Element)) return;
                            const choice = event.target.closest(pp5DecisionSelector);
                            const row = choice?.closest('tr');
                            const slot = row?.querySelector(`[${DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE}]`)
                              ?.getAttribute(DOCUMENT_SIGNATURE_SLOT_ATTRIBUTE);
                            if (!slot || !pp5ApprovalSlots.includes(slot)) return;
                            if (choice?.getAttribute('data-document-field') === 'pp5-reject') {
                              openDeclineDialog();
                            } else {
                              openSignatureDialog(slot);
                            }
                          } : undefined}
                          onDoubleClick={(event) => {
                            if (!(event.target instanceof Element) || event.target.closest('button')) return;
                            const id = event.target
                              .closest(`p[${DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE}]`)
                              ?.getAttribute(DOCUMENT_DIRECTIVE_BLOCK_ATTRIBUTE);
                            if (id) openDirectiveTextEdit(id);
                          }}
                        >
                          <DocumentCanvas
                            documentFormat
                            hideDocumentRulers
                            editable={false}
                            sx={documentBodyTypographySx}
                            value={
                              (pp5ApprovalSlots.length
                                ? previewContent.bodyHtml?.replace(
                                    /\[\s*\]\s*อนุมัติ(\s+)\[\s*\]\s*ไม่อนุมัติ/g,
                                    '<span data-document-field="pp5-approve" data-document-field-label="อนุมัติ" data-document-field-kind="text">[ ] อนุมัติ</span>$1<span data-document-field="pp5-reject" data-document-field-label="ไม่อนุมัติ" data-document-field-kind="text">[ ] ไม่อนุมัติ</span>'
                                  )
                                : previewContent.bodyHtml) ??
                              appendDocumentDirectiveBlocks(previewContent, [])
                            }
                            documentSignatures={previewContent.electronicSignatures}
                            actionableSignatureSlots={actionableSignatureSlots}
                            proposalApprovalSignatureSlot={proposalApprovalSignatureSlot}
                            onSignDocumentSlot={openSignatureDialog}
                            onEditDirective={canArrangeDirectives ? openDirectiveEdit : undefined}
                            canEditDirective={canArrangeDirectives ? (id) => !pending && Boolean(directiveBlocks[id]) : undefined}
                            changeDelay={0}
                            onChange={canArrangeDirectives ? updateDirectiveLayout : undefined}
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
                      label={preview.documentTypeName}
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
            </Stack>
          </Box>
        </Card>
        <Stack component="aside" spacing={2} aria-label="จัดการเอกสาร" sx={{ minWidth: 0 }}>
          <Card variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1.5}>
              <Typography component="h2" variant="subtitle1">
                รายละเอียดอื่น ๆ
              </Typography>
              {preview && (
                <Box sx={documentPersonCardSx}>
                  <DocumentPerson
                    name={authorName || '—'}
                    description="ผู้จัดทำหนังสือ"
                    avatarUrl={preview.author?.avatar_url}
                  />
                </Box>
              )}
              {preview && (
                <Box
                  component="dl"
                  sx={{
                    m: 0,
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr)',
                    alignItems: 'baseline',
                    columnGap: 1.5,
                    rowGap: 1,
                    '& dt': { color: 'text.secondary' },
                    '& dd': { m: 0, minWidth: 0, textAlign: 'right', overflowWrap: 'anywhere' },
                  }}
                >
                  {documentStatus && (
                    <>
                      <Typography component="dt" variant="body2">
                        สถานะเอกสาร
                      </Typography>
                      <Box component="dd">
                        <Chip
                          size="small"
                          variant="soft"
                          color={documentStatus.color}
                          label={documentStatus.label}
                        />
                      </Box>
                    </>
                  )}
                  <Typography component="dt" variant="body2">
                    เลขที่หนังสือ
                  </Typography>
                  <Typography component="dd" variant="subtitle2">
                    {preview.number ? toThaiDigits(preview.number) : '—'}
                  </Typography>
                  {task?.result && (
                    <>
                      <Typography component="dt" variant="body2">
                        ผลการดำเนินงาน
                      </Typography>
                      <Typography component="dd" variant="subtitle2">
                        {getDocumentWorkResultLabel(task)}
                      </Typography>
                    </>
                  )}
                </Box>
              )}
              {preview?.forwardedFrom && (
                <Box
                  sx={{
                    p: 1.25,
                    bgcolor: isIncomingReviewReturn ? 'error.lighter' : 'background.neutral',
                    borderRadius: 1,
                    overflowWrap: 'anywhere',
                  }}
                >
                  <DocumentPerson
                    name={preview.forwardedFrom.assignee_name}
                    description={isIncomingReviewReturn ? 'ไม่รับพิจารณา' : 'ผู้ส่งต่อ'}
                    descriptionColor={isIncomingReviewReturn ? 'error.main' : undefined}
                    avatarUrl={preview.forwardedFrom.avatar_url}
                  />
                  {preview.forwardedFrom.note && (
                    <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: 'pre-wrap' }}>
                      {preview.forwardedFrom.note}
                    </Typography>
                  )}
                </Box>
              )}
              {canComplete && !isSignatory && proposalAction !== DOCUMENT_PROPOSAL_ACTIONS.acknowledge && (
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
                    required={proposalComment || (proposalInstruction && !directiveConfirmation)}
                    label={proposalComment ? 'ความเห็น' : proposalInstruction ? 'คำสั่งการ' : 'หมายเหตุประกอบผลดำเนินการ'}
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
                  {preview.files.map((file) => {
                    const fileUrl = `${detailUrl}&attachment=${encodeURIComponent(file.id)}`;
                    return (
                      <Box
                        key={file.id}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          pr: 0.75,
                          borderRadius: 1,
                          bgcolor: 'background.neutral',
                        }}
                      >
                        <ListItemButton
                          component="a"
                          href={`${fileUrl}&preview=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`เปิดพรีวิว ${file.name} ในแท็บใหม่`}
                          sx={{ gap: 1, py: 0.75, px: 1, minWidth: 0, borderRadius: 1 }}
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
                        </ListItemButton>
                        <IconButton
                          component="a"
                          href={fileUrl}
                          size="small"
                          aria-label={`ดาวน์โหลด ${file.name}`}
                        >
                          <RemixIcon
                            icon="solar:download-minimalistic-bold"
                            width={18}
                            aria-hidden
                          />
                        </IconButton>
                      </Box>
                    );
                  })}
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
              {(signers.length > 0 ||
                (isSignatory && (hasPendingSigningSignature || Boolean(actionableSignatureSlots?.length)))) && (
                <Card variant="outlined" sx={{ p: 2 }}>
                  <Stack spacing={1.5}>
                    <Stack
                      direction="row"
                      useFlexGap
                      sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 1,
                      }}
                    >
                      <Typography component="h2" variant="h6">
                        การลงนาม
                      </Typography>
                      {hasPendingSigningSignature ? (
                        <Button
                          size="small"
                          sx={{ ml: 'auto' }}
                          disabled={pending}
                          variant="outlined"
                          color="error"
                          onClick={() => {
                            sign.reset();
                            setPendingSignature(null);
                          }}
                        >
                          ลบลายเซ็น
                        </Button>
                      ) : canComplete && isSignatory && activeSlot ? (
                        <Button
                          size="small"
                          variant="outlined"
                          aria-haspopup="dialog"
                          disabled={pending || detail.isFetching || Boolean(detail.error)}
                          onClick={() => openSignatureDialog(activeSlot)}
                          sx={{ ml: 'auto' }}
                        >
                          {preview.templateSlug === 'pp5' ? 'อนุมัติและลงนาม' : 'ลงนามเอกสาร'}
                        </Button>
                      ) : null}
                    </Stack>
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
                    {hasPendingSigningSignature && (
                      <Typography variant="caption" color="text.secondary">
                        วางลายเซ็นแล้ว กรุณาตรวจสอบก่อนยืนยันลงนาม
                      </Typography>
                    )}
                  </Stack>
                </Card>
              )}
              {preview.content &&
                Boolean(preview.content.incomingProposalSubject || preview.content.incomingReviewerIds?.length) && (
                  <IncomingBookProposalCard
                    disabled
                    schoolId={user?.school_id}
                    subject={preview.content.incomingProposalSubject ?? ''}
                    reviewerIds={preview.content.incomingReviewerIds ?? []}
                    headerAction={proposalApprovalSignatureSlot && canComplete && (
                      hasPendingApprovalSignature ? (
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          disabled={pending}
                          onClick={() => setPendingSignature(null)}
                        >
                          ลบลายเซ็น
                        </Button>
                      ) : (
                        <Button
                          variant="outlined"
                          size="small"
                          aria-haspopup="dialog"
                          disabled={pending || detail.isFetching || Boolean(detail.error)}
                          onClick={() => {
                            setSelectedSlot(proposalApprovalSignatureSlot.key);
                            setDrawSignature(true);
                          }}
                        >
                          ลงชื่อก่อนอนุมัติ
                        </Button>
                      )
                    )}
                  />
                )}
              {canArrangeDirectives && preview.content && user?.school_id && (
                <DocumentDirectiveCard
                  ref={directiveCard}
                  schoolId={user.school_id}
                  authorName={task?.assignee_name ?? ''}
                  compact
                  disabled={
                    pending || editedPdfText === null || Boolean(originalFile && !original.data)
                  }
                  steps={directives}
                  insertedIds={Object.keys(directiveBlocks)}
                  onChange={setDirectives}
                  onInsert={(block) => {
                    if (originalFile && !isIncomingPdf) {
                      setArrangeIncomingDirectives(true);
                      setShowDirectivePdf(false);
                    }
                    const { fontFamily, fontSize } = isIncomingPdf
                      ? { fontFamily: INCOMING_DIRECTIVE_FONT_FAMILY, fontSize: INCOMING_DIRECTIVE_FONT_SIZE } as const
                      : getDocumentBodyTypography(preview.content?.bodyHtml);
                    setDirectiveBlocks((current) => {
                      const previous = current[block.id];
                      const sameText =
                        previous?.name === block.name &&
                        previous.details === block.details &&
                        previous.assignee === block.assignee;
                      return {
                        ...current,
                        [block.id]: {
                          ...block,
                          position: previous?.position,
                          blockDate: previous?.blockDate,
                          alignment: previous?.alignment,
                          fontSize: previous?.fontSize ?? fontSize,
                          formatting: previous?.formatting ?? { fontFamily },
                          lineFormats: previous?.lineFormats,
                          signatureCaptionHtml: previous?.signatureCaptionHtml,
                          ...(sameText && {
                            lineText: previous.lineText,
                            blockTextHtml: previous.blockTextHtml,
                            blockTextIncludesAssignee: previous.blockTextIncludesAssignee,
                          }),
                        },
                      };
                    });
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
              {['READY_FORWARD', 'READY_ACKNOWLEDGE'].includes(preview.task.role_code) && (
                <Card variant="outlined" sx={{ p: 2, minWidth: 0 }}>
                  <Stack spacing={1.25}>
                    <Typography component="h2" variant="h6">
                      การส่งต่อหนังสือ
                    </Typography>
                    <Stack spacing={1} sx={documentPersonCardSx}>
                      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Typography variant="subtitle2" sx={{ flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                          {preview.forwardPurpose || preview.task.role_name}
                        </Typography>
                        <WorkStatusChip task={preview.task} tab="pending" />
                      </Stack>
                      <DocumentPerson
                        name={preview.task.assignee_name}
                        description={preview.task.role_name}
                        avatarUrl={preview.task.assignee_id === user?.id ? user?.avatar_url ?? user?.photoURL : undefined}
                      />
                    </Stack>
                  </Stack>
                </Card>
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
                  archive_location: preview.archiveLocation,
                  created_at: preview.createdAt,
                  submitted_at: preview.submittedAt,
                  document_number: preview.issuedNumber ?? null,
                  content: preview.content,
                  workflow: workflow.data?.workflow ?? null,
                }}
              />
            </>
          )}
        </Stack>
      </Box>
      <Dialog
        open={declineOpen}
        onClose={complete.isPending ? undefined : () => setDeclineOpen(false)}
        aria-labelledby="decline-review-title"
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle id="decline-review-title">
          {declineLabel}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <Typography variant="body2">
              {isSignatory || proposalApproval
                ? 'เหตุผลจะแสดงในเส้นทางเอกสาร'
                : 'หนังสือและเหตุผลจะถูกส่งคืนให้ผู้ส่งหนังสือ'}
            </Typography>
            <TextField
              autoFocus
              required
              multiline
              minRows={3}
              fullWidth
              label={declineLabel ? `เหตุผลที่${declineLabel}` : 'เหตุผล'}
              value={declineReason}
              disabled={complete.isPending}
              onChange={(event) => setDeclineReason(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
            {complete.error && <Alert severity="error">{complete.error.message}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={complete.isPending} onClick={() => setDeclineOpen(false)}>
            ยกเลิก
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={!declineReason.trim() || !canComplete || !declineLabel}
            loading={complete.isPending}
            onClick={() => complete.mutate('decline')}
          >
            {isSignatory ? 'ยืนยันปฏิเสธ' : proposalApproval ? 'ยืนยันไม่อนุมัติ' : 'ยืนยันส่งคืน'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(directiveTextEdit)}
        onClose={() => setDirectiveTextEdit(null)}
        aria-labelledby="work-directive-text-title"
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle id="work-directive-text-title">แก้ไขข้อความเกษียน</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {directiveTextEdit?.lines.map(({ key, value }, index) => (
              <TextField
                key={key}
                autoFocus={index === 0}
                fullWidth
                label={`บรรทัดที่ ${index + 1}`}
                value={value}
                onChange={(event) => {
                  const next = event.target.value;
                  setDirectiveTextEdit((current) => current && ({
                    ...current,
                    lines: current.lines.map((line) => line.key === key ? { ...line, value: next } : line),
                  }));
                }}
                slotProps={{ htmlInput: { maxLength: 2000 } }}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDirectiveTextEdit(null)}>ยกเลิก</Button>
          <Button
            variant="contained"
            disabled={!directiveTextEdit || directiveTextEdit.lines.some(({ value }) => !value.trim()) || pending}
            onClick={() => {
              if (!directiveTextEdit) return;
              const { id, lines } = directiveTextEdit;
              const changes = Object.fromEntries(
                lines.filter(({ value, originalText }) => value.trim() !== originalText.trim())
                  .map(({ key, value }) => [key, value.trim()])
              );
              setDirectiveBlocks((current) => {
                const block = current[id];
                if (!block) return current;
                return {
                  ...current,
                  [id]: {
                    ...block,
                    lineText: {
                      ...block.lineText,
                      ...changes,
                    },
                  },
                };
              });
              setDirectiveTextEdit(null);
            }}
          >
            ตกลง
          </Button>
        </DialogActions>
      </Dialog>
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
