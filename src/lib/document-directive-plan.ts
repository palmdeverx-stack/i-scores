import { z } from 'zod';

const LEGACY_STEPS = [
  { id: 'departmentHead', label: 'หัวหน้าฝ่าย', role: 'ENDORSER' },
  { id: 'deputyDirector', label: 'รองผู้อำนวยการ', role: 'ENDORSER' },
  { id: 'director', label: 'ผู้อำนวยการ', role: 'APPROVER' },
] as const;

export const MAX_DOCUMENT_DIRECTIVE_STEPS = 20;

const SelectionSchema = z.object({
  assigneeId: z.union([z.uuid(), z.literal('')]),
  directiveTypeId: z.union([z.uuid(), z.literal('')]),
});

const StepSchema = SelectionSchema.extend({
  assigneeIds: z
    .array(z.uuid())
    .nonempty()
    .refine((ids) => new Set(ids).size === ids.length)
    .optional(),
  id: z.union([z.uuid(), z.enum(['departmentHead', 'deputyDirector', 'director'])]),
  label: z.string().trim().max(120),
  role: z.string().regex(/^$|^[A-Z][A-Z0-9_]{0,39}$/),
});

export const DocumentDirectivePlanSchema = z.union([
  z.strictObject({
    steps: z
      .array(StepSchema)
      .max(MAX_DOCUMENT_DIRECTIVE_STEPS)
      .refine((steps) => new Set(steps.map(({ id }) => id)).size === steps.length),
  }),
  z.strictObject({
    departmentHead: SelectionSchema.optional(),
    deputyDirector: SelectionSchema.optional(),
    director: SelectionSchema.optional(),
  }),
]);

export type DocumentDirectivePlan = z.infer<typeof DocumentDirectivePlanSchema>;
export type DocumentDirectiveStep = z.infer<typeof StepSchema>;

export function getDocumentDirectiveAssigneeIds(step?: DocumentDirectiveStep): string[] {
  return step?.assigneeIds ?? (step?.assigneeId ? [step.assigneeId] : []);
}

export function getDocumentDirectiveSteps(
  plan?: DocumentDirectivePlan | null
): DocumentDirectiveStep[] {
  if (!plan) return [];
  if ('steps' in plan) return plan.steps;

  return LEGACY_STEPS.flatMap(({ id, label, role }) => {
    const step = plan[id];
    return step && (step.assigneeId || step.directiveTypeId) ? [{ ...step, id, label, role }] : [];
  });
}
