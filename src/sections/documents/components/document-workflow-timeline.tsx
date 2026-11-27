import type { UserDocument } from '../document-actions';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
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
  detail?: string | null;
  result?: string;
  due?: string | null;
  pending?: boolean;
};

export function DocumentWorkflowTimeline({
  document,
  authorName,
  roles,
}: {
  document: UserDocument;
  authorName: string;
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
      detail: document.title,
    },
  ];

  if (document.document_number) {
    events.push({ id: 'number', title: 'เลขที่หนังสือ', detail: document.document_number });
  }

  const datedEvents: TimelineEvent[] = tasks.map((task) => ({
    id: task.id,
    title: task.role_name,
    date: task.completed_at ?? task.created_at,
    actor: task.assignee_name,
    detail: task.note,
    due: task.due_date,
    result: task.result
      ? task.role_code === 'SIGNATORY' && task.result === 'done'
        ? 'ลงนามแล้ว'
        : resultLabels[task.result]
      : undefined,
    pending: !task.completed_at,
  }));
  if (document.submitted_at) {
    datedEvents.push({
      id: 'submit',
      title: 'ส่งเอกสารดำเนินการ',
      date: document.submitted_at,
      actor: authorName,
    });
  }
  datedEvents.sort((a, b) => Date.parse(a.date ?? '') - Date.parse(b.date ?? ''));
  events.push(...datedEvents);

  const directives = getDocumentDirectiveSteps(document.content?.directivePlan);
  const plannedSigners = document.content?.signers?.filter(
    (signer) =>
      signer.name.trim() &&
      !tasks.some((task) => task.assignee_id === signer.personId && task.role_code === signer.role)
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
        {document.status === 'submitted' && currentTasks.length > 0 && (
          <>
            <Divider />
            <Box>
              <Typography variant="caption" color="text.secondary">
                ผู้รับผิดชอบปัจจุบัน
              </Typography>
              {currentTasks.map((task) => (
                <Typography key={task.id} variant="body2">
                  {task.assignee_name} · {task.role_name}
                </Typography>
              ))}
            </Box>
          </>
        )}
      </Stack>
      <Stack
        component="ol"
        spacing={2.5}
        sx={{ m: 0, ml: 0.75, pl: 2.5, listStyle: 'none', borderLeft: 1, borderColor: 'divider' }}
      >
        {events.map((event) => (
          <Box key={event.id} component="li" sx={{ position: 'relative', minWidth: 0 }}>
            <Box
              aria-hidden
              sx={{
                position: 'absolute',
                top: 8,
                left: -24,
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor: event.pending ? 'warning.main' : 'success.main',
              }}
            />
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="subtitle2">{event.title}</Typography>
              {event.pending && (
                <Chip label="รอดำเนินการ" size="small" color="warning" variant="soft" />
              )}
            </Stack>
            {event.date && (
              <Typography variant="caption" color="text.secondary">
                {dateTime.format(new Date(event.date))} น.
              </Typography>
            )}
            {(event.actor || event.detail || event.result || event.due) && (
              <Stack
                spacing={0.5}
                sx={{
                  mt: 1,
                  p: 1.25,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  overflowWrap: 'anywhere',
                }}
              >
                {event.actor && <Typography variant="body2">{event.actor}</Typography>}
                {event.result && <Typography variant="subtitle2">{event.result}</Typography>}
                {event.detail && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ whiteSpace: 'pre-wrap' }}
                  >
                    {event.detail}
                  </Typography>
                )}
                {event.due && (
                  <Typography variant="caption" color="text.secondary">
                    กำหนดดำเนินการ {dueDate.format(new Date(event.due))}
                  </Typography>
                )}
              </Stack>
            )}
          </Box>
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
        {directives.length > 0 && (
          <Stack component="li" spacing={1} sx={plannedTimelineItemSx}>
            <Typography variant="subtitle2">การเกษียนหนังสือ</Typography>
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
