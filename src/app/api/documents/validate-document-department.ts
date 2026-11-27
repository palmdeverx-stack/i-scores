import { supabaseAdmin } from 'src/lib/supabase-admin';

export async function validateDocumentDepartments(
  schoolId: string,
  ...ids: (string | null | undefined)[]
) {
  const selected = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!selected.length) return true;
  const { data, error } = await supabaseAdmin
    .from('departments')
    .select('id')
    .eq('school_id', schoolId)
    .in('id', selected);
  return !error && data?.length === selected.length;
}
