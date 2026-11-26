import { redirect, notFound } from 'next/navigation';

import { paths } from 'src/routes/paths';

import { DocumentTemplateSlugSchema } from 'src/sections/documents/document-template-schema';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const [{ slug }, { preview }] = await Promise.all([params, searchParams]);
  if (!DocumentTemplateSlugSchema.safeParse(slug).success) notFound();
  redirect(
    `${paths.teacher.documents.detail('new')}?systemTemplate=${encodeURIComponent(slug)}${preview === '1' ? '&preview=1' : ''}`
  );
}
