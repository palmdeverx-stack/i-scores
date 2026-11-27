import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import { isDocumentMasterSource, DOCUMENT_MASTER_SOURCES } from 'src/lib/document-master-sources';
import {
  documentFieldSchema,
  DEFAULT_DOCUMENT_FIELDS,
  supportsDocumentFieldOptionSource,
} from 'src/lib/document-fields';

async function authorize(request: Request, write = false) {
  const caller = requireRole(request, ['school_admin', 'master_admin', 'teacher']);
  if (caller?.role === 'master_admin' && !caller.schoolId) return 'system';
  if (!caller?.schoolId || (write && caller.role !== 'school_admin')) return null;
  return (await canViewViaPermission(caller, 'documents.access')) ? caller.schoolId : null;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const manage = query.get('manage') === '1';
  const scope = await authorize(request, manage);
  if (!scope)
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงช่องข้อมูลเอกสาร' }, { status: 403 });

  const options = query.get('options');
  if (options !== null) {
    if (!isDocumentMasterSource(options)) {
      return NextResponse.json({ message: 'ไม่พบชุดข้อมูลหลัก' }, { status: 400 });
    }
    if (scope === 'system') return NextResponse.json({ items: [] });
    const source = DOCUMENT_MASTER_SOURCES[options];
    let records = supabaseAdmin.from(source.table).select('id,name').eq('school_id', scope);
    if (source.activeOnly) records = records.eq('is_active', true);
    if (source.staffCategory) {
      records = records.eq('category', source.staffCategory).order('sort_order');
    }
    const { data, error } = await records.order('name');
    if (error) return NextResponse.json({ message: 'โหลดชุดข้อมูลหลักไม่สำเร็จ' }, { status: 500 });
    return NextResponse.json(
      { items: data },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const { data, error } = await supabaseAdmin
    .from('document_field_catalog')
    .select('scope,key,label,kind,active,deleted,presentation,prompt,date_display,option_source')
    .in('scope', scope === 'system' ? ['system'] : ['system', scope])
    .order('key');
  if (error)
    return NextResponse.json({ message: 'โหลดช่องข้อมูลเอกสารไม่สำเร็จ' }, { status: 500 });

  const fields = new Map(DEFAULT_DOCUMENT_FIELDS.map((field) => [field.key, field]));
  for (const source of new Set(['system', scope])) {
    for (const row of data.filter((item) => item.scope === source)) {
      if (row.deleted) fields.delete(row.key);
      else {
        const field = documentFieldSchema.safeParse({
          ...row,
          presentation: row.presentation ?? undefined,
          prompt: row.prompt ?? undefined,
          dateDisplay: row.date_display ?? undefined,
          optionSource: row.option_source ?? undefined,
        }).data;
        if (field) fields.set(field.key, field);
      }
    }
  }

  return NextResponse.json(
    { items: [...fields.values()].filter(({ active }) => manage || active) },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

async function save(request: Request, deleted: boolean) {
  const scope = await authorize(request, true);
  if (!scope)
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการช่องข้อมูลเอกสาร' }, { status: 403 });
  const field = documentFieldSchema.safeParse(await request.json().catch(() => null));
  if (!field.success)
    return NextResponse.json({ message: 'ข้อมูลช่องเอกสารไม่ถูกต้อง' }, { status: 400 });

  const { dateDisplay, optionSource, ...editable } = field.data;
  const { error } = await supabaseAdmin.from('document_field_catalog').upsert(
    {
      ...editable,
      date_display: editable.kind === 'date' ? (dateDisplay ?? null) : null,
      option_source: supportsDocumentFieldOptionSource(editable.kind)
        ? (optionSource ?? null)
        : null,
      scope,
      deleted,
      presentation: field.data.presentation ?? null,
      prompt: field.data.prompt || null,
    },
    { onConflict: 'scope,key' }
  );
  if (error)
    return NextResponse.json({ message: 'บันทึกช่องข้อมูลเอกสารไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ saved: true });
}

export async function PUT(request: Request) {
  return save(request, false);
}

export async function DELETE(request: Request) {
  return save(request, true);
}
