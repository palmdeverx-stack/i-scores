import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';
import { isDocumentMasterSource, DOCUMENT_MASTER_SOURCES } from 'src/lib/document-master-sources';
import {
  documentFieldSchema,
  DEFAULT_DOCUMENT_FIELDS,
  getDocumentFieldPresentation,
  DEFAULT_DOCUMENT_DATE_FIELDS,
  supportsDocumentFieldOptionSource,
} from 'src/lib/document-fields';

async function authorizeRead(request: Request) {
  const caller = requireRole(request, ['school_admin', 'master_admin', 'teacher']);
  if (caller?.role === 'master_admin' && !caller.schoolId) return 'system';
  if (!caller?.schoolId) return null;
  return (await canViewViaPermission(caller, 'documents.access')) ? caller.schoolId : null;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const manage = query.get('manage') === '1';
  const scope = await authorizeRead(request);
  if (!scope || (manage && scope !== 'system'))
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
  const sharedKeys = new Set([
    ...fields.keys(),
    ...data.filter((row) => row.scope === 'system').map(({ key }) => key),
  ]);
  for (const row of data) {
    if (row.scope !== 'system' && sharedKeys.has(row.key)) continue;
    if (row.deleted) {
      fields.delete(row.key);
      continue;
    }

    const field = documentFieldSchema.safeParse({
      ...row,
      presentation: row.presentation ?? undefined,
      prompt: row.prompt ?? undefined,
      dateDisplay: row.date_display ?? undefined,
      optionSource: row.option_source ?? undefined,
    }).data;
    if (field) fields.set(field.key, field);
  }

  for (const preset of DEFAULT_DOCUMENT_DATE_FIELDS) {
    if (fields.get(preset.key) !== preset) continue;
    const existing = [...fields.values()].some(
      (field) =>
        field.key !== preset.key &&
        (manage || field.active) &&
        field.kind === preset.kind &&
        field.label === preset.label &&
        (field.dateDisplay ?? 'full') === preset.dateDisplay &&
        getDocumentFieldPresentation(field) === preset.presentation
    );
    if (existing) fields.delete(preset.key);
  }

  return NextResponse.json(
    { items: [...fields.values()].filter(({ active }) => manage || active) },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

export async function POST(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  if (!caller || caller.schoolId)
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการช่องข้อมูลเอกสาร' }, { status: 403 });
  const field = documentFieldSchema.safeParse(await request.json().catch(() => null));
  if (!field.success)
    return NextResponse.json({ message: 'ข้อมูลช่องเอกสารไม่ถูกต้อง' }, { status: 400 });

  const duplicate = () =>
    NextResponse.json({ message: 'รหัสช่องข้อมูลนี้มีอยู่แล้ว' }, { status: 409 });

  const { dateDisplay, optionSource, ...definition } = field.data;
  if (DEFAULT_DOCUMENT_FIELDS.some(({ key }) => key === definition.key)) return duplicate();

  const { error } = await supabaseAdmin.from('document_field_catalog').insert({
    ...definition,
    active: true,
    date_display: definition.kind === 'date' ? (dateDisplay ?? null) : null,
    option_source: supportsDocumentFieldOptionSource(definition.kind)
      ? (optionSource ?? null)
      : null,
    scope: 'system',
    deleted: false,
    presentation: definition.presentation ?? null,
    prompt: definition.prompt || null,
  });
  if (error?.code === '23505') return duplicate();
  if (error)
    return NextResponse.json({ message: 'เพิ่มช่องข้อมูลเอกสารไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ saved: true }, { status: 201 });
}
