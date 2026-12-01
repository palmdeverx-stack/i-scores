'use client';

import type { LessonPlan, LessonPlanInput, LessonPlanStatus } from '../lesson-plan-actions';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import LinearProgress from '@mui/material/LinearProgress';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { hasWorkspacePermission } from 'src/lib/workspace-access';

import { toast } from 'src/components/snackbar';
import { RemixIcon } from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { LessonPlanDocumentCard } from '../components/lesson-plan-document-card';
import {
  copyLessonPlan,
  listLessonPlans,
  deleteLessonPlan,
  updateLessonPlanStatus,
} from '../lesson-plan-actions';

// ----------------------------------------------------------------------

const LessonPlanPdfDialog = dynamic(() => import('../components/lesson-plan-pdf-dialog'), {
  ssr: false,
});

// ----------------------------------------------------------------------

const STATUS_CONFIG: Record<
  LessonPlanStatus,
  { label: string; color: 'default' | 'info' | 'warning' | 'success' }
> = {
  draft: { label: 'ฉบับร่าง', color: 'default' },
  submitted: { label: 'รอตรวจสอบ', color: 'info' },
  revision: { label: 'ส่งกลับแก้ไข', color: 'warning' },
  approved: { label: 'อนุมัติแล้ว', color: 'success' },
  archived: { label: 'เก็บถาวร', color: 'default' },
};

function assignmentLabel(plan: LessonPlan) {
  const assignment = plan.teacher_assignment;
  return [
    assignment?.subject?.name,
    assignment?.classroom?.name,
    assignment?.semester?.name,
    assignment?.classroom?.academic_year?.year,
  ]
    .filter(Boolean)
    .join(' · ');
}

function toPreviewInput(plan: LessonPlan): LessonPlanInput {
  return {
    curriculumId: plan.curriculum_id,
    subjectId: plan.subject_id,
    unitId: plan.unit_id,
    gradeLevels: plan.grade_levels ?? [],
    indicatorIds: plan.indicator_ids ?? [],
    learningOutcomeIds: plan.learning_outcome_ids ?? [],
    title: plan.title,
    unitName: plan.unit_name,
    unitNumber: plan.unit_number,
    startDate: plan.start_date ?? '',
    endDate: plan.end_date ?? '',
    milestoneIndicators: plan.milestone_indicators ?? plan.indicators ?? '',
    terminalIndicators: plan.terminal_indicators ?? '',
    assessment: plan.assessment ?? '',
    durationPeriods: plan.duration_periods,
    learningMedia: plan.learning_media ?? '',
    teacherAssignmentId: plan.teacher_assignment_id,
    essentialContent: plan.essential_content ?? '',
    learningStandards: plan.learning_standards ?? '',
    guidingQuestions: plan.guiding_questions ?? '',
    learningActivities: plan.learning_activities ?? '',
    learningObjectives: plan.learning_objectives ?? '',
    learnerCompetencies: plan.learner_competencies ?? '',
    desiredCharacteristics: plan.desired_characteristics ?? '',
    templateSectionContents: plan.template_section_contents,
  };
}

export function LessonPlanListView({ adminMode = false }: { adminMode?: boolean }) {
  const { user } = useAuthContext();
  const lessonPlanPaths = adminMode ? paths.admin.lessonPlans : paths.teacher.lessonPlans;
  const scope = adminMode ? 'school' : 'mine';
  const canManage = hasWorkspacePermission(user, 'teaching.assignments', 'manage');
  const isPersonalWorkspace = user?.is_personal_workspace === true;
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'all' | LessonPlanStatus>('all');
  const [search, setSearch] = useState('');
  const [previewing, setPreviewing] = useState<LessonPlan | null>(null);
  const [submitting, setSubmitting] = useState<LessonPlan | null>(null);
  const [deleting, setDeleting] = useState<LessonPlan | null>(null);
  const previewInput = useMemo(
    () => (previewing ? toPreviewInput(previewing) : null),
    [previewing]
  );

  const plansQuery = useQuery({
    queryKey: ['lesson-plans', scope, user?.school_id, user?.id],
    queryFn: () => listLessonPlans(scope),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['lesson-plans'] });
  const copyMutation = useMutation({
    mutationFn: copyLessonPlan,
    onSuccess: async () => {
      await refresh();
      toast.success('คัดลอกแผนเป็นฉบับร่างแล้ว');
    },
  });
  const submitMutation = useMutation({
    mutationFn: (id: string) => updateLessonPlanStatus(id, 'submit'),
    onSuccess: async () => {
      await refresh();
      setSubmitting(null);
      toast.success('ส่งแผนให้ฝ่ายวิชาการแล้ว');
    },
  });
  const deleteMutation = useMutation({
    mutationFn: deleteLessonPlan,
    onSuccess: async () => {
      await refresh();
      setDeleting(null);
      toast.success('ลบแผนฉบับร่างแล้ว');
    },
  });

  const keyword = search.trim().toLocaleLowerCase('th');
  const plans = (plansQuery.data ?? []).filter(
    (plan) =>
      (status === 'all' || plan.status === status) &&
      (!keyword ||
        [plan.title, plan.unit_name, assignmentLabel(plan), plan.teacher?.first_name, plan.teacher?.last_name]
          .join(' ')
          .toLocaleLowerCase('th')
          .includes(keyword))
  );

  return (
    <Container maxWidth={false} sx={{ pb: 7 }}>
      <Box
        sx={{
          mb: 4,
          gap: 2,
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography component="h1" variant="h3">
            แผนการสอน
          </Typography>
          <Typography sx={{ mt: 0.75, color: 'text.secondary' }}>
            {adminMode
              ? 'ดูแผนของโรงเรียนและสร้างแผนให้ครูตามรายวิชาที่รับผิดชอบ'
              : 'สร้างแผนดิจิทัล เก็บประวัติเวอร์ชัน และส่งให้ฝ่ายวิชาการตรวจสอบ'}
          </Typography>
        </Box>
        {canManage && (
          <Button
            component={RouterLink}
            href={lessonPlanPaths.new}
            variant="contained"
            startIcon={<RemixIcon icon="mingcute:add-line" />}
          >
            สร้างแผนใหม่
          </Button>
        )}
      </Box>

      {plansQuery.isError ||
      copyMutation.isError ||
      submitMutation.isError ||
      deleteMutation.isError ? (
        <Alert severity="error" sx={{ mb: 3 }}>
          {plansQuery.error?.message ??
            copyMutation.error?.message ??
            submitMutation.error?.message ??
            deleteMutation.error?.message}
        </Alert>
      ) : null}

      <Card variant="outlined" sx={{ p: 2, mb: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            fullWidth
            size="small"
            placeholder="ค้นหาชื่อแผน วิชา หรือห้องเรียน"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <RemixIcon icon="solar:magnifer-linear" sx={{ mr: 1, color: 'text.disabled' }} />
                ),
              },
            }}
          />
          <TextField
            select
            size="small"
            label="สถานะ"
            value={status}
            onChange={(event) => setStatus(event.target.value as typeof status)}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="all">ทุกสถานะ</MenuItem>
            {Object.entries(STATUS_CONFIG).map(([value, config]) => (
              <MenuItem key={value} value={value}>
                {config.label}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Card>

      {plansQuery.isLoading ? <LinearProgress sx={{ mb: 2 }} /> : null}
      {!plansQuery.isLoading && plans.length === 0 ? (
        <Card variant="outlined" sx={{ py: 9, textAlign: 'center' }}>
          <RemixIcon
            icon="solar:clipboard-text-bold-duotone"
            width={48}
            sx={{ color: 'text.disabled' }}
          />
          <Typography variant="h6" sx={{ mt: 2 }}>
            ยังไม่มีแผนการสอน
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            เริ่มจากรายวิชาและห้องเรียนที่คุณได้รับมอบหมาย
          </Typography>
        </Card>
      ) : (
        <Box
          sx={{
            gap: 2.5,
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(3, minmax(0, 1fr))',
              xl: 'repeat(4, minmax(0, 1fr))',
            },
          }}
        >
          {plans.map((plan) => {
            const statusConfig = STATUS_CONFIG[plan.status];
            const editable = canManage && ['draft', 'revision'].includes(plan.status);
            const teacherName = [plan.teacher?.first_name, plan.teacher?.last_name].filter(Boolean).join(' ');

            return (
              <LessonPlanDocumentCard
                key={plan.id}
                data={{
                  title: plan.title || 'แผนการสอนยังไม่มีชื่อ',
                  unitNumber: plan.unit_number,
                  unitName: plan.unit_name,
                  previewText:
                    plan.learning_objectives || plan.learning_standards || plan.unit_name,
                  sectionCount: 9,
                  durationPeriods: plan.duration_periods,
                  versionNumber: plan.version_number,
                  status: statusConfig,
                  caption: [adminMode ? teacherName : '', assignmentLabel(plan), `หน่วยที่ ${plan.unit_number}: ${plan.unit_name}`].filter(Boolean).join(' · '),
                  reviewNote: plan.review_note,
                }}
                onOpen={() => setPreviewing(plan)}
                actions={
                  <>
                    {editable ? (
                      <Button
                        size="small"
                        component={RouterLink}
                        href={lessonPlanPaths.edit(plan.id)}
                        startIcon={<RemixIcon icon="solar:pen-linear" />}
                      >
                        แก้ไข
                      </Button>
                    ) : null}
                    {editable && !adminMode && !isPersonalWorkspace ? (
                      <Button size="small" variant="contained" onClick={() => setSubmitting(plan)}>
                        ส่งตรวจ
                      </Button>
                    ) : null}
                    {!adminMode && <Button
                      size="small"
                      color="inherit"
                      loading={copyMutation.isPending}
                      disabled={!canManage}
                      onClick={() => copyMutation.mutate(plan.id)}
                      startIcon={<RemixIcon icon="solar:copy-linear" />}
                    >
                      คัดลอก
                    </Button>}
                    {!adminMode && canManage && plan.status === 'draft' ? (
                      <Button
                        size="small"
                        color="error"
                        sx={{ ml: 'auto', minWidth: 60 }}
                        onClick={() => setDeleting(plan)}
                      >
                        ลบ
                      </Button>
                    ) : null}
                  </>
                }
              />
            );
          })}
        </Box>
      )}

      {previewing && previewInput ? (
        <LessonPlanPdfDialog
          open
          plan={previewInput}
          assignment={previewing.teacher_assignment ?? undefined}
          version={previewing.version_number}
          onClose={() => setPreviewing(null)}
        />
      ) : null}

      <Dialog
        open={!isPersonalWorkspace && Boolean(submitting)}
        onClose={() => setSubmitting(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>ส่งแผนให้ฝ่ายวิชาการ</DialogTitle>
        <DialogContent>
          <Typography>
            ยืนยันส่ง “{submitting?.title}” เพื่อตรวจสอบ เมื่อส่งแล้วจะแก้ไขไม่ได้จนกว่าจะถูกส่งกลับ
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setSubmitting(null)}>
            ยกเลิก
          </Button>
          <Button
            variant="contained"
            loading={submitMutation.isPending}
            onClick={() => submitting && submitMutation.mutate(submitting.id)}
          >
            ยืนยันส่ง
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleting)} onClose={() => setDeleting(null)} fullWidth maxWidth="xs">
        <DialogTitle>ลบแผนฉบับร่าง</DialogTitle>
        <DialogContent>
          <Typography>
            ต้องการลบ “{deleting?.title}” หรือไม่? ประวัติเวอร์ชันของแผนนี้จะถูกลบด้วย
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setDeleting(null)}>
            ยกเลิก
          </Button>
          <Button
            color="error"
            variant="contained"
            loading={deleteMutation.isPending}
            onClick={() => deleting && deleteMutation.mutate(deleting.id)}
          >
            ลบแผน
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
