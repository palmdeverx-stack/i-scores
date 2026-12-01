export const MARKETPLACE_THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;
export const MARKETPLACE_THUMBNAIL_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function isMarketplaceThumbnailFile(file: File) {
  return (
    file.size > 0 &&
    file.size <= MARKETPLACE_THUMBNAIL_MAX_BYTES &&
    MARKETPLACE_THUMBNAIL_TYPES.includes(file.type)
  );
}
