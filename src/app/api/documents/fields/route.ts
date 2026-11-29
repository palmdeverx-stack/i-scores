import type { DocumentField } from 'src/lib/document-fields';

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

function systemFieldRow(field: DocumentField) {
  return {
    scope: 'system',
    key: field.key,
    label: field.label,
    active: field.active,
    kind: field.kind,
    date_display: field.kind === 'date' ? (field.dateDisplay ?? null) : null,
    option_source: supportsDocumentFieldOptionSource(field.kind) ? (field.optionSource ?? null) : null,
    presentation: field.presentation ?? null,
    prompt: field.prompt || null,
  };
}

function canManageFields(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  return Boolean(caller && !caller.schoolId);
}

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
  if (!canManageFields(request))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการช่องข้อมูลเอกสาร' }, { status: 403 });
  const field = documentFieldSchema.safeParse(await request.json().catch(() => null));
  if (!field.success)
    return NextResponse.json({ message: 'ข้อมูลช่องเอกสารไม่ถูกต้อง' }, { status: 400 });

  const duplicate = () =>
    NextResponse.json({ message: 'รหัสช่องข้อมูลนี้มีอยู่แล้ว' }, { status: 409 });

  if (DEFAULT_DOCUMENT_FIELDS.some(({ key }) => key === field.data.key)) return duplicate();

  const { error } = await supabaseAdmin.from('document_field_catalog').insert({
    ...systemFieldRow(field.data),
    active: true,
    deleted: false,
  });
  if (error?.code === '23505') return duplicate();
  if (error)
    return NextResponse.json({ message: 'เพิ่มช่องข้อมูลเอกสารไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ saved: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!canManageFields(request))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการช่องข้อมูลเอกสาร' }, { status: 403 });

  const field = documentFieldSchema.safeParse(await request.json().catch(() => null));
  if (!field.success)
    return NextResponse.json({ message: 'ข้อมูลช่องเอกสารไม่ถูกต้อง' }, { status: 400 });

  const preset = DEFAULT_DOCUMENT_FIELDS.find(({ key }) => key === field.data.key);
  if (preset && field.data.kind !== preset.kind)
    return NextResponse.json({ message: 'เปลี่ยนประเภทของช่องข้อมูลพื้นฐานไม่ได้' }, { status: 400 });

  return updateSystemField(field.data.key, systemFieldRow(field.data), preset, 'แก้ไข');
}

export async function DELETE(request: Request) {
  if (!canManageFields(request))
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการช่องข้อมูลเอกสาร' }, { status: 403 });

  const key = documentFieldSchema.shape.key.safeParse(new URL(request.url).searchParams.get('key'));
  if (!key.success)
    return NextResponse.json({ message: 'รหัสช่องข้อมูลไม่ถูกต้อง' }, { status: 400 });

  const preset = DEFAULT_DOCUMENT_FIELDS.find((field) => field.key === key.data);
  return updateSystemField(key.data, { active: false, deleted: true }, preset, 'ลบ');
}

async function updateSystemField(
  key: string,
  changes: Partial<ReturnType<typeof systemFieldRow>> & { deleted?: boolean },
  preset: DocumentField | undefined,
  action: string
) {
  const catalog = supabaseAdmin.from('document_field_catalog');
  const failure = () => NextResponse.json({ message: `${action}ช่องข้อมูลเอกสารไม่สำเร็จ` }, { status: 500 });
  if (preset) {
    const { error } = await catalog.upsert(systemFieldRow(preset), {
      onConflict: 'scope,key',
      ignoreDuplicates: true,
    });
    if (error) return failure();
  }

  const { data, error } = await catalog
    .update(changes)
    .eq('scope', 'system')
    .eq('key', key)
    .eq('deleted', false)
    .select('key')
    .maybeSingle();
  if (error) return failure();
  if (!data) return NextResponse.json({ message: 'ไม่พบช่องข้อมูลนี้' }, { status: 404 });
  return NextResponse.json({ saved: true });
}
