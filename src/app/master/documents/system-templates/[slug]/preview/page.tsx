import { notFound } from 'next/navigation';

import { DocumentLayout } from 'src/sections/documents/components/document-layout';
import { DocumentPreviewView } from 'src/sections/documents/view/document-preview-view';
import { DocumentTemplateSlugSchema } from 'src/sections/documents/document-template-schema';

export const metadata = { title: 'พรีวิวแม่แบบกลาง' };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!DocumentTemplateSlugSchema.safeParse(slug).success) notFound();

  return (
    <DocumentLayout>
      <DocumentPreviewView systemTemplateSlug={slug} />
    </DocumentLayout>
  );
}
