import 'server-only';

import { z } from 'zod';
import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import {
  storeMarketplaceThumbnail,
  removeMarketplaceThumbnail,
  normalizeMarketplaceThumbnail,
} from 'src/lib/marketplace-template-thumbnails';

import { isMarketplaceThumbnailFile } from 'src/sections/documents/marketplace-thumbnail-policy';
import {
  DocumentTemplateSlugSchema,
  SchoolDocumentTemplateSchema,
  MarketplaceSystemTemplateSchema,
} from 'src/sections/documents/document-template-schema';
import {
  INCOMING_DOCUMENT_BUCKET,
  DOCUMENT_ATTACHMENT_TYPES,
  DOCUMENT_ATTACHMENT_LIMIT,
  INCOMING_DOCUMENT_MAX_BYTES,
} from 'src/sections/documents/incoming-registration-schema';

type TemplateScope = { schoolId: string | null };

function templateTable({ schoolId }: TemplateScope) {
  return supabaseAdmin.from(schoolId ? 'school_document_templates' : 'system_document_templates');
}

function templateFilePath({ schoolId }: TemplateScope, slug: string, id: string) {
  return schoolId ? `${schoolId}/templates/${slug}/${id}` : `system/templates/${slug}/${id}`;
}

function templateSchema({ schoolId }: TemplateScope) {
  return schoolId ? SchoolDocumentTemplateSchema : MarketplaceSystemTemplateSchema;
}

export async function readDocumentTemplates(
  request: Request,
  scope: TemplateScope,
  publishedOnly: boolean
) {
  const { schoolId } = scope;
  const schema = templateSchema(scope);
  const query = new URL(request.url).searchParams;
  const slug = query.get('slug');
  if (slug === null) {
    const list = templateTable(scope)
      .select('slug, version, title:data->>title, purpose:data->>purpose')
      .order('slug');
    if (schoolId) list.eq('school_id', schoolId);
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

  const detail = templateTable(scope).select('version, data').eq('slug', slug);
  if (schoolId) detail.eq('school_id', schoolId);
  if (publishedOnly) detail.eq('version', 'published');
  const { data, error } = await detail;

  if (error) {
    return NextResponse.json({ message: 'โหลดแม่แบบไม่สำเร็จ' }, { status: 500 });
  }

  const draft = schema.safeParse(data.find(({ version }) => version === 'draft')?.data);
  const published = schema.safeParse(data.find(({ version }) => version === 'published')?.data);
  const attachment = query.get('attachment');
  if (attachment !== null) {
    const version =
      query.get('version') === 'published' ? published.data : (draft.data ?? published.data);
    const file = version?.content.attachmentFiles?.find(({ id }) => id === attachment);
    if (!file) return NextResponse.json({ message: 'ไม่พบไฟล์แนบแม่แบบ' }, { status: 404 });
    const { data: signed, error: storageError } = await supabaseAdmin.storage
      .from(INCOMING_DOCUMENT_BUCKET)
      .createSignedUrl(templateFilePath(scope, slug, file.id), 60, { download: file.name });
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
  removeMarketplaceThumbnail: z.boolean().optional(),
});

export async function writeDocumentTemplate(request: Request, scope: TemplateScope) {
  const { schoolId } = scope;
  const schema = templateSchema(scope);

  let payload: unknown;
  let attachments: FormDataEntryValue[] = [];
  let thumbnails: FormDataEntryValue[] = [];
  try {
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const form = await request.formData();
      const document = form.get('template');
      payload = typeof document === 'string' ? JSON.parse(document) : null;
      attachments = form.getAll('attachments');
      thumbnails = form.getAll('marketplaceThumbnail');
    } else {
      payload = await request.json();
    }
  } catch {
    return NextResponse.json({ message: 'ข้อมูลแม่แบบไม่ถูกต้อง' }, { status: 400 });
  }
  const result = SaveSchema.extend({ template: schema }).safeParse(payload);
  if (!result.success) {
    return NextResponse.json({ message: 'ข้อมูลแม่แบบไม่ถูกต้อง' }, { status: 400 });
  }
  const { slug, create, mode, template, removeMarketplaceThumbnail: removeThumbnail } = result.data;
  const [thumbnail] = thumbnails;
  if (
    thumbnails.length > 1 ||
    (schoolId && (thumbnail !== undefined || removeThumbnail)) ||
    (thumbnail !== undefined &&
      (!(thumbnail instanceof File) || !isMarketplaceThumbnailFile(thumbnail) || removeThumbnail))
  ) {
    return NextResponse.json(
      { message: 'ภาพปกต้องเป็น JPG, PNG หรือ WebP ขนาดไม่เกิน 2 MB' },
      { status: 400 }
    );
  }

  let thumbnailImage: Buffer | undefined;
  if (thumbnail instanceof File) {
    try {
      thumbnailImage = await normalizeMarketplaceThumbnail(thumbnail);
    } catch {
      return NextResponse.json({ message: 'ไฟล์ภาพปกไม่ถูกต้อง' }, { status: 400 });
    }
  }

  let thumbnailId: string | undefined;
  if (!schoolId && !create && !removeThumbnail && !thumbnailImage) {
    const { data, error } = await templateTable(scope)
      .select('version, thumbnailId:data->>marketplaceThumbnailId')
      .eq('slug', slug);
    if (error) return NextResponse.json({ message: 'โหลดภาพปกแม่แบบไม่สำเร็จ' }, { status: 500 });
    const previous = data.find(({ version }) => version === 'draft') ?? data[0];
    thumbnailId = z.uuid().safeParse(previous?.thumbnailId).data;
  }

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
    const versions = templateTable(scope).select('version, data').eq('slug', slug);
    if (schoolId) versions.eq('school_id', schoolId);
    const { data: previous, error: lookupError } = await versions;
    if (lookupError) return NextResponse.json({ message: 'โหลดแม่แบบไม่สำเร็จ' }, { status: 500 });
    const version = previous.find((row) => row.version === 'draft') ?? previous[0];
    const known = schema.safeParse(version?.data).data?.content.attachmentFiles ?? [];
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
    const path = templateFilePath(scope, slug, id);
    const { error: uploadError } = await storage.upload(path, file, { contentType: file.type });
    if (uploadError) {
      if (uploadedPaths.length) await storage.remove(uploadedPaths);
      return NextResponse.json({ message: 'อัปโหลดไฟล์แนบแม่แบบไม่สำเร็จ' }, { status: 500 });
    }
    uploadedPaths.push(path);
    uploaded.push({ id, name: file.name, size: file.size });
  }
  template.content.attachmentFiles = [...retained, ...uploaded];

  let uploadedThumbnailId: string | undefined;
  if (thumbnailImage) {
    uploadedThumbnailId = crypto.randomUUID();
    const { error: thumbnailError } = await storeMarketplaceThumbnail(
      slug,
      uploadedThumbnailId,
      thumbnailImage
    );
    if (thumbnailError) {
      if (uploadedPaths.length) await storage.remove(uploadedPaths);
      return NextResponse.json({ message: 'อัปโหลดภาพปก Marketplace ไม่สำเร็จ' }, { status: 500 });
    }
    thumbnailId = uploadedThumbnailId;
  }
  const savedTemplate = { ...template, marketplaceThumbnailId: thumbnailId };

  const versions = mode === 'publish' ? ['draft', 'published'] : ['draft'];
  const rows = versions.map((version) => ({
    ...(schoolId ? { school_id: schoolId } : {}),
    slug,
    version,
    data: savedTemplate,
  }));
  const table = templateTable(scope);
  const { error } = await (create ? table.insert(rows) : table.upsert(rows));
  if (error) {
    if (uploadedPaths.length) await storage.remove(uploadedPaths);
    if (uploadedThumbnailId) await removeMarketplaceThumbnail(slug, uploadedThumbnailId);
  }
  if (error?.code === '23505') {
    return NextResponse.json({ message: 'slug นี้ถูกใช้แล้ว' }, { status: 409 });
  }
  if (error) return NextResponse.json({ message: 'บันทึกแม่แบบไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ template: savedTemplate });
}

export async function deleteDocumentTemplate(request: Request, scope: TemplateScope) {
  const slug = DocumentTemplateSlugSchema.safeParse(new URL(request.url).searchParams.get('slug'));
  if (!slug.success)
    return NextResponse.json({ message: 'slug ของแม่แบบไม่ถูกต้อง' }, { status: 400 });

  const query = templateTable(scope).delete().eq('slug', slug.data);
  if (scope.schoolId) query.eq('school_id', scope.schoolId);
  const { error } = await query;
  if (error) return NextResponse.json({ message: 'ลบแม่แบบไม่สำเร็จ' }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
