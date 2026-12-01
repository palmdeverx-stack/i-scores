import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canAccessTeacherWork } from 'src/lib/teacher-work-access';
import { requireLessonPlanFeature } from 'src/lib/lesson-plan-feature-access';

// ----------------------------------------------------------------------

export async function GET(request: Request) {
  const caller = await requireLessonPlanFeature(request, ['teacher', 'school_admin']);
  if (!(await canAccessTeacherWork(request, caller)))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดำเนินการงานนี้' }, { status: 403 });
  if (!caller?.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
  }

  const query = supabaseAdmin
    .from('teacher_assignments')
    .select(
      `id, teacher_id,
       teacher:app_users!teacher_assignments_teacher_id_fkey!inner(first_name, last_name, username, position_title),
       subject:subjects!inner(
         id, curriculum_id, code, name, description, learning_area, grade_levels, scope,
         learning_standard_code, learning_standards, learning_outcomes, indicators, learning_units,
         curriculum:curricula(id, school_id, owner_id, code, name, version, curriculum_type, scope, status),
         curriculum_indicators(id, subject_id, code, description, learning_standard),
         learning_outcomes_structured:subject_learning_outcomes(id, subject_id, code, description, sequence),
         learning_units_structured:subject_learning_units(id, subject_id, code, name, description, sequence, estimated_periods)
       ),
       classroom:classrooms!inner(id, name, grade_level, school_id, academic_year:academic_years(year)),
       semester:semesters(id, name)`
    )
    .eq('classroom.school_id', caller.schoolId)
    .order('created_at', { ascending: false });
  if (caller.role === 'teacher') {
    query.eq('teacher_id', caller.sub);
  } else {
    query.eq('teacher.school_id', caller.schoolId).eq('teacher.role', 'teacher').eq('teacher.is_active', true);
  }
  const { data, error } = await query;

  if (error) return NextResponse.json({ message: error.message }, { status: 500 });
  return NextResponse.json({ options: data ?? [] });
}
