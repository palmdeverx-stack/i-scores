import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

import { OutgoingRegistrationSchema } from 'src/sections/documents/outgoing-registration-schema';

async function authorize(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) return null;
  return { ...caller, schoolId: caller.schoolId };
}

function invalid(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

export async function GET(request: Request) {
  const caller = await authorize(request);
  if (!caller) return invalid('ไม่มีสิทธิ์ดูหนังสือส่ง', 403);

  const { data, error } = await supabaseAdmin
    .from('school_user_documents')
    .select('id, title, document_number, completed_at, content, outgoing_registration')
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('status', 'ready')
    .not('completed_at', 'is', null)
    .is('incoming_registration', null)
    .order('completed_at', { ascending: false });

  if (error) return invalid('โหลดเอกสารที่อนุมัติแล้วไม่สำเร็จ', 500);
  return NextResponse.json(
    {
      documents: data.map(({ content, outgoing_registration, ...document }) => ({
        ...document,
        registration: outgoing_registration,
        content: content
          ? {
              documentDate: content.documentDate,
              documentTypeName: content.documentTypeName,
              subject: content.subject,
              recipient: content.recipient,
              department: content.department,
              authorName: content.authorName,
              signerNames: content.signers?.map((signer: { name: string }) => signer.name),
            }
          : null,
      })),
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

export async function POST(request: Request) {
  const caller = await authorize(request);
  if (!caller) return invalid('ไม่มีสิทธิ์ลงทะเบียนหนังสือส่ง', 403);
  const parsed = OutgoingRegistrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid('กรุณาตรวจข้อมูลทะเบียนหนังสือส่ง', 400);

  const { documentId, organizationId } = parsed.data;
  const { data: organization, error: organizationError } = await supabaseAdmin
    .from('school_external_organizations')
    .select('name')
    .eq('id', organizationId)
    .eq('school_id', caller.schoolId)
    .eq('is_active', true)
    .maybeSingle();
  if (organizationError) return invalid('ตรวจหน่วยงานปลายทางไม่สำเร็จ', 500);
  if (!organization) return invalid('ไม่พบหน่วยงานปลายทางที่เปิดใช้งาน', 400);

  const { data, error } = await supabaseAdmin
    .from('school_user_documents')
    .update({
      outgoing_registration: {
        ...parsed.data,
        organizationName: organization.name,
        registeredAt: new Date().toISOString(),
        registeredBy: caller.sub,
      },
    })
    .eq('id', documentId)
    .eq('school_id', caller.schoolId)
    .eq('created_by', caller.sub)
    .eq('status', 'ready')
    .not('completed_at', 'is', null)
    .is('incoming_registration', null)
    .is('outgoing_registration', null)
    .select('id')
    .maybeSingle();

  if (error) return invalid('บันทึกทะเบียนหนังสือส่งไม่สำเร็จ', 500);
  if (!data) return invalid('เอกสารยังอนุมัติไม่ครบ หรือมีทะเบียนหนังสือส่งแล้ว', 409);
  return NextResponse.json({ id: data.id });
}
