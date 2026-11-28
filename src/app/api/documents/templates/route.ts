import { z } from 'zod';
import { NextResponse } from 'next/server';

import { requireRole } from 'src/lib/auth-token';
import { supabaseAdmin } from 'src/lib/supabase-admin';
import { canViewViaPermission } from 'src/lib/department-permission-access';

import {
  DocumentTemplateSlugSchema,
  SchoolDocumentTemplateSchema,
} from 'src/sections/documents/document-template-schema';
import {
  INCOMING_DOCUMENT_BUCKET,
  DOCUMENT_ATTACHMENT_TYPES,
  DOCUMENT_ATTACHMENT_LIMIT,
  INCOMING_DOCUMENT_MAX_BYTES,
} from 'src/sections/documents/incoming-registration-schema';

function templateFilePath(schoolId: string, slug: string, id: string) {
  return `${schoolId}/templates/${slug}/${id}`;
}

async function getSchoolId(request: Request) {
  const caller = requireRole(request, ['school_admin']);
  if (caller?.schoolId && (await canViewViaPermission(caller, 'documents.access'))) {
    return caller.schoolId;
  }
  return null;
}

export async function GET(request: Request) {
  const caller = requireRole(request, ['school_admin', 'teacher']);
  if (!caller?.schoolId || !(await canViewViaPermission(caller, 'documents.access'))) {
    return NextResponse.json({ message: 'ไม่มีสิทธิ์เข้าถึงแม่แบบ' }, { status: 403 });
  }
  const schoolId = caller.schoolId;
  const publishedOnly = caller.role === 'teacher';

  const query = new URL(request.url).searchParams;
  const slug = query.get('slug');
  if (slug === null) {
    const list = supabaseAdmin
      .from('school_document_templates')
      .select('slug, version, title:data->>title, purpose:data->>purpose')
      .eq('school_id', schoolId)
      .order('slug');
    if (publishedOnly) list.eq('version', 'published');
    const { data: rows, error: listError } = await list;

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

  const detail = supabaseAdmin
    .from('school_document_templates')
    .select('version, data')
    .eq('school_id', schoolId)
    .eq('slug', slug);
  if (publishedOnly) detail.eq('version', 'published');
  const { data, error } = await detail;

  if (error) {
    return NextResponse.json({ message: 'โหลดแม่แบบไม่สำเร็จ' }, { status: 500 });
  }

  const draft = SchoolDocumentTemplateSchema.safeParse(
    data.find(({ version }) => version === 'draft')?.data
  );
  const published = SchoolDocumentTemplateSchema.safeParse(
    data.find(({ version }) => version === 'published')?.data
  );
  const attachment = query.get('attachment');
  if (attachment !== null) {
    const version =
      query.get('version') === 'published' ? published.data : (draft.data ?? published.data);
    const file = version?.content.attachmentFiles?.find(({ id }) => id === attachment);
    if (!file) return NextResponse.json({ message: 'ไม่พบไฟล์แนบแม่แบบ' }, { status: 404 });
    const { data: signed, error: storageError } = await supabaseAdmin.storage
      .from(INCOMING_DOCUMENT_BUCKET)
      .createSignedUrl(templateFilePath(schoolId, slug, file.id), 60, { download: file.name });
    if (storageError || !signed) {
      return NextResponse.json({ message: 'ดาวน์โหลดไฟล์แนบไม่สำเร็จ' }, { status: 500 });
    }
    return NextResponse.redirect(signed.signedUrl, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json(
    { draft: draft.data ?? null, published: published.data ?? null },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

const SaveSchema = z.object({
  slug: DocumentTemplateSlugSchema,
  create: z.boolean(),
  mode: z.enum(['draft', 'publish']),
  template: SchoolDocumentTemplateSchema,
});

export async function PUT(request: Request) {
  const schoolId = await getSchoolId(request);
  if (!schoolId) return NextResponse.json({ message: 'ไม่มีสิทธิ์จัดการแม่แบบ' }, { status: 403 });

  let payload: unknown;
  let attachments: FormDataEntryValue[] = [];
  try {
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const form = await request.formData();
      const document = form.get('template');
      payload = typeof document === 'string' ? JSON.parse(document) : null;
      attachments = form.getAll('attachments');
    } else {
      payload = await request.json();
    }
  } catch {
    return NextResponse.json({ message: 'ข้อมูลแม่แบบไม่ถูกต้อง' }, { status: 400 });
  }
  const result = SaveSchema.safeParse(payload);
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลแม่แบบไม่ถูกต้อง' }, { status: 400 });
  }
  const { slug, create, mode, template } = result.data;

  const files = attachments.filter((file): file is File => file instanceof File);
  let retained = template.content.attachmentFiles ?? [];
  if (
    files.length !== attachments.length ||
    files.length + retained.length > DOCUMENT_ATTACHMENT_LIMIT ||
    files.some(
      (file) =>
        !file.size ||
        !file.name ||
        file.name.length > 255 ||
        !Object.hasOwn(DOCUMENT_ATTACHMENT_TYPES, file.type)
    ) ||
    (create && retained.length)
  ) {
    return NextResponse.json({ message: 'ไฟล์แนบแม่แบบไม่ถูกต้องหรือเกินกำหนด' }, { status: 400 });
  }
  if (retained.length) {
    const { data: previous, error: lookupError } = await supabaseAdmin
      .from('school_document_templates')
      .select('version, data')
      .eq('school_id', schoolId)
      .eq('slug', slug);
    if (lookupError) return NextResponse.json({ message: 'โหลดแม่แบบไม่สำเร็จ' }, { status: 500 });
    const version = previous.find((row) => row.version === 'draft') ?? previous[0];
    const known =
      SchoolDocumentTemplateSchema.safeParse(version?.data).data?.content.attachmentFiles ?? [];
    const retainedIds = new Set(retained.map(({ id }) => id));
    const validated = known.filter(({ id }) => retainedIds.has(id));
    if (validated.length !== retained.length) {
      return NextResponse.json({ message: 'ไม่พบไฟล์แนบเดิมของแม่แบบ' }, { status: 400 });
    }
    retained = validated;
  }
  const bytes = [...retained, ...files].reduce((size, file) => size + (file.size ?? 0), 0);
  if (bytes > INCOMING_DOCUMENT_MAX_BYTES) {
    return NextResponse.json({ message: 'ขนาดไฟล์แนบรวมเกินกำหนด' }, { status: 400 });
  }

  const uploadedPaths: string[] = [];
  const storage = supabaseAdmin.storage.from(INCOMING_DOCUMENT_BUCKET);
  const uploaded = [];
  for (const file of files) {
    const id = crypto.randomUUID();
    const path = templateFilePath(schoolId, slug, id);
    const { error: uploadError } = await storage.upload(path, file, { contentType: file.type });
    if (uploadError) {
      if (uploadedPaths.length) await storage.remove(uploadedPaths);
      return NextResponse.json({ message: 'อัปโหลดไฟล์แนบแม่แบบไม่สำเร็จ' }, { status: 500 });
    }
    uploadedPaths.push(path);
    uploaded.push({ id, name: file.name, size: file.size });
  }
  template.content.attachmentFiles = [...retained, ...uploaded];

  const versions = mode === 'publish' ? ['draft', 'published'] : ['draft'];
  const rows = versions.map((version) => ({ school_id: schoolId, slug, version, data: template }));
  const table = supabaseAdmin.from('school_document_templates');
  const { error } = await (create ? table.insert(rows) : table.upsert(rows));
  if (error && uploadedPaths.length) await storage.remove(uploadedPaths);
  if (error?.code === '23505') {
    return NextResponse.json({ message: 'slug นี้ถูกใช้แล้ว' }, { status: 409 });
  }
  if (error) return NextResponse.json({ message: 'บันทึกแม่แบบไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ template });
}

export async function DELETE(request: Request) {
  const schoolId = await getSchoolId(request);
  if (!schoolId) return NextResponse.json({ message: 'ไม่มีสิทธิ์ลบแม่แบบ' }, { status: 403 });

  const slug = DocumentTemplateSlugSchema.safeParse(new URL(request.url).searchParams.get('slug'));
  if (!slug.success) return NextResponse.json({ message: 'slug ของแม่แบบไม่ถูกต้อง' }, { status: 400 });

  const { error } = await supabaseAdmin
    .from('school_document_templates')
    .delete()
    .eq('school_id', schoolId)
    .eq('slug', slug.data);
  if (error) return NextResponse.json({ message: 'ลบแม่แบบไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
