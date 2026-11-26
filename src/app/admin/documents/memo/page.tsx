import { permanentRedirect } from 'next/navigation';

import { paths } from 'src/routes/paths';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const { preview } = await searchParams;
  permanentRedirect(
    `${paths.admin.documents.templates}/memo${preview === '1' ? '?preview=1' : ''}`
  );
}
