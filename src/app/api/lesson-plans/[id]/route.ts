import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canAccessTeacherWork } from 'src/lib/teacher-work-access';
import { loadTeacherAssignment } from 'src/lib/teacher-assignment-access';
import { requireLessonPlanFeature } from 'src/lib/lesson-plan-feature-access';
import {
  CurriculumReferenceError,
  resolveCurriculumReference,
} from 'src/features/curriculum/server/resolve-curriculum-reference';
import {
  ownsLessonPlan,
  loadLessonPlan,
  canViewLessonPlan,
  canEditLessonPlan,
  lessonPlanSnapshot,
} from 'src/lib/lesson-plan-access';

import { parseLessonPlanPayload, LESSON_PLAN_DRAFT_TAB_COLUMNS } from '../lesson-plan-payload';

// ----------------------------------------------------------------------

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const caller = await requireLessonPlanFeature(request, ['teacher', 'school_admin']);
  if (!(await canAccessTeacherWork(request, caller)))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดำเนินการงานนี้' }, { status: 403 });
  const { id } = await params;
  const plan = caller ? await loadLessonPlan(id) : null;
  if (!caller || !(await canViewLessonPlan(caller, plan))) {
    return NextResponse.json({ message: 'ไม่พบแผนการสอนหรือไม่มีสิทธิ์เข้าถึง' }, { status: 404 });
  }

  const [{ data: versions }, { data: events }] = await Promise.all([
    supabaseAdmin
      .from('lesson_plan_versions')
      .select(
        'id, version_number, change_note, created_at, created_by:app_users!lesson_plan_versions_created_by_fkey(first_name, last_name)'
      )
      .eq('lesson_plan_id', id)
      .order('version_number', { ascending: false }),
    supabaseAdmin
      .from('lesson_plan_events')
      .select(
        'id, status, note, created_at, acted_by:app_users!lesson_plan_events_acted_by_fkey(first_name, last_name)'
      )
      .eq('lesson_plan_id', id)
      .order('created_at', { ascending: false }),
  ]);

  return NextResponse.json({
    lessonPlan: { ...plan, versions: versions ?? [], events: events ?? [] },
  });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const caller = await requireLessonPlanFeature(request, ['teacher', 'school_admin']);
  if (!(await canAccessTeacherWork(request, caller)))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดำเนินการงานนี้' }, { status: 403 });
  const { id } = await params;
  const plan = caller ? await loadLessonPlan(id) : null;
  if (!caller || !plan || !canEditLessonPlan(caller, plan)) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์แก้ไขแผนนี้' }, { status: 403 });
  }
  if (!['draft', 'revision'].includes(plan!.status)) {
    return NextResponse.json(
      { message: 'แก้ไขได้เฉพาะฉบับร่างหรือแผนที่ถูกส่งกลับ' },
      { status: 409 }
    );
  }

  const body = await request.json();
  const isDraftSave = body.saveMode === 'draft';
  const draftTab = typeof body.tab === 'string' ? body.tab : '';
  const payload = parseLessonPlanPayload(body, { allowIncomplete: isDraftSave });
  const expectedVersion = Number(body.expectedVersion);
  if (!payload || !Number.isInteger(expectedVersion) || expectedVersion !== plan!.version_number) {
    return NextResponse.json(
      { message: 'ข้อมูลหรือเวอร์ชันแผนไม่ถูกต้อง กรุณาโหลดใหม่' },
      { status: 409 }
    );
  }

  const assignment = await loadTeacherAssignment(payload.teacher_assignment_id);
  const assignmentSchoolId = (assignment?.classrooms as unknown as { school_id: string } | null)
    ?.school_id;
  if (
    !assignment ||
    assignment.teacher_id !== plan.teacher_id ||
    assignmentSchoolId !== caller.schoolId
  ) {
    return NextResponse.json({ message: 'ไม่พบรายวิชาที่คุณได้รับมอบหมาย' }, { status: 404 });
  }

  const assignmentSubjectId = String(assignment.subject_id);
  const classroomGrade = (assignment.classrooms as unknown as { grade_level: string | null })
    ?.grade_level;
  let curriculum;
  try {
    curriculum = await resolveCurriculumReference(
      { ...caller, sub: plan.teacher_id },
      {
        curriculumId: payload.curriculum_id,
        subjectId: payload.subject_id,
        unitId: payload.unit_id,
        gradeLevels: payload.grade_levels.length
          ? payload.grade_levels
          : classroomGrade
            ? [classroomGrade]
            : [],
        indicatorIds: payload.indicator_ids,
        learningOutcomeIds: payload.learning_outcome_ids,
      },
      assignmentSubjectId
    );
  } catch (curriculumError) {
    if (curriculumError instanceof CurriculumReferenceError) {
      return NextResponse.json({ message: curriculumError.message }, { status: 400 });
    }
    throw curriculumError;
  }
  const linkedPayload = {
    ...payload,
    subject_id: curriculum.subjectId,
    curriculum_id: curriculum.curriculumId,
    unit_id: curriculum.unitId,
    grade_levels: curriculum.gradeLevels,
    indicator_ids: curriculum.indicatorIds,
    learning_outcome_ids: curriculum.learningOutcomeIds,
  };

  const nextVersion = expectedVersion + 1;
  const updatePayload =
    isDraftSave && LESSON_PLAN_DRAFT_TAB_COLUMNS[draftTab]
      ? Object.fromEntries(
          LESSON_PLAN_DRAFT_TAB_COLUMNS[draftTab].map((column) => [
            column,
            linkedPayload[column as keyof typeof linkedPayload],
          ])
        )
      : linkedPayload;
  const nextSavedTabs =
    isDraftSave && LESSON_PLAN_DRAFT_TAB_COLUMNS[draftTab]
      ? [...new Set([...(plan!.saved_tabs ?? []), draftTab])]
      : plan!.saved_tabs;
  const { data: updated, error } = await supabaseAdmin
    .from('lesson_plans')
    .update({
      ...updatePayload,
      saved_tabs: nextSavedTabs,
      version_number: nextVersion,
      review_note: null,
    })
    .eq('id', id)
    .eq('school_id', plan.school_id)
    .eq('teacher_id', plan.teacher_id)
    .in('status', ['draft', 'revision'])
    .eq('version_number', expectedVersion)
    .select('*')
    .maybeSingle();
  if (error) return NextResponse.json({ message: error.message }, { status: 500 });
  if (!updated) {
    return NextResponse.json(
      { message: 'แผนถูกแก้ไขจากหน้าต่างอื่น กรุณาโหลดใหม่' },
      { status: 409 }
    );
  }

  await supabaseAdmin.from('lesson_plan_versions').insert({
    lesson_plan_id: id,
    version_number: nextVersion,
    snapshot: lessonPlanSnapshot(updated),
    change_note:
      typeof body.changeNote === 'string' && body.changeNote.trim()
        ? body.changeNote.trim().slice(0, 500)
        : 'แก้ไขแผนการสอน',
    created_by: caller.sub,
  });

  return NextResponse.json({ lessonPlan: updated });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const caller = await requireLessonPlanFeature(request, ['teacher']);
  if (!(await canAccessTeacherWork(request, caller)))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดำเนินการงานนี้' }, { status: 403 });
  const { id } = await params;
  const plan = caller ? await loadLessonPlan(id) : null;
  if (!caller || !ownsLessonPlan(caller, plan)) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ลบแผนนี้' }, { status: 403 });
  }
  if (plan!.status !== 'draft') {
    return NextResponse.json({ message: 'ลบได้เฉพาะแผนฉบับร่าง' }, { status: 409 });
  }

  const { error } = await supabaseAdmin
    .from('lesson_plans')
    .delete()
    .eq('id', id)
    .eq('teacher_id', caller.sub);
  if (error) return NextResponse.json({ message: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
