import 'server-only';

import { supabaseAdmin } from './supabase-admin';

export const DOCUMENT_NUMBER_PERMISSION_DENIED = 'ตำแหน่งของคุณไม่มีสิทธิ์ออกเลขหรือจองเลขเอกสาร';

export async function canIssueDocumentNumber(caller: {
  role: 'school_admin' | 'teacher';
  schoolId: string;
  sub: string;
}) {
  if (caller.role === 'school_admin') return true;

  const { data: staff } = await supabaseAdmin
    .from('app_users')
    .select('position_title')
    .eq('id', caller.sub)
    .eq('school_id', caller.schoolId)
    .eq('role', 'teacher')
    .eq('is_active', true)
    .maybeSingle();
  if (!staff?.position_title) return false;

  const { data: position } = await supabaseAdmin
    .from('staff_master_items')
    .select('id')
    .eq('school_id', caller.schoolId)
    .eq('category', 'position')
    .eq('name', staff.position_title)
    .eq('is_active', true)
    .eq('can_issue_document_number', true)
    .maybeSingle();

  return Boolean(position);
}
