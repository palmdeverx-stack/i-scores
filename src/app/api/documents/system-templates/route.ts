import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

import {
  DocumentTemplateSchema,
  DocumentTemplateSlugSchema,
} from 'src/sections/documents/document-template-schema';

export async function GET(request: Request) {
  const caller = requireRole(request, ['master_admin', 'school_admin', 'teacher']);
  const master = caller?.role === 'master_admin' && !caller.schoolId;
  if (!master && (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access')))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ดูแม่แบบติดระบบ' }, { status: 403 });
  }

  const slug = new URL(request.url).searchParams.get('slug');
  if (slug === null) {
    const query = supabaseAdmin
      .from('system_document_templates')
      .select('slug, version, title:data->>title, purpose:data->>purpose')
      .order('slug');
    const { data: rows, error: listError } = await (master
      ? query
      : query.eq('version', 'published'));

    if (listError)
      return NextResponse.json({ message: 'โหลดรายการแม่แบบไม่สำเร็จ' }, { status: 500 });
    const templates = new Map<
      string,
      {
        slug: string;
        title: string;
        purpose: string;
        published: boolean;
        publishedTitle?: string;
        publishedPurpose?: string;
      }
    >();
    for (const row of rows) {
      const existing = templates.get(row.slug);
      templates.set(row.slug, {
        slug: row.slug,
        title: row.version === 'draft' || !existing ? row.title : existing.title,
        purpose: row.version === 'draft' || !existing ? row.purpose : existing.purpose,
        published: row.version === 'published' || Boolean(existing?.published),
        publishedTitle: row.version === 'published' ? row.title : existing?.publishedTitle,
        publishedPurpose: row.version === 'published' ? row.purpose : existing?.publishedPurpose,
      });
    }
    return NextResponse.json(
      { items: [...templates.values()] },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  if (!DocumentTemplateSlugSchema.safeParse(slug).success) {
    return NextResponse.json({ message: 'slug ของแม่แบบไม่ถูกต้อง' }, { status: 400 });
  }

  const query = supabaseAdmin
    .from('system_document_templates')
    .select('version, data')
    .eq('slug', slug);
  const { data, error } = await (master ? query : query.eq('version', 'published'));

  if (error) {
    return NextResponse.json({ message: 'โหลดแม่แบบไม่สำเร็จ' }, { status: 500 });
  }

  const draft = DocumentTemplateSchema.safeParse(
    data.find(({ version }) => version === 'draft')?.data
  );
  const published = DocumentTemplateSchema.safeParse(
    data.find(({ version }) => version === 'published')?.data
  );
  return NextResponse.json(
    { draft: draft.data ?? null, published: published.data ?? null },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

const SaveSchema = z.object({
  slug: DocumentTemplateSlugSchema,
  create: z.boolean(),
  mode: z.enum(['draft', 'publish']),
  template: DocumentTemplateSchema,
});

export async function PUT(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  if (!caller || caller.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการแม่แบบติดระบบ' }, { status: 403 });
  }

  const result = SaveSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลแม่แบบไม่ถูกต้อง' }, { status: 400 });
  }
  const { slug, create, mode, template } = result.data;

  const versions = mode === 'publish' ? ['draft', 'published'] : ['draft'];
  const rows = versions.map((version) => ({ slug, version, data: template }));
  const table = supabaseAdmin.from('system_document_templates');
  const { error } = await (create ? table.insert(rows) : table.upsert(rows));
  if (error?.code === '23505') {
    return NextResponse.json({ message: 'slug นี้ถูกใช้แล้ว' }, { status: 409 });
  }
  if (error) return NextResponse.json({ message: 'บันทึกแม่แบบไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ template });
}

export async function DELETE(request: Request) {
  const caller = requireRole(request, ['master_admin']);
  if (!caller || caller.schoolId) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์ลบแม่แบบกลาง' }, { status: 403 });
  }

  const slug = DocumentTemplateSlugSchema.safeParse(new URL(request.url).searchParams.get('slug'));
  if (!slug.success) return NextResponse.json({ message: 'slug ของแม่แบบไม่ถูกต้อง' }, { status: 400 });

  const { error } = await supabaseAdmin
    .from('system_document_templates')
    .delete()
    .eq('slug', slug.data);
  if (error) return NextResponse.json({ message: 'ลบแม่แบบกลางไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
