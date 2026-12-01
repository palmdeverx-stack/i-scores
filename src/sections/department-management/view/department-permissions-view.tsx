'use client';

import type { Department } from '../department-management-actions';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Tabs from '@mui/material/Tabs';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import Accordion from '@mui/material/Accordion';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import ToggleButton from '@mui/material/ToggleButton';
import InputAdornment from '@mui/material/InputAdornment';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import CircularProgress from '@mui/material/CircularProgress';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { navData as adminNavData } from 'src/layouts/nav-config-dashboard';
import { navData as teacherNavData } from 'src/layouts/nav-config-teacher';
import { DEPARTMENT_DELEGABLE_PERMISSIONS } from 'src/lib/department-permissions-config';

import { RemixIcon, RiSearch2Line } from 'src/components/remix-icon';

import {
  filterDashboardNav,
  useSchoolSubscription,
} from 'src/sections/school-subscription/use-school-subscription';

import { useAuthContext } from 'src/auth/hooks';

import { listDepartments, updateDepartment } from '../department-management-actions';
import { StaffAccessPermissionsPanel } from '../components/staff-access-permissions-panel';
import { DocumentNumberPermissionsPanel } from '../components/document-number-permissions-panel';

// ----------------------------------------------------------------------

function flattenNav(data: typeof teacherNavData) {
  const flattenItems = (
    items: (typeof teacherNavData)[number]['items'],
    parent?: (typeof teacherNavData)[number]['items'][number]
  ): (typeof teacherNavData)[number]['items'] =>
    items.flatMap((item) => {
      const entry = {
        ...item,
        requiresDepartment: item.requiresDepartment || parent?.requiresDepartment,
        requiresDepartmentPermission:
          item.requiresDepartmentPermission ?? parent?.requiresDepartmentPermission,
      };
      return item.children?.length ? flattenItems(item.children, entry) : [entry];
    });
  return data.flatMap((group) => flattenItems(group.items));
}

// Flatten the actual sidebar configs so this page always reflects what's
// really wired up in the nav, instead of a hand-maintained duplicate.
const teacherMenuItems = flattenNav(teacherNavData);
const adminMenuItems = flattenNav(adminNavData);

const baseMenuItems = teacherMenuItems.filter(
  (item) => !item.requiresDepartment && !item.requiresDepartmentPermission
);

const departmentMenuItems = teacherMenuItems.filter(
  (item) => item.requiresDepartment && !item.requiresDepartmentPermission
);

const PERMISSION_MENU_ITEMS = Object.fromEntries(
  DEPARTMENT_DELEGABLE_PERMISSIONS.map((permission) => [
    permission.key,
    [...teacherMenuItems, ...adminMenuItems].filter(
      (item) => item.requiresDepartmentPermission === permission.key
    ),
  ])
);

const LESSON_PLAN_CREATE_ACTION = 'สร้างแผนใหม่';

function samePermissions(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((key) => set.has(key));
}

const permissionTabDescriptions = [
  'เปิดเมนูให้สมาชิกทุกคนในฝ่ายหรือส่วนงานที่เลือก',
  'ตั้งสิทธิ์เริ่มต้นตามประเภทบุคลากร เช่น ครูหรือเจ้าหน้าที่ธุรการ',
  'ตั้งข้อยกเว้นให้ผู้ใช้รายคน โดยมีผลเหนือสิทธิ์ตามฝ่ายและประเภทบุคลากร',
  'เลือกตำแหน่งที่ออกเลขและจองเลขหนังสือได้',
];

export function DepartmentPermissionsView() {
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const subscription = useSchoolSubscription(user?.school_id);
  const enabledFeatures = subscription.data?.subscription.enabled_features;
  const availableMenuPaths = useMemo(
    () =>
      enabledFeatures &&
      new Set(
        flattenNav(filterDashboardNav([...teacherNavData, ...adminNavData], enabledFeatures)).map(
          ({ path }) => path
        )
      ),
    [enabledFeatures]
  );
  const menuLabel = ({ title, path }: (typeof teacherMenuItems)[number]) =>
    availableMenuPaths && !availableMenuPaths.has(path) ? `${title} · แพ็กเกจยังไม่เปิดใช้` : title;
  const [tab, setTab] = useState(0);
  const [permissionScope, setPermissionScope] = useState<'all' | 'documents'>('all');
  const [query, setQuery] = useState('');
  const [departmentId, setDepartmentId] = useState<string | null>(null);

  const {
    data: departments = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({ queryKey: ['departments'], queryFn: listDepartments });

  const [draft, setDraft] = useState<Record<string, string[]>>({});

  const getPermissions = (department: Department) => draft[department.id] ?? department.permissions;

  const togglePermission = (department: Department, key: string, checked: boolean) => {
    setDraft((previous) => {
      const current = previous[department.id] ?? department.permissions;
      const next = checked
        ? [...new Set([...current, key])]
        : current.filter((permission) => permission !== key);
      return { ...previous, [department.id]: next };
    });
  };

  const dirtyDepartments = departments.filter(
    (department) =>
      draft[department.id] && !samePermissions(draft[department.id], department.permissions)
  );
  const hasChanges = dirtyDepartments.length > 0;
  const selectedDepartment = departments.find(({ id }) => id === departmentId);
  const selectedPermissions = selectedDepartment ? getPermissions(selectedDepartment) : [];
  const keyword = query.trim().toLocaleLowerCase('th');
  const visiblePermissions = DEPARTMENT_DELEGABLE_PERMISSIONS.filter((permission) => {
    if (permissionScope === 'documents' && permission.key !== 'documents.access') return false;
    if (!keyword) return true;
    return [
      permission.label,
      permission.description,
      ...(permission.key === 'teaching.assignments' ? [LESSON_PLAN_CREATE_ACTION] : []),
      ...(PERMISSION_MENU_ITEMS[permission.key] ?? []).map(({ title }) => title),
    ].some((text) => text.toLocaleLowerCase('th').includes(keyword));
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      Promise.all(
        dirtyDepartments.map((department) =>
          updateDepartment(department.id, {
            name: department.name,
            description: department.description ?? '',
            permissions: draft[department.id],
          })
        )
      ),
    onSuccess: async () => {
      setDraft({});
      await queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
  });

  const discardChanges = () => setDraft({});

  return (
    <Container maxWidth={false} sx={{ pb: 5 }}>
      <Box sx={{ mb: 4 }}>
        <Typography component="h1" variant="h3">
          สิทธิ์การใช้งาน
        </Typography>
      </Box>

      <Card variant="outlined" sx={{ mb: 3 }}>
        <Tabs
          value={tab}
          onChange={(_, value: number) => setTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 2 }}
        >
          <Tab
            icon={<RemixIcon icon="solar:users-group-rounded-outline" width={18} />}
            iconPosition="start"
            label="ฝ่ายและส่วนงาน"
          />
          <Tab label="ประเภทบุคลากร" />
          <Tab label="รายบุคคล" />
          <Tab
            icon={<RemixIcon icon="solar:document-text-outline" width={18} />}
            iconPosition="start"
            label="ออกเลขหนังสือ"
          />
        </Tabs>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ px: 2.5, py: 1.5, borderTop: 1, borderColor: 'divider' }}
        >
          {permissionTabDescriptions[tab]}
        </Typography>
      </Card>

      <Box
        sx={{
          gap: 3,
          flexDirection: 'column',
          display: tab === 0 ? 'flex' : 'none',
        }}
      >
        {isError && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => refetch()}>
                ลองอีกครั้ง
              </Button>
            }
          >
            ไม่สามารถโหลดรายการฝ่ายได้
          </Alert>
        )}

        {saveMutation.isError && (
          <Alert severity="error">บันทึกสิทธิ์ไม่สำเร็จ กรุณาลองอีกครั้ง</Alert>
        )}

        {hasChanges && (
          <Alert
            severity="warning"
            variant="outlined"
            sx={{
              flexWrap: { xs: 'wrap', sm: 'nowrap' },
              '& .MuiAlert-action': { ml: { xs: 0, sm: 'auto' } },
            }}
            action={
              <Box sx={{ gap: 1, display: 'flex' }}>
                <Button
                  color="inherit"
                  size="small"
                  onClick={discardChanges}
                  disabled={saveMutation.isPending}
                >
                  ยกเลิก
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => saveMutation.mutate()}
                  loading={saveMutation.isPending}
                >
                  บันทึกการเปลี่ยนแปลง
                </Button>
              </Box>
            }
          >
            มีการแก้ไขสิทธิ์ {dirtyDepartments.length} ฝ่ายที่ยังไม่ได้บันทึก
          </Alert>
        )}

        <Card variant="outlined">
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            sx={{ p: { xs: 2, sm: 2.5 }, borderBottom: 1, borderColor: 'divider' }}
          >
            <Autocomplete
              size="small"
              options={departments}
              value={selectedDepartment ?? null}
              loading={isLoading}
              loadingText="กำลังโหลดฝ่าย…"
              noOptionsText="ไม่พบฝ่าย"
              getOptionKey={({ id }) => id}
              getOptionLabel={({ name }) => name}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              onChange={(_, department) => setDepartmentId(department?.id ?? null)}
              renderInput={(params) => <TextField {...params} label="เลือกฝ่ายหรือส่วนงาน" />}
              sx={{ width: { xs: 1, md: 320 } }}
            />
            <TextField
              size="small"
              label="ค้นหาสิทธิ์หรือเมนู"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <RiSearch2Line />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{ width: { xs: 1, md: 320 } }}
            />
            <ToggleButtonGroup
              exclusive
              size="small"
              value={permissionScope}
              aria-label="กรองสิทธิ์"
              onChange={(_, value: 'all' | 'documents' | null) => {
                if (value) setPermissionScope(value);
              }}
              sx={{ alignSelf: 'flex-start' }}
            >
              <ToggleButton value="all">ทุกสิทธิ์</ToggleButton>
              <ToggleButton value="documents">งานเอกสาร</ToggleButton>
            </ToggleButtonGroup>
          </Stack>

          {isLoading ? (
            <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}>
              <CircularProgress size={28} aria-label="กำลังโหลดฝ่าย" />
            </Box>
          ) : (
            !isError && (
              <>
                <Box sx={{ px: { xs: 2, sm: 2.5 }, pt: 2, pb: 1 }}>
                  <Typography component="h2" variant="h6">
                    {selectedDepartment?.name ?? 'เมนูและสิทธิ์ของครู'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {selectedDepartment
                      ? `เปิด ${DEPARTMENT_DELEGABLE_PERMISSIONS.filter(({ key }) => selectedPermissions.includes(key)).length} สิทธิ์`
                      : 'เลือกฝ่ายหรือส่วนงานเพื่อเปิดหรือปิดสิทธิ์'}
                  </Typography>
                </Box>
                {visiblePermissions.length ? (
                  <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {visiblePermissions.map(({ key, label, description }) => (
                      <Stack
                        component="li"
                        direction="row"
                        key={key}
                        spacing={2}
                        sx={{
                          alignItems: 'flex-start',
                          px: { xs: 2, sm: 2.5 },
                          py: 1.75,
                          '& + &': { borderTop: 1, borderColor: 'divider' },
                        }}
                      >
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="subtitle2">{label}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {description}
                          </Typography>
                          {key === 'teaching.assignments' && (
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                              <strong>{LESSON_PLAN_CREATE_ACTION}</strong> อยู่ในเมนูแผนการสอนของฉัน
                              ครูต้องมีสิทธิ์จัดการวิชาที่สอนและโรงเรียนต้องเปิดฟีเจอร์แผนการสอน
                            </Typography>
                          )}
                          <Box
                            sx={{
                              display: 'flex',
                              gap: 0.75,
                              flexWrap: 'wrap',
                              '&:not(:empty)': { mt: 1 },
                            }}
                          >
                            {(PERMISSION_MENU_ITEMS[key] ?? []).map((item) => (
                              <Chip
                                key={item.path}
                                size="small"
                                variant="soft"
                                label={menuLabel(item)}
                              />
                            ))}
                          </Box>
                        </Box>
                        {selectedDepartment && (
                          <Switch
                            checked={selectedPermissions.includes(key)}
                            disabled={saveMutation.isPending}
                            onChange={(event) =>
                              togglePermission(selectedDepartment, key, event.target.checked)
                            }
                            slotProps={{
                              input: {
                                'aria-label': `สิทธิ์ ${label} ของ ${selectedDepartment.name}`,
                              },
                            }}
                          />
                        )}
                      </Stack>
                    ))}
                  </Box>
                ) : (
                  <Typography color="text.secondary" sx={{ textAlign: 'center', p: 4 }}>
                    ไม่พบสิทธิ์หรือเมนูที่ตรงกับคำค้นหา
                  </Typography>
                )}
              </>
            )
          )}
        </Card>

        <Accordion disableGutters>
          <AccordionSummary
            id="teacher-standard-menus"
            aria-controls="teacher-standard-menus-panel"
            expandIcon={<RemixIcon icon="eva:chevron-down-fill" width={20} />}
          >
            <Typography variant="subtitle2">เมนูพื้นฐานและเมนูตามสังกัดของครู</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={2}>
              {[
                { label: 'เมนูพื้นฐาน', items: baseMenuItems },
                { label: 'เมนูของสมาชิกฝ่าย', items: departmentMenuItems },
              ].map(({ label, items }) => (
                <Box key={label}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    {label}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    {items.map((item) => (
                      <Chip key={item.path} size="small" variant="soft" label={menuLabel(item)} />
                    ))}
                  </Box>
                </Box>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      </Box>

      {tab === 1 && <StaffAccessPermissionsPanel mode="staff_type" />}
      {tab === 2 && <StaffAccessPermissionsPanel mode="individual" />}
      {tab === 3 && <DocumentNumberPermissionsPanel />}
    </Container>
  );
}
