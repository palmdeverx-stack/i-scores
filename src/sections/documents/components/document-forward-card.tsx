'use client';

import type { ReactNode } from 'react';
import type { UserDocument } from '../document-actions';
import type { DocumentArchiveLocation, ArchivedDocumentLocation } from '../document-archive-schema';

import { z } from 'zod';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Menu from '@mui/material/Menu';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';

import { toast } from 'src/components/snackbar';
import { Field } from 'src/components/hook-form';
import { RiAddLine, RemixIcon, RiMore2Line, RiPencilLine } from 'src/components/remix-icon';

import { listDocumentSigners } from '../document-actions';
import { documentArchiveLabels, DocumentArchiveLocationSchema } from '../document-archive-schema';
import {
  getDocumentWorkResultLabel,
  getDocumentForwardingStatus,
} from '../document-workflow-decisions';

const schema = z.object({
  target: z.enum(['person', 'department', 'acknowledge']),
  recipientId: z.uuid('กรุณาเลือกผู้รับ'),
  purpose: z.string().trim().min(1, 'กรุณาระบุวัตถุประสงค์').max(1000),
});

type DepartmentOption = { id: string; name: string; parent_id: string | null };
type ForwardValues = z.infer<typeof schema>;

const targetLabels: Record<ForwardValues['target'], string> = {
  person: 'ส่งต่อให้บุคลากร',
  department: 'ส่งต่อให้ฝ่ายหรือส่วนงาน',
  acknowledge: 'แจ้งเวียนให้รับทราบ',
};

function orderDepartmentOptions(departments: DepartmentOption[]) {
  const ids = new Set(departments.map(({ id }) => id));
  const children = new Map<string | null, DepartmentOption[]>();
  const ordered: (DepartmentOption & { depth: number })[] = [];
  const visited = new Set<string>();

  for (const department of departments) {
    const parent =
      department.parent_id && ids.has(department.parent_id) ? department.parent_id : null;
    const siblings = children.get(parent) ?? [];
    siblings.push(department);
    children.set(parent, siblings);
  }

  function visit(department: DepartmentOption, depth: number) {
    if (visited.has(department.id)) return;
    visited.add(department.id);
    ordered.push({ ...department, depth });
    children.get(department.id)?.forEach((child) => visit(child, depth + 1));
  }

  children.get(null)?.forEach((root) => visit(root, 0));
  departments.forEach((item) => visit(item, 0));
  return ordered;
}

export function DocumentForwardCard({
  document,
  schoolId,
  actionContainer,
}: {
  document: UserDocument;
  schoolId: string;
  actionContainer: HTMLDivElement | null;
}) {
  const [open, setOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveSelection, setArchiveSelection] = useState<DocumentArchiveLocation | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [selection, setSelection] = useState<(ForwardValues & { recipientName: string }) | null>(
    null
  );
  const client = useQueryClient();
  const archiveForm = useForm<DocumentArchiveLocation>({
    resolver: zodResolver(DocumentArchiveLocationSchema),
    defaultValues: { building: '', floor: '', room: '', other: '' },
  });
  const archive = useMutation({
    mutationFn: async (location: DocumentArchiveLocation): Promise<ArchivedDocumentLocation> => {
      const response = await fetch('/api/documents/work', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'archive-ready', documentId: document.id, location }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message ?? 'จัดเก็บหนังสือไม่สำเร็จ');
      return body.location;
    },
    onSuccess: () => {
      toast.success('จัดเก็บหนังสือแล้ว');
      void Promise.all([
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['document-work'] }),
      ]);
    },
  });
  const archived = document.archive_location ?? archive.data;
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      target: 'person',
      recipientId: '',
      purpose: '',
    },
  });
  const target = useWatch({ control: form.control, name: 'target' });
  const department = target === 'department';
  const departments = useQuery({
    queryKey: ['document-forward-departments', schoolId],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/documents/department-options', {
        signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('โหลดรายชื่อฝ่ายหรือส่วนงานไม่สำเร็จ');
      const { items }: { items: DepartmentOption[] } = await response.json();
      return orderDepartmentOptions(items);
    },
    enabled: open && department && Boolean(schoolId),
  });
  const people = useQuery({
    queryKey: ['document-directive-assignees', schoolId],
    queryFn: ({ signal }) => listDocumentSigners(signal, { forWork: true }),
    enabled: open && !department,
  });
  const options = department ? departments : people;
  const forwarding = useMutation({
    mutationFn: async (values: z.infer<typeof schema>) => {
      const response = await fetch('/api/documents/work', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'forward-ready',
          documentId: document.id,
          recipientId: values.recipientId,
          recipientType: values.target === 'department' ? 'department' : 'person',
          mode: values.target === 'acknowledge' ? 'acknowledge' : 'forward',
          purpose: values.purpose,
        }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message ?? 'ส่งต่อหนังสือไม่สำเร็จ');
      }
    },
    onSuccess: () => {
      setSelection(null);
      form.reset();
      toast.success('ส่งหนังสือแล้ว');
      void Promise.all([
        client.invalidateQueries({ queryKey: ['my-document'] }),
        client.invalidateQueries({ queryKey: ['my-documents'] }),
        client.invalidateQueries({ queryKey: ['document-work'] }),
      ]);
    },
  });
  const tasks = document.workflow?.filter(
    ({ role_code }) => role_code === 'READY_FORWARD' || role_code === 'READY_ACKNOWLEDGE'
  );
  const canArchive = getDocumentForwardingStatus(tasks ?? []) === 'completed';
  const location = archived ?? archiveSelection;

  const openDialog = () => {
    form.reset(selection ?? undefined, { keepDefaultValues: true });
    setOpen(true);
  };

  return (
    <Stack spacing={2}>
      <Card variant="outlined" sx={{ p: 2, minWidth: 0 }}>
        <Stack spacing={1.25}>
          <Stack
            direction="row"
            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
          >
            <Typography variant="h6" component="h2">
              การส่งต่อหนังสือ
            </Typography>
            {!selection && !archived && (
              <Button
                type="button"
                size="small"
                startIcon={<RiAddLine size={18} />}
                aria-haspopup="dialog"
                onClick={openDialog}
                disabled={archive.isPending}
              >
                เพิ่ม
              </Button>
            )}
          </Stack>
          {actionContainer &&
            !archived &&
            createPortal(
              <Stack direction="row" spacing={1}>
                <Button
                  type="button"
                  variant="contained"
                  disabled={!selection || archive.isPending}
                  loading={forwarding.isPending}
                  onClick={() => selection && forwarding.mutate(selection)}
                >
                  ดำเนินการ
                </Button>
                {canArchive && (
                  <Button
                    type="button"
                    variant="contained"
                    disabled={!archiveSelection || Boolean(selection) || forwarding.isPending}
                    loading={archive.isPending}
                    onClick={() => archiveSelection && archive.mutate(archiveSelection)}
                  >
                    จัดเก็บ
                  </Button>
                )}
              </Stack>,
              actionContainer
            )}
          {selection && !archived && (
            <ForwardEntry
              subject={selection.purpose}
              recipient={selection.recipientName}
              avatarUrl={
                selection.target !== 'department'
                  ? people.data?.find(({ id }) => id === selection.recipientId)?.avatarUrl
                  : undefined
              }
              department={selection.target === 'department'}
              detail={`${targetLabels[selection.target]} · รอส่ง`}
              action={
                <IconButton
                  size="small"
                  aria-label="เมนูรายการส่งต่อหนังสือ"
                  aria-haspopup="menu"
                  aria-expanded={Boolean(menuAnchor)}
                  disabled={forwarding.isPending}
                  onClick={(event) => setMenuAnchor(event.currentTarget)}
                >
                  <RiMore2Line size={18} />
                </IconButton>
              }
            />
          )}
          {forwarding.error && <Alert severity="error">{forwarding.error.message}</Alert>}
          {tasks?.map((task) => (
            <ForwardEntry
              key={task.id}
              subject={task.forward_note || task.role_name}
              recipient={task.assignee_name}
              avatarUrl={task.assignee_avatar_url}
              department={!task.assignee_id}
              detail={task.role_name}
              action={
                <Chip
                  size="small"
                  variant="soft"
                  color={task.completed_at ? 'success' : 'warning'}
                  label={getDocumentWorkResultLabel(task) ?? 'รอดำเนินการ'}
                />
              }
            />
          ))}
        </Stack>
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              openDialog();
            }}
          >
            <RiPencilLine size={18} />
            แก้ไข
          </MenuItem>
          <MenuItem
            sx={{ color: 'error.main' }}
            onClick={() => {
              setMenuAnchor(null);
              setSelection(null);
              forwarding.reset();
            }}
          >
            <RemixIcon icon="solar:trash-bin-trash-linear" width={18} />
            ลบรายการ
          </MenuItem>
        </Menu>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          fullWidth
          maxWidth="sm"
          aria-labelledby="forward-ready-document-title"
        >
          <DialogTitle id="forward-ready-document-title">การส่งต่อหนังสือ</DialogTitle>
          <FormProvider {...form}>
            <Stack
              component="form"
              noValidate
              onSubmit={(event) => {
                event.stopPropagation();
                void form.handleSubmit((values) => {
                  const recipient = options.data?.find(({ id }) => id === values.recipientId);
                  if (!recipient) {
                    form.setError('recipientId', { message: 'กรุณาเลือกผู้รับ' });
                    return;
                  }
                  setSelection({ ...values, recipientName: recipient.name });
                  forwarding.reset();
                  setOpen(false);
                })(event);
              }}
            >
              <DialogContent dividers>
                <Stack spacing={2} sx={{ pt: 1 }}>
                  <Field.Select
                    name="target"
                    label="การดำเนินการ"
                    onValueChange={() => form.setValue('recipientId', '')}
                  >
                    {Object.entries(targetLabels).map(([value, label]) => (
                      <MenuItem key={value} value={value}>
                        {label}
                      </MenuItem>
                    ))}
                  </Field.Select>
                  <Field.Select
                    name="recipientId"
                    label={department ? 'ฝ่ายหรือส่วนงาน' : 'ผู้รับหนังสือ'}
                    required
                    disabled={options.isPending || options.isError}
                    helperText={options.isPending ? 'กำลังโหลดรายชื่อ…' : undefined}
                  >
                    {department
                      ? departments.data?.map(({ id, name, depth }) => (
                          <MenuItem key={id} value={id} sx={{ pl: 2 + depth * 3 }}>
                            {name}
                          </MenuItem>
                        ))
                      : people.data?.map(({ id, name }) => (
                          <MenuItem key={id} value={id}>
                            {name}
                          </MenuItem>
                        ))}
                  </Field.Select>
                  <Field.Text name="purpose" label="วัตถุประสงค์" multiline minRows={3} required />
                  {options.isError && (
                    <Alert
                      severity="error"
                      action={
                        <Button type="button" onClick={() => void options.refetch()}>
                          ลองใหม่
                        </Button>
                      }
                    >
                      {options.error.message}
                    </Alert>
                  )}
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button type="button" onClick={() => setOpen(false)}>
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={options.isPending || options.isError}
                >
                  ตกลง
                </Button>
              </DialogActions>
            </Stack>
          </FormProvider>
        </Dialog>
      </Card>
      {(canArchive || archived) && (
        <Card variant="outlined" sx={{ p: 2, minWidth: 0 }}>
          <Stack spacing={1.25}>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
            >
              <Typography component="h2" variant="h6">
                จัดเก็บหนังสือ
              </Typography>
              {archived ? (
                <Chip size="small" variant="soft" color="success" label="จัดเก็บแล้ว" />
              ) : (
                <Button
                  type="button"
                  size="small"
                  aria-haspopup="dialog"
                  disabled={archive.isPending || forwarding.isPending}
                  startIcon={<RiAddLine size={18} />}
                  onClick={() => {
                    archiveForm.reset(archiveSelection ?? undefined, { keepDefaultValues: true });
                    setArchiveOpen(true);
                  }}
                >
                  {archiveSelection ? 'แก้ไข' : 'เพิ่ม'}
                </Button>
              )}
            </Stack>
            {location && (
              <Stack spacing={0.75}>
                {(Object.keys(documentArchiveLabels) as (keyof DocumentArchiveLocation)[]).map(
                  (key) =>
                    location[key] && (
                      <Stack
                        key={key}
                        direction="row"
                        sx={{ justifyContent: 'space-between', gap: 1 }}
                      >
                        <Typography variant="body2" color="text.secondary">
                          {documentArchiveLabels[key]}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 600, overflowWrap: 'anywhere', minWidth: 0 }}
                        >
                          {location[key]}
                        </Typography>
                      </Stack>
                    )
                )}
              </Stack>
            )}
            {archive.error && <Alert severity="error">{archive.error.message}</Alert>}
          </Stack>
        </Card>
      )}
      <Dialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        fullWidth
        maxWidth="sm"
        aria-labelledby="document-archive-title"
      >
        <DialogTitle id="document-archive-title">สถานที่จัดเก็บหนังสือ</DialogTitle>
        <FormProvider {...archiveForm}>
          <Stack
            component="form"
            noValidate
            onSubmit={(event) => {
              event.stopPropagation();
              void archiveForm.handleSubmit((values) => {
                setArchiveSelection(values);
                archive.reset();
                setArchiveOpen(false);
              })(event);
            }}
          >
            <DialogContent dividers>
              <Stack spacing={2} sx={{ pt: 1 }}>
                {(Object.keys(documentArchiveLabels) as (keyof DocumentArchiveLocation)[]).map(
                  (key) => (
                    <Field.Text key={key} name={key} label={documentArchiveLabels[key]} />
                  )
                )}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button type="button" onClick={() => setArchiveOpen(false)}>
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained">
                ตกลง
              </Button>
            </DialogActions>
          </Stack>
        </FormProvider>
      </Dialog>
    </Stack>
  );
}

function ForwardEntry({
  subject,
  recipient,
  avatarUrl,
  department,
  detail,
  action,
}: {
  subject: string;
  recipient?: string | null;
  avatarUrl?: string | null;
  department: boolean;
  detail: string;
  action: ReactNode;
}) {
  return (
    <Stack spacing={1} sx={{ p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography
          variant="subtitle2"
          sx={{ flex: 1, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
        >
          {subject}
        </Typography>
        {action}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Avatar
          src={avatarUrl || undefined}
          alt=""
          aria-hidden
          slotProps={{ img: { loading: 'lazy', referrerPolicy: 'no-referrer' } }}
          sx={{ width: 24, height: 24 }}
        >
          {department ? <RemixIcon icon="ri:building-line" width={14} /> : undefined}
        </Avatar>
        <Stack sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <Typography variant="body2">{recipient}</Typography>
          <Typography variant="caption" color="text.secondary">
            {detail}
          </Typography>
        </Stack>
      </Stack>
    </Stack>
  );
}
