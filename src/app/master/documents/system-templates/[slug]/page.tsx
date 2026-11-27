import { notFound, redirect } from 'next/navigation';

import { paths } from 'src/routes/paths';

import { DocumentLayout } from 'src/sections/documents/components/document-layout';
import { DocumentTemplateSlugSchema } from 'src/sections/documents/document-template-schema';
import { SystemDocumentTemplateEditorView } from 'src/sections/documents/view/system-document-template-editor-view';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const [{ slug }, { preview }] = await Promise.all([params, searchParams]);
  if (!DocumentTemplateSlugSchema.safeParse(slug).success) notFound();
  if (preview === '1') {
    redirect(`${paths.master.systemDocumentTemplates}/${encodeURIComponent(slug)}/preview`);
  }
  return (
    <DocumentLayout>
      <SystemDocumentTemplateEditorView slug={slug} />
    </DocumentLayout>
  );
}
