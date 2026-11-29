'use client';

import type { DocumentApprovalRoute } from 'src/lib/document-types';
import type { Department } from 'src/sections/department-management/department-management-actions';

import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch, FormProvider, useFormContext } from 'react-hook-form';

import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { DEFAULT_DOCUMENT_APPROVAL_ROUTE, DOCUMENT_NUMBERING_TIMING_LABELS } from 'src/lib/document-types';

import { Field } from 'src/components/hook-form';

import { listDocumentSigners } from 'src/sections/documents/document-actions';
import { listDepartments } from 'src/sections/department-management/department-management-actions';

import { useAuthContext } from 'src/auth/hooks';

function orderDepartmentOptions(departments: Department[]) {
  const ids = new Set(departments.map(({ id }) => id));
  const children = new Map<string | null, Department[]>();
  const options: { id: string; name: string; depth: number; path: string }[] = [];

  for (const department of departments) {
    const parent =
      department.parent_id && ids.has(department.parent_id) ? department.parent_id : null;
    const siblings = children.get(parent) ?? [];
    siblings.push(department);
    children.set(parent, siblings);
  }

  function visit(parent: string | null, names: string[]) {
    for (const { id, name } of children.get(parent) ?? []) {
      const path = [...names, name];
      options.push({ id, name, depth: names.length, path: path.join(' / ') });
      visit(id, path);
    }
  }

  visit(null, []);
  return options;
}

export function InheritedDocumentApprovalRouteFields({
  route,
  officialOrder,
}: {
  route?: DocumentApprovalRoute | null;
  officialOrder: boolean;
}) {
  const form = useForm({
    values: { approvalRoute: { ...DEFAULT_DOCUMENT_APPROVAL_ROUTE, ...route } },
  });
  return (
    <FormProvider {...form}>
      <DocumentApprovalRouteFields officialOrder={officialOrder} readOnly />
    </FormProvider>
  );
}

export function DocumentApprovalRouteFields({
  officialOrder = false,
  readOnly = false,
}: { officialOrder?: boolean; readOnly?: boolean }) {
  const { user } = useAuthContext();
  const { control, setValue } = useFormContext();
  const route = useWatch({ control, name: 'approvalRoute' });
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: listDepartments,
    enabled: route?.destination === 'department',
  });
  const people = useQuery({
    queryKey: ['document-approval-route-people', user?.school_id],
    queryFn: ({ signal }) => listDocumentSigners(signal, { forWork: true }),
    enabled: route?.destination === 'person',
  });
  const departmentOptions = orderDepartmentOptions(departments.data ?? []);

  return (
    <Stack
      component="section"
      aria-label="การออกเลขและเส้นทางเอกสาร"
      spacing={2}
      sx={{ p: 2, borderRadius: 2, bgcolor: 'background.neutral' }}
    >
      <Typography variant="subtitle2">การออกเลขและเส้นทางเอกสาร</Typography>
      <Field.RadioGroup
        name="approvalRoute.numbering"
        label={officialOrder ? 'การออกเลขคำสั่ง' : 'การออกเลขหนังสือ'}
        slotProps={{ wrapper: { disabled: readOnly } }}
        row
        options={[
          { label: 'ไม่ออกเลข', value: 'none' },
          { label: officialOrder ? 'ออกเลขคำสั่ง' : 'ออกเลขกลาง', value: 'issue' },
          { label: officialOrder ? 'ออกเลขคำสั่งตามหน่วยงานเจ้าของเรื่อง' : 'ออกเลขตามหน่วยงานเจ้าของเรื่อง', value: 'department' },
        ]}
      />
      {(route?.numbering === 'issue' || route?.numbering === 'department') && (
        <Field.Select name="approvalRoute.numberingTiming" label="ออกเลขเมื่อใด" required disabled={readOnly}>
          {Object.entries(DOCUMENT_NUMBERING_TIMING_LABELS).filter(([value]) =>
            value !== 'after_proposal' || officialOrder || route?.numberingTiming === value
          ).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </Field.Select>
      )}
      <Typography variant="body2" color="text.secondary">
        กำหนดสิทธิ์{officialOrder ? 'ออกเลขคำสั่ง' : 'ออกเลขหนังสือ'}ได้ใน{' '}
        <Link component={RouterLink} href={paths.admin.accessPermissions}>
          ตั้งค่าสิทธิ์การเข้าถึง
        </Link>
      </Typography>
      <Field.Select
        name="approvalRoute.destination"
        disabled={readOnly}
        label={route?.numberingTiming === 'after_proposal'
          ? 'ปลายทางหลังลงนาม'
          : route?.numberingTiming === 'after_signing' ? 'ปลายทางหลังออกเลข' : 'ปลายทางหลังอนุมัติ'}
        onValueChange={(value) => {
          if (value !== 'department') setValue('approvalRoute.departmentId', '');
          if (value !== 'person') setValue('approvalRoute.personId', '');
        }}
      >
        <MenuItem value="manual">กำหนดภายหลัง</MenuItem>
        <MenuItem value="close">ปิดเรื่องและแจ้งผู้จัดทำ</MenuItem>
        <MenuItem value="author">ส่งคืนผู้จัดทำ</MenuItem>
        <MenuItem value="department">ส่งให้ฝ่ายหรือส่วนงาน</MenuItem>
        <MenuItem value="person">ส่งให้ผู้รับผิดชอบ</MenuItem>
      </Field.Select>
      {route?.destination === 'department' && (
        <Field.Select
          name="approvalRoute.departmentId"
          label="ฝ่ายหรือส่วนงานปลายทาง"
          required
          disabled={readOnly || !departments.data}
          slotProps={{
            select: {
              renderValue: (value) =>
                departmentOptions.find(({ id }) => id === value)?.path ?? 'ฝ่ายที่บันทึกไว้',
              MenuProps: {
                anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                transformOrigin: { vertical: 'top', horizontal: 'left' },
                slotProps: { paper: { sx: { maxHeight: 'min(280px, 45dvh)' } } },
              },
            },
          }}
        >
          {route.departmentId && !departments.data?.some(({ id }) => id === route.departmentId) && (
            <MenuItem value={route.departmentId} disabled>
              ฝ่ายที่บันทึกไว้
            </MenuItem>
          )}
          {departmentOptions.map(({ id, name, depth }) => (
            <MenuItem
              key={id}
              value={id}
              sx={{
                pl: 2 + Math.min(depth, 6) * 2.5,
                whiteSpace: 'normal',
                overflowWrap: 'anywhere',
              }}
            >
              {depth ? `↳ ${name}` : name}
            </MenuItem>
          ))}
        </Field.Select>
      )}
      {route?.destination === 'person' && (
        <Field.Select
          name="approvalRoute.personId"
          label="ผู้รับผิดชอบ"
          required
          disabled={readOnly || !people.data}
        >
          {route.personId && !people.data?.some(({ id }) => id === route.personId) && (
            <MenuItem value={route.personId} disabled>
              ผู้รับผิดชอบที่บันทึกไว้
            </MenuItem>
          )}
          {people.data?.map(({ id, name }) => (
            <MenuItem key={id} value={id}>
              {name}
            </MenuItem>
          ))}
        </Field.Select>
      )}
      {((route?.destination === 'department' && departments.isError) ||
        (route?.destination === 'person' && people.isError)) && (
        <Alert severity="error">โหลดรายชื่อฝ่ายหรือผู้รับผิดชอบไม่สำเร็จ</Alert>
      )}
    </Stack>
  );
}
