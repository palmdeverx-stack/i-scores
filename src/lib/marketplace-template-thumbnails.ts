import 'server-only';

import sharp from 'sharp';

import { supabaseAdmin } from './supabase-admin';

const BUCKET = 'marketplace-template-thumbnails';
const formats = ['jpeg', 'png', 'webp'];

function thumbnailPath(slug: string, id: string) {
  return `${slug}/${id}.webp`;
}

export async function normalizeMarketplaceThumbnail(file: File) {
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 });
  const metadata = await image.metadata();
  if (!metadata.format || !formats.includes(metadata.format) || (metadata.pages ?? 1) > 1) {
    throw new Error('Unsupported image');
  }
  return image
    .rotate()
    .resize(960, 960, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
}

export function storeMarketplaceThumbnail(slug: string, id: string, image: Buffer) {
  return supabaseAdmin.storage.from(BUCKET).upload(thumbnailPath(slug, id), image, {
    contentType: 'image/webp',
  });
}

export function removeMarketplaceThumbnail(slug: string, id: string) {
  return supabaseAdmin.storage.from(BUCKET).remove([thumbnailPath(slug, id)]);
}

export async function readPublishedMarketplaceThumbnail(slug: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from('system_document_templates')
    .select('slug')
    .eq('slug', slug)
    .eq('version', 'published')
    .eq('data->content->>marketplaceFree', 'true')
    .eq('data->>marketplaceThumbnailId', id)
    .maybeSingle();
  if (error) throw new Error('Unable to read template thumbnail');
  if (!data) return null;

  const image = await supabaseAdmin.storage.from(BUCKET).download(thumbnailPath(slug, id));
  if (image.error) throw new Error('Unable to download template thumbnail');
  return image.data;
}
