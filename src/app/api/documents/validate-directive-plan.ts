import type { DocumentDirectivePlan } from 'src/lib/document-directive-plan';

import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  getDocumentDirectiveSteps,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';

export async function validateDirectivePlan(
  schoolId: string,
  plan?: DocumentDirectivePlan | null,
  previous?: DocumentDirectivePlan | null
) {
  const assignees = new Set<string>();
  const types = new Set<string>();
  const roles = new Set<string>();
  const previousSteps = new Map(getDocumentDirectiveSteps(previous).map((step) => [step.id, step]));
  for (const step of getDocumentDirectiveSteps(plan)) {
    const prior = previousSteps.get(step.id);
    const priorAssignees = new Set(getDocumentDirectiveAssigneeIds(prior));
    const stepAssignees = getDocumentDirectiveAssigneeIds(step);
    if (
      step.directiveTypeId &&
      !stepAssignees.length &&
      (step.directiveTypeId !== prior?.directiveTypeId || priorAssignees.size > 0)
    ) {
      return NextResponse.json({ message: 'กรุณาเลือกผู้รับผิดชอบ' }, { status: 400 });
    }
    for (const id of stepAssignees) {
      if (!priorAssignees.has(id)) assignees.add(id);
    }
    if (step.directiveTypeId && step.directiveTypeId !== prior?.directiveTypeId) {
      types.add(step.directiveTypeId);
    }
    if (step.role && step.role !== prior?.role && plan && 'steps' in plan) {
      roles.add(step.role);
    }
  }

  const [people, directives, duties] = await Promise.all([
    assignees.size
      ? supabaseAdmin
          .from('app_users')
          .select('id')
          .eq('school_id', schoolId)
          .in('role', ['teacher', 'school_admin'])
          .eq('is_active', true)
          .in('id', [...assignees])
      : { data: [], error: null },
    types.size
      ? supabaseAdmin
          .from('school_document_directive_types')
          .select('id')
          .eq('school_id', schoolId)
          .eq('is_active', true)
          .in('id', [...types])
      : { data: [], error: null },
    roles.size
      ? supabaseAdmin
          .from('school_document_signature_roles')
          .select('code')
          .eq('school_id', schoolId)
          .eq('is_active', true)
          .in('code', [...roles])
      : { data: [], error: null },
  ]);

  if (people.error || directives.error || duties.error) {
    return NextResponse.json({ message: 'ตรวจสอบข้อมูลการเกษียนไม่สำเร็จ' }, { status: 500 });
  }

  if (
    people.data.length !== assignees.size ||
    directives.data.length !== types.size ||
    duties.data.length !== roles.size
  ) {
    return NextResponse.json(
      { message: 'กรุณาเลือกผู้เกษียน ประเภทการเกษียน และหน้าที่ที่เปิดใช้งานในโรงเรียน' },
      { status: 400 }
    );
  }

  return null;
}
