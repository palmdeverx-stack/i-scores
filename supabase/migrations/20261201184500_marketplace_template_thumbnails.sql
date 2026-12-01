insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketplace-template-thumbnails',
  'marketplace-template-thumbnails',
  false,
  2097152,
  array['image/webp']::text[]
);
