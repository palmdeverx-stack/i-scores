import type { ReactNode } from 'react';
import type { UserDocument } from '../document-actions';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';

import { getDocumentDirectiveSteps } from 'src/lib/document-directive-plan';

const plannedTimelineItemSx = {
  position: 'relative',
  minWidth: 0,
  '&::before': {
    content: '""',
    position: 'absolute',
    top: 8,
    left: -24,
    width: 7,
    height: 7,
    borderRadius: '50%',
    bgcolor: 'text.disabled',
  },
} as const;

const statusLabels = {
  reserved: 'จองเลขแล้ว',
  draft: 'ฉบับร่าง',
  submitted: 'อยู่ระหว่างดำเนินการ',
  ready: 'พร้อมใช้งาน',
  cancelled: 'ยกเลิก',
};

const locationLabels = {
  reserved: 'อยู่กับผู้จัดทำ · รอจัดทำเอกสาร',
  draft: 'อยู่กับผู้จัดทำ',
  submitted: 'รอมอบหมายงาน',
  ready: 'ดำเนินการเสร็จแล้ว',
  cancelled: 'สิ้นสุดเส้นทาง · ยกเลิกเอกสาร',
};

const resultLabels = {
  done: 'ดำเนินการแล้ว',
  approved: 'อนุมัติ',
  rejected: 'ไม่อนุมัติ',
  returned: 'ส่งกลับให้แก้ไข',
};

const dateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});
const dueDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' });

type TimelineEvent = {
  id: string;
  title: string;
  date?: string;
  actor?: string;
  actorAvatarUrl?: string | null;
  isDirective?: boolean;
  directiveAuthor?: string | null;
  directiveAuthorAvatarUrl?: string | null;
  detail?: string | null;
  result?: string;
  resultColor?: 'success' | 'error' | 'warning';
  due?: string | null;
  pending?: boolean;
};

function TimelinePerson({
  name,
  avatarUrl,
  label,
  children,
}: {
  name: string;
  avatarUrl?: string | null;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <Stack direction="row" spacing={1} alignItems={children ? 'flex-start' : 'center'} sx={{ minWidth: 0 }}>
      <Avatar
        src={avatarUrl || undefined}
        alt=""
        aria-hidden
        slotProps={{ img: { loading: 'lazy', referrerPolicy: 'no-referrer' } }}
        sx={{ width: 28, height: 28, fontSize: 13, flexShrink: 0 }}
      >
        {name.trim().charAt(0)}
      </Avatar>
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {label && (
          <Typography component="div" variant="caption" color="text.secondary">
            {label}
          </Typography>
        )}
        <Typography variant="body2">{name}</Typography>
        {children && <Stack spacing={0.5} sx={{ mt: 0.25 }}>{children}</Stack>}
      </Box>
    </Stack>
  );
}

function TimelineEventDetails({ event, nested }: { event: TimelineEvent; nested: boolean }) {
  const showDirectiveAuthor = Boolean(event.isDirective && !nested);
  const color = event.pending ? 'warning' : event.resultColor ?? 'success';
  const status = event.pending ? 'รอดำเนินการ' : event.result;

  const metadata = (event.date || event.detail || event.due) && (
    <>
      {event.date && (
        <Typography variant="caption" color="text.secondary">
          {dateTime.format(new Date(event.date))} น.
        </Typography>
      )}
      {event.detail && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          {event.detail}
        </Typography>
      )}
      {event.due && (
        <Typography variant="caption" color="text.secondary">
          กำหนดดำเนินการ {dueDate.format(new Date(event.due))}
        </Typography>
      )}
    </>
  );
  return (
    <Stack spacing={0.75}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" sx={{ flex: '1 1 5rem', minWidth: 0, overflowWrap: 'anywhere' }}>
          {event.title}
        </Typography>
        {status && (
          <Chip label={status} size="small" color={color} variant="soft" sx={{ ml: 'auto' }} />
        )}
      </Stack>
      {showDirectiveAuthor && (
        <TimelinePerson
          label="ผู้เกษียน"
          name={event.directiveAuthor || 'ไม่ระบุ'}
          avatarUrl={event.directiveAuthorAvatarUrl}
        />
      )}
      {event.actor && (
        <TimelinePerson
          label={event.isDirective ? 'ผู้รับผิดชอบ' : undefined}
          name={event.actor}
          avatarUrl={event.actorAvatarUrl}
        >
          {metadata}
        </TimelinePerson>
      )}
      {!event.actor && metadata}
    </Stack>
  );
}

function TimelineBranch({
  event,
  childrenBySource,
  nested = false,
}: {
  event: TimelineEvent;
  nested?: boolean;
  childrenBySource: ReadonlyMap<string, TimelineEvent[]>;
}) {
  const children = childrenBySource.get(event.id);
  return (
    <Box
      component="li"
      sx={{
        position: 'relative',
        minWidth: 0,
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 8,
          left: -24,
          width: 7,
          height: 7,
          borderRadius: '50%',
          bgcolor: `${event.pending ? 'warning' : event.resultColor ?? 'success'}.main`,
        },
      }}
    >
      <TimelineEventDetails event={event} nested={nested} />
      {children?.length ? (
        <Box sx={{ mt: 1.5, pl: { xs: 1, sm: 1.5 }, borderLeft: 1, borderColor: 'divider' }}>
          <Typography variant="caption" color="text.secondary">
            การเกษียน / สั่งการ
          </Typography>
          <Stack component="ul" spacing={1.5} sx={{ m: 0, mt: 0.75, p: 0, pl: 2.5, listStyle: 'none' }}>
            {children.map((child) => (
              <TimelineBranch key={child.id} event={child} childrenBySource={childrenBySource} nested />
            ))}
          </Stack>
        </Box>
      ) : null}
    </Box>
  );
}

export function DocumentWorkflowTimeline({
  document,
  authorName,
  authorAvatarUrl,
  roles,
}: {
  document: Pick<UserDocument, 'content' | 'created_at' | 'document_number' | 'status' | 'submitted_at' | 'title' | 'workflow'>;
  authorName: string;
  authorAvatarUrl?: string | null;
  roles?: { code: string; name: string }[];
}) {
  const tasks = document.workflow ?? [];
  const currentTasks = tasks.filter(({ completed_at }) => !completed_at);
  const events: TimelineEvent[] = [
    {
      id: 'create',
      title: 'สร้างเอกสาร',
      date: document.created_at,
      actor: authorName,
      actorAvatarUrl: authorAvatarUrl,
      detail: document.title,
    },
  ];

  if (document.document_number) {
    events.push({ id: 'number', title: 'เลขที่หนังสือ', detail: document.document_number });
  }

  const taskEvents = tasks.map((task): TimelineEvent & { sourceWorkId?: string | null } => ({
    isDirective: task.role_code.startsWith('DIRECTIVE_'),
    sourceWorkId: task.source_work_id,
    directiveAuthor: task.directive_author_name,
    directiveAuthorAvatarUrl: task.directive_author_avatar_url,
    id: task.id,
    title: task.role_name,
    date: task.completed_at ?? task.created_at,
    actor: task.assignee_name,
    actorAvatarUrl: task.assignee_avatar_url,
    detail: [
      task.role_code.startsWith('DIRECTIVE_') && task.forward_note &&
      task.forward_note.split('\n')[0] === task.role_name
        ? task.forward_note.split('\n').slice(1).join('\n')
        : task.forward_note,
      task.note,
    ].filter(Boolean).join('\n\n'),
    due: task.due_date,
    result: task.result
      ? task.role_code === 'SIGNATORY' && task.result === 'done'
        ? 'ลงนามแล้ว'
        : task.role_code === 'INCOMING_REVIEW' && task.result === 'returned'
          ? 'ไม่รับพิจารณา'
          : resultLabels[task.result]
      : task.role_code === 'CONTACT_GROUP_NOTICE' ? 'แจ้งเพื่อทราบ' : undefined,
    resultColor: task.result === 'rejected' ? 'error' : task.result === 'returned' ? 'warning' : 'success',
    pending: !task.completed_at && task.role_code !== 'CONTACT_GROUP_NOTICE',
  }));
  const datedEvents: TimelineEvent[] = [];
  if (document.submitted_at) {
    datedEvents.push({
      id: 'submit',
      title: 'ส่งเอกสารดำเนินการ',
      date: document.submitted_at,
      actor: authorName,
      actorAvatarUrl: authorAvatarUrl,
    });
  }
  const orphanDirectives: TimelineEvent[] = [];
  const childrenBySource = new Map<string, TimelineEvent[]>();
  const taskIds = new Set(taskEvents.map(({ id }) => id));
  const compareDates = (a: TimelineEvent, b: TimelineEvent) =>
    Date.parse(a.date ?? '') - Date.parse(b.date ?? '');
  taskEvents.sort(compareDates);
  for (const event of taskEvents) {
    if (!event.isDirective) {
      datedEvents.push(event);
    } else if (event.sourceWorkId && event.sourceWorkId !== event.id && taskIds.has(event.sourceWorkId)) {
      const children = childrenBySource.get(event.sourceWorkId) ?? [];
      children.push(event);
      childrenBySource.set(event.sourceWorkId, children);
    } else {
      orphanDirectives.push(event);
    }
  }
  datedEvents.sort(compareDates);
  events.push(...datedEvents);

  const directives = getDocumentDirectiveSteps(document.content?.directivePlan);
  const plannedSigners = document.content?.signers?.filter(
    (signer) =>
      signer.name.trim() &&
      !tasks.some((task) => task.assignee_id === signer.personId && (task.role_code === signer.role || task.role_code === 'SIGNATORY'))
  );

  return (
    <Stack spacing={2.5}>
      <Stack spacing={1.5} sx={{ p: 2, borderRadius: 1.5, bgcolor: 'background.neutral' }}>
        <Box>
          <Typography variant="caption" color="text.secondary">
            สถานะเอกสารปัจจุบัน
          </Typography>
          <Typography variant="subtitle1">{statusLabels[document.status]}</Typography>
        </Box>
        <Divider />
        <Box>
          <Typography variant="caption" color="text.secondary">
            ตำแหน่งปัจจุบันของเอกสาร
          </Typography>
          {document.status === 'submitted' && currentTasks.length > 0 ? (
            currentTasks.map((task) => (
              <Typography key={task.id} variant="body2">
                {task.assignee_name} · {task.role_name}
              </Typography>
            ))
          ) : (
            <Typography variant="body2">
              {document.status === 'submitted' && document.workflow === null
                ? 'ตรวจสอบตำแหน่งไม่ได้'
                : document.status === 'submitted' && tasks.length > 0
                  ? 'รอขั้นตอนถัดไป'
                  : locationLabels[document.status]}
            </Typography>
          )}
        </Box>
      </Stack>
      <Stack
        component="ol"
        spacing={2.5}
        sx={{ m: 0, ml: 0.75, pl: 2.5, listStyle: 'none', borderLeft: 1, borderColor: 'divider' }}
      >
        {events.map((event) => (
          <TimelineBranch key={event.id} event={event} childrenBySource={childrenBySource} />
        ))}
        {!!plannedSigners?.length && (
          <Box component="li" sx={plannedTimelineItemSx}>
            <Typography variant="subtitle2">ผู้ที่ระบุไว้ในเอกสาร</Typography>
            {plannedSigners.map((signer, index) => (
              <Typography
                key={index}
                variant="body2"
                color="text.secondary"
                sx={{ overflowWrap: 'anywhere' }}
              >
                {signer.name} ·{' '}
                {roles?.find(({ code }) => code === signer.role)?.name || signer.role || 'ผู้ลงนาม'}
              </Typography>
            ))}
          </Box>
        )}
        {(orphanDirectives.length > 0 || directives.length > 0) && (
          <Stack component="li" spacing={1} sx={plannedTimelineItemSx}>
            <Typography variant="subtitle2">การเกษียน / สั่งการ</Typography>
            {orphanDirectives.length > 0 && (
              <Stack component="ul" spacing={1.5} sx={{ m: 0, pl: 2.5, listStyle: 'none' }}>
                {orphanDirectives.map((event) => (
                  <TimelineBranch key={event.id} event={event} childrenBySource={childrenBySource} />
                ))}
              </Stack>
            )}
            {directives.map((step) => (
              <Box
                key={step.id}
                sx={{
                  p: 1.25,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  overflowWrap: 'anywhere',
                }}
              >
                <Typography variant="subtitle2">{step.label || 'เกษียนหนังสือ'}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {step.signedByName ? `ผู้เกษียน ${step.signedByName}` : 'ยังไม่ได้ลงชื่อกำกับ'}
                  {step.signedByName && step.signatureDate
                    ? ` · ${dueDate.format(new Date(step.signatureDate))}`
                    : ''}
                </Typography>
                {step.addressee && <Typography variant="body2">เรียน {step.addressee}</Typography>}
                {step.details && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ whiteSpace: 'pre-wrap' }}
                  >
                    {step.details}
                  </Typography>
                )}
              </Box>
            ))}
          </Stack>
        )}
      </Stack>
      {document.workflow === null && (
        <Alert severity="warning">โหลดประวัติงานเอกสารไม่สำเร็จ</Alert>
      )}
    </Stack>
  );
}
