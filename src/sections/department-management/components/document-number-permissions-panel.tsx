'use client';

import type { StaffMasterItem } from 'src/sections/staff-master/staff-master-actions';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import CardHeader from '@mui/material/CardHeader';
import TableContainer from '@mui/material/TableContainer';
import LinearProgress from '@mui/material/LinearProgress';

import { toast } from 'src/components/snackbar';

import { DOCUMENT_NUMBER_PERMISSION_QUERY_KEY } from 'src/sections/documents/use-document-number-permission';
import {
  listStaffPositions,
  updateStaffMasterItem,
  STAFF_POSITIONS_QUERY_KEY,
} from 'src/sections/staff-master/staff-master-actions';

export function DocumentNumberPermissionsPanel() {
  const queryClient = useQueryClient();
  const {
    data: positions = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({ queryKey: STAFF_POSITIONS_QUERY_KEY, queryFn: listStaffPositions });

  const savePermission = useMutation({
    mutationFn: ({ id, allowed }: { id: string; allowed: boolean }) =>
      updateStaffMasterItem(id, { canIssueDocumentNumber: allowed }),
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey: STAFF_POSITIONS_QUERY_KEY });
      queryClient.setQueryData<StaffMasterItem[]>(STAFF_POSITIONS_QUERY_KEY, (items) =>
        items?.map((item) => (item.id === saved.id ? saved : item))
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: STAFF_POSITIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: DOCUMENT_NUMBER_PERMISSION_QUERY_KEY }),
      ]);
      toast.success('บันทึกสิทธิ์ออกเลขแล้ว');
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <Card variant="outlined">
      <CardHeader
        title="ออกเลขและจองเลขเอกสาร"
        subheader="ตั้งค่าสิทธิ์ตามตำแหน่ง ระบบบันทึกทันทีเมื่อเปลี่ยนสวิตช์ สิทธิ์มีผลกับตำแหน่งที่เปิดใช้งาน"
        sx={{ mb: 2 }}
      />
      {isLoading && <LinearProgress />}
      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              ลองอีกครั้ง
            </Button>
          }
        >
          โหลดรายการตำแหน่งไม่สำเร็จ
        </Alert>
      )}
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ตำแหน่ง</TableCell>
              <TableCell>สถานะ</TableCell>
              <TableCell align="center">อนุญาต</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {!isLoading && !isError && positions.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} align="center">
                  ไม่มีรายการตำแหน่ง
                </TableCell>
              </TableRow>
            )}
            {positions.map((position) => (
              <TableRow key={position.id}>
                <TableCell component="th" scope="row">
                  {position.name}
                </TableCell>
                <TableCell>{position.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}</TableCell>
                <TableCell align="center">
                  <Switch
                    checked={position.can_issue_document_number}
                    disabled={savePermission.isPending || isError}
                    onChange={(_, allowed) => savePermission.mutate({ id: position.id, allowed })}
                    slotProps={{
                      input: { 'aria-label': `ออกเลขและจองเลขเอกสารสำหรับ ${position.name}` },
                    }}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}
