'use client';

import type { Department } from '../department-management-actions';

import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { Fragment, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import TableContainer from '@mui/material/TableContainer';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { RemixIcon } from 'src/components/remix-icon';
import { Form, Field } from 'src/components/hook-form';

import {
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  removeDepartmentMember,
  updateDepartmentMemberRole,
} from '../department-management-actions';

const workSchema = z.object({
  name: z.string().trim().min(1, 'กรุณากรอกชื่อส่วนงาน'),
  description: z.string().trim(),
});

export function DepartmentWorkList({
  departmentId,
  onAddMember,
}: {
  departmentId: string;
  onAddMember: (work: Pick<Department, 'id' | 'name'>) => void;
}) {
  const client = useQueryClient();
  const [editor, setEditor] = useState<{ item?: Department } | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);
  const [membersOf, setMembersOf] = useState<string | null>(null);
  const departments = useQuery({ queryKey: ['departments'], queryFn: listDepartments });
  const work = departments.data?.filter(({ parent_id }) => parent_id === departmentId) ?? [];
  const [removingMember, setRemovingMember] = useState<{
    workId: string;
    workName: string;
    memberId: string;
    name: string;
  } | null>(null);
  const updateRole = useMutation({
    mutationFn: ({
      workId,
      memberId,
      role,
    }: {
      workId: string;
      memberId: string;
      role: 'head' | 'member';
    }) => updateDepartmentMemberRole(workId, memberId, role),
    onSuccess: async (_, { workId }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['departments'] }),
        client.invalidateQueries({ queryKey: ['department-members', workId] }),
      ]);
    },
  });
  const removeMember = useMutation({
    mutationFn: ({ workId, memberId }: NonNullable<typeof removingMember>) =>
      removeDepartmentMember(workId, memberId),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['departments'] }),
        client.invalidateQueries({ queryKey: ['department-members'] }),
      ]);
      setRemovingMember(null);
    },
  });

  const methods = useForm({
    resolver: zodResolver(workSchema),
    defaultValues: { name: '', description: '' },
  });

  const save = useMutation({
    mutationFn: (values: z.infer<typeof workSchema>) =>
      editor?.item
        ? updateDepartment(editor.item.id, values)
        : createDepartment({ ...values, parentId: departmentId }),
    onSuccess: async (item) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['departments'] }),
        client.invalidateQueries({ queryKey: ['department-members', item.id] }),
      ]);
      setEditor(null);
    },
  });
  const remove = useMutation({
    mutationFn: deleteDepartment,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['departments'] });
      setDeleting(null);
    },
  });

  function openEditor(item?: Department) {
    save.reset();
    methods.reset({ name: item?.name ?? '', description: item?.description ?? '' });
    setEditor({ item });
  }

  return (
    <Card component="section" variant="outlined" aria-label="งานในฝ่าย" sx={{ mb: 3 }}>
      <Stack
        direction="row"
        spacing={2}
        alignItems="center"
        justifyContent="space-between"
        sx={{ p: 2.5 }}
      >
        <Typography component="h2" variant="h6">
          งานในฝ่าย
        </Typography>
        <Button
          variant="outlined"
          startIcon={<RemixIcon icon="mingcute:add-line" />}
          onClick={() => openEditor()}
          disabled={!departments.data?.some(({ id }) => id === departmentId)}
        >
          เพิ่มส่วนงาน
        </Button>
      </Stack>

      {departments.isError && (
        <Alert
          severity="error"
          action={<Button onClick={() => departments.refetch()}>ลองอีกครั้ง</Button>}
        >
          โหลดส่วนงานไม่สำเร็จ
        </Alert>
      )}

      {work.length > 0 ? (
        <TableContainer>
          <Table size="small" aria-label="รายการส่วนงาน">
            <TableHead>
              <TableRow>
                <TableCell>ส่วนงาน</TableCell>
                <TableCell>สมาชิก</TableCell>
                <TableCell align="right">จัดการ</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {work.map((item) => (
                <Fragment key={item.id}>
                  <TableRow hover>
                    <TableCell component="th" scope="row" sx={{ overflowWrap: 'anywhere' }}>
                      <Link
                        component={RouterLink}
                        href={paths.admin.department.detail(item.id)}
                        variant="subtitle2"
                        underline="hover"
                      >
                        {item.name}
                      </Link>
                      {item.description && (
                        <Typography variant="body2" color="text.secondary">
                          {item.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        aria-label={`${membersOf === item.id ? 'ซ่อน' : 'ดู'}สมาชิก ${item.name} ${item.members.length} คน`}
                        aria-expanded={membersOf === item.id}
                        aria-controls={
                          membersOf === item.id ? `work-members-${item.id}` : undefined
                        }
                        onClick={() =>
                          setMembersOf((current) => (current === item.id ? null : item.id))
                        }
                        endIcon={
                          <RemixIcon
                            icon={
                              membersOf === item.id
                                ? 'eva:chevron-up-fill'
                                : 'eva:chevron-down-fill'
                            }
                            width={18}
                          />
                        }
                      >
                        {item.members.length} คน
                      </Button>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        onClick={() => onAddMember({ id: item.id, name: item.name })}
                      >
                        เพิ่มสมาชิก
                      </Button>
                      <IconButton
                        aria-label={`แก้ไข ${item.name}`}
                        onClick={() => openEditor(item)}
                      >
                        <RemixIcon icon="solar:pen-bold" width={18} />
                      </IconButton>
                      <IconButton
                        aria-label={`ลบ ${item.name}`}
                        color="error"
                        onClick={() => {
                          remove.reset();
                          setDeleting(item);
                        }}
                      >
                        <RemixIcon icon="solar:trash-bin-trash-bold" width={18} />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                  {membersOf === item.id && (
                    <TableRow>
                      <TableCell
                        id={`work-members-${item.id}`}
                        colSpan={3}
                        sx={{ pl: { xs: 2, sm: 3 }, py: 0.75, bgcolor: 'background.neutral' }}
                      >
                        {updateRole.error && updateRole.variables?.workId === item.id && (
                          <Alert severity="error" sx={{ mb: 1 }}>
                            {updateRole.error.message}
                          </Alert>
                        )}
                        {item.members.length ? (
                          <Stack
                            component="ul"
                            aria-label={`สมาชิก ${item.name}`}
                            sx={{
                              m: 0,
                              pl: 1.5,
                              pr: 0,
                              listStyle: 'none',
                              borderLeft: 1,
                              borderColor: 'divider',
                              '& > li + li': { borderTop: 1, borderColor: 'divider' },
                            }}
                          >
                            {item.members.map(({ id, teacher, role_in_department }) => {
                              const name =
                                [teacher.first_name, teacher.last_name].filter(Boolean).join(' ') ||
                                'ไม่ระบุชื่อ';
                              return (
                                <Stack
                                  key={id}
                                  component="li"
                                  direction="row"
                                  spacing={1}
                                  useFlexGap
                                  alignItems="center"
                                  justifyContent="space-between"
                                  sx={{ py: 0.75, flexWrap: 'wrap' }}
                                >
                                  <Stack
                                    direction="row"
                                    spacing={1.25}
                                    alignItems="center"
                                    sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
                                  >
                                    <Avatar
                                      src={teacher.avatar_url ?? undefined}
                                      alt=""
                                      sx={{ width: 32, height: 32, fontSize: 14, flexShrink: 0 }}
                                    >
                                      {teacher.first_name?.trim().charAt(0) ||
                                        teacher.last_name?.trim().charAt(0) ||
                                        '?'}
                                    </Avatar>
                                    <Stack
                                      direction="row"
                                      alignItems="center"
                                      useFlexGap
                                      sx={{ flexWrap: 'wrap', gap: 0.75 }}
                                    >
                                      <Typography variant="subtitle2">{name}</Typography>
                                      <Chip
                                        size="small"
                                        variant="soft"
                                        color={
                                          role_in_department === 'head' ? 'primary' : 'default'
                                        }
                                        label={
                                          role_in_department === 'head'
                                            ? 'หัวหน้าส่วนงาน'
                                            : 'สมาชิก'
                                        }
                                      />
                                    </Stack>
                                  </Stack>
                                  <Stack
                                    direction="row"
                                    alignItems="center"
                                    sx={{ flexShrink: 0, ml: 'auto' }}
                                  >
                                    <Button
                                      size="small"
                                      disabled={updateRole.isPending || removeMember.isPending}
                                      onClick={() =>
                                        updateRole.mutate({
                                          workId: item.id,
                                          memberId: id,
                                          role: role_in_department === 'head' ? 'member' : 'head',
                                        })
                                      }
                                    >
                                      {role_in_department === 'head'
                                        ? 'ลดเป็นสมาชิก'
                                        : 'ตั้งเป็นหัวหน้างาน'}
                                    </Button>
                                    <IconButton
                                      color="error"
                                      sx={{ flexShrink: 0 }}
                                      aria-label={`ถอด ${name} ออกจาก ${item.name}`}
                                      title="ถอดสมาชิก"
                                      onClick={() => {
                                        removeMember.reset();
                                        setRemovingMember({
                                          workId: item.id,
                                          workName: item.name,
                                          memberId: id,
                                          name,
                                        });
                                      }}
                                    >
                                      <RemixIcon icon="solar:trash-bin-trash-bold" width={18} />
                                    </IconButton>
                                  </Stack>
                                </Stack>
                              );
                            })}
                          </Stack>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            ยังไม่มีสมาชิกในส่วนงานนี้
                          </Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        !departments.isError && (
          <Typography color="text.secondary" align="center" sx={{ px: 2, pb: 3 }}>
            {departments.isPending ? 'กำลังโหลดส่วนงาน…' : 'ยังไม่มีส่วนงาน'}
          </Typography>
        )
      )}

      <Dialog
        open={Boolean(removingMember)}
        onClose={() => !removeMember.isPending && setRemovingMember(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>ถอดสมาชิกออกจากส่วนงาน</DialogTitle>
        <DialogContent>
          <Typography>
            ถอด “{removingMember?.name}” ออกจาก “{removingMember?.workName}” หรือไม่
          </Typography>
          {removeMember.error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {removeMember.error.message}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            color="inherit"
            disabled={removeMember.isPending}
            onClick={() => setRemovingMember(null)}
          >
            ยกเลิก
          </Button>
          <Button
            color="error"
            variant="contained"
            loading={removeMember.isPending}
            onClick={() => removingMember && removeMember.mutate(removingMember)}
          >
            ถอดสมาชิก
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(editor)}
        onClose={() => !save.isPending && setEditor(null)}
        fullWidth
        maxWidth="xs"
      >
        <Form methods={methods} onSubmit={methods.handleSubmit((values) => save.mutate(values))}>
          <DialogTitle>{editor?.item ? 'แก้ไขส่วนงาน' : 'เพิ่มส่วนงาน'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {save.error && <Alert severity="error">{save.error.message}</Alert>}
              <Field.Text
                name="name"
                label="ชื่อส่วนงาน"
                autoFocus
                required
                disabled={save.isPending}
              />
              <Field.Text
                name="description"
                label="คำอธิบาย"
                multiline
                minRows={2}
                disabled={save.isPending}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button color="inherit" disabled={save.isPending} onClick={() => setEditor(null)}>
              ยกเลิก
            </Button>
            <Button type="submit" variant="contained" loading={save.isPending}>
              บันทึก
            </Button>
          </DialogActions>
        </Form>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onClose={() => !remove.isPending && setDeleting(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>ลบส่วนงาน</DialogTitle>
        <DialogContent>
          <Typography>ลบส่วนงาน “{deleting?.name}” และการเป็นสมาชิกในส่วนงานนี้หรือไม่</Typography>
          {remove.error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {remove.error.message}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button color="inherit" disabled={remove.isPending} onClick={() => setDeleting(null)}>
            ยกเลิก
          </Button>
          <Button
            color="error"
            variant="contained"
            loading={remove.isPending}
            onClick={() => deleting && remove.mutate(deleting.id)}
          >
            ลบส่วนงาน
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
