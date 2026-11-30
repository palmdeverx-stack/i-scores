import type { SchoolDocumentListItem } from 'src/sections/documents/school-document-list';

import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

import { schoolDocumentPersonName } from 'src/sections/documents/school-document-list';
import { EXTERNAL_DOCUMENT_TYPES, getSchoolDocumentTemplate } from 'src/sections/documents/document-catalog';
import { READY_FORWARD_ROLES, getLatestDocumentDecisions, getDocumentForwardingStatus } from 'src/sections/documents/document-workflow-decisions';

const PAGE_SIZE = 20;
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดูเอกสารในระบบ' }, { status: 403, headers });
  }

  const params = new URL(request.url).searchParams;
  const input = z.object({
    page: z.coerce.number().int().min(0).max(100000),
    search: z.string().trim().max(200),
  }).safeParse({ page: params.get('page') ?? '0', search: params.get('search') ?? '' });
  if (!input.success) {
    return NextResponse.json({ message: 'ข้อมูลค้นหาไม่ถูกต้อง' }, { status: 400, headers });
  }

  const { page, search } = input.data;
  const schoolId = caller.schoolId;
  if (params.get('scope') === 'numbered-orders') {
    const orders = supabaseAdmin
      .from('school_user_documents')
      .select('id, document_number, title', { count: 'exact' })
      .eq('school_id', schoolId)
      .eq('content->>documentTypeName', 'คำสั่ง')
      .neq('status', 'reserved')
      .not('document_number', 'is', null)
      .neq('document_number', '')
      .is('incoming_registration', null)
      .is('outgoing_registration', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (search) {
      const pattern = JSON.stringify(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
      orders.or(`document_number.ilike.${pattern},title.ilike.${pattern}`);
    }

    const { data, count, error } = await orders;
    if (error) {
      return NextResponse.json(
        { message: 'โหลดรายการเลขคำสั่งไม่สำเร็จ' },
        { status: 500, headers }
      );
    }

    return NextResponse.json(
      { items: data ?? [], total: count ?? 0, pageSize: PAGE_SIZE },
      { headers }
    );
  }

  const query = supabaseAdmin
    .from('school_user_documents')
    .select(`
      id, title, status, document_number, created_at, submitted_at, template_slug,
      internal_type:content->>documentTypeName,
      incoming_type:incoming_registration->>documentTypeName,
      receipt_number:incoming_registration->>registrationNumber,
      outgoing_registered_at:outgoing_registration->>registeredAt,
      incoming_number:incoming_registration->>documentNumber,
      returned_to_origin:incoming_registration->>returnedToOriginAt,
      archived_at:archive_location->>archivedAt,
      creator:app_users!school_user_documents_created_by_fkey(name_prefix,first_name,last_name),
      current_work:school_document_work!school_document_work_document_id_fkey(assignee_name,role_name),
      latest_work:school_document_work!school_document_work_document_id_fkey(
        created_at, sender:app_users!school_document_work_sender_id_fkey(name_prefix,first_name,last_name)
      ),
      returned_work:school_document_work!school_document_work_document_id_fkey(id),
      decision_work:school_document_work!school_document_work_document_id_fkey(assignee_id,role_code,result),
      forwarding_work:school_document_work!school_document_work_document_id_fkey(role_code,completed_at,result)
    `, { count: 'exact' })
    .eq('school_id', schoolId)
    .eq('creator.school_id', schoolId)
    .neq('status', 'reserved')
    .eq('current_work.school_id', schoolId)
    .is('current_work.completed_at', null)
    .neq('current_work.role_code', 'CONTACT_GROUP_NOTICE')
    .eq('latest_work.school_id', schoolId)
    .eq('latest_work.sender.school_id', schoolId)
    .order('created_at', { referencedTable: 'latest_work', ascending: false })
    .order('id', { referencedTable: 'latest_work', ascending: false })
    .limit(1, { referencedTable: 'latest_work' })
    .eq('returned_work.school_id', schoolId)
    .eq('returned_work.role_code', 'INCOMING_REVIEW')
    .eq('returned_work.result', 'returned')
    .limit(1, { referencedTable: 'returned_work' })
    .eq('decision_work.school_id', schoolId)
    .in('decision_work.role_code', ['SIGNATORY', 'APPROVER'])
    .order('created_at', { referencedTable: 'decision_work', ascending: false })
    .order('id', { referencedTable: 'decision_work', ascending: false })
    .eq('forwarding_work.school_id', schoolId)
    .in('forwarding_work.role_code', READY_FORWARD_ROLES)
    .order('updated_at', { ascending: false })
    .order('id')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

  if (search) query.ilike('title', `%${search.replace(/[\\%_]/g, '\\$&')}%`);

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ message: 'โหลดเอกสารในระบบไม่สำเร็จ' }, { status: 500, headers });
  }

  const items: SchoolDocumentListItem[] = (data ?? []).map((document) => {
    const creator = schoolDocumentPersonName(document.creator);
    const latestWork = document.latest_work?.[0];
    const decisions = getLatestDocumentDecisions(document.decision_work ?? []);
    return {
      id: document.id,
      title: document.title,
      documentType: document.receipt_number || document.incoming_type
        ? document.incoming_type?.trim() || EXTERNAL_DOCUMENT_TYPES.incoming
        : document.outgoing_registered_at
          ? EXTERNAL_DOCUMENT_TYPES.outgoing
          : document.internal_type?.trim() ||
            getSchoolDocumentTemplate(document.template_slug)?.code ||
            'ยังไม่ระบุประเภท',
      number: document.document_number || document.incoming_number,
      creator,
      createdAt: document.created_at,
      sender: latestWork ? schoolDocumentPersonName(latestWork.sender) : (document.submitted_at ? creator : null),
      sentAt: latestWork?.created_at ?? document.submitted_at,
      holders: (document.current_work ?? []).map(({ assignee_name, role_name }: { assignee_name: string; role_name: string }) => ({
        name: assignee_name,
        duty: role_name,
      })),
      status: document.status,
      archived: Boolean(document.archived_at),
      forwardingStatus: getDocumentForwardingStatus(document.forwarding_work ?? []),
      rejected: decisions.some(({ result }) => result === 'rejected'),
      returnedToOrigin: Boolean(document.returned_to_origin),
      returnedForReview: document.status === 'submitted' && Boolean(document.returned_work?.length),
    };
  });
  return NextResponse.json({ items, total: count ?? 0, pageSize: PAGE_SIZE }, { headers });
}
