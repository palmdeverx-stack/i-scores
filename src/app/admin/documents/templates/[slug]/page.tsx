import { notFound } from 'next/navigation';

import { DocumentEditorView } from 'src/sections/documents/view/document-editor-view';
import { DocumentTemplateSlugSchema } from 'src/sections/documents/document-template-schema';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!DocumentTemplateSlugSchema.safeParse(slug).success) notFound();

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <DocumentEditorView templateEditorSlug={slug} />
    </DepartmentPermissionGuard>
  );
}
