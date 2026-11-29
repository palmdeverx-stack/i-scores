import { supabaseAdmin } from 'src/lib/supabase-admin';

import { READY_FORWARD_ROLES } from 'src/sections/documents/document-workflow-decisions';

export async function readDocumentWorkflow(schoolId: string, documentId: string) {
  const { data, error } = await supabaseAdmin
    .from('school_document_work')
    .select(
      'id, assignee_id, assignee_name, role_code, role_name, created_at, completed_at, result, note, due_date, source_work_id, forward_note, sender:app_users!school_document_work_sender_id_fkey(name_prefix, first_name, last_name, avatar_url), assignee:app_users!school_document_work_assignee_id_fkey(avatar_url)'
    )
    .eq('school_id', schoolId)
    .eq('document_id', documentId)
    .eq('sender.school_id', schoolId)
    .eq('assignee.school_id', schoolId)
    .order('created_at')
    .order('id');

  if (error) return null;

  // Older forwards also copied their instruction into the source task's note.
  const copiesBySource = new Map<string, Set<string>>();
  for (const { role_code, source_work_id, forward_note } of data) {
    if (!role_code.startsWith('DIRECTIVE_') || !source_work_id || !forward_note) continue;
    const notes = copiesBySource.get(source_work_id) ?? new Set<string>();
    notes.add(forward_note);
    copiesBySource.set(source_work_id, notes);
  }

  const namesByWork = new Map(data.map(({ id, assignee_name }) => [id, assignee_name]));
  return data.map(({ source_work_id, sender, assignee, ...task }) => {
    const person = Array.isArray(sender) ? sender[0] : sender;
    const assignedPerson = Array.isArray(assignee) ? assignee[0] : assignee;
    const returnedToSender =
      task.completed_at && task.result === 'done' &&
      READY_FORWARD_ROLES.some((role) => role === task.role_code);
    return {
      ...task,
      source_work_id,
      assignee_avatar_url: assignedPerson?.avatar_url ?? null,
      ...(returnedToSender && {
        return_recipient_name:
          [person?.name_prefix, person?.first_name, person?.last_name].filter(Boolean).join(' ') || null,
        return_recipient_avatar_url: person?.avatar_url ?? null,
      }),
      directive_author_name: task.role_code.startsWith('DIRECTIVE_')
        ? (source_work_id && namesByWork.get(source_work_id)) ||
          [person?.name_prefix, person?.first_name, person?.last_name].filter(Boolean).join(' ') ||
          null
        : null,
      directive_author_avatar_url: task.role_code.startsWith('DIRECTIVE_') ? person?.avatar_url ?? null : null,
      note:
        task.role_code === 'SIGNATORY' &&
        task.note &&
        copiesBySource.get(task.id)?.has(task.note)
          ? null
          : task.note,
    };
  });
}
