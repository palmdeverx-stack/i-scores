import { DocumentLayout } from 'src/sections/documents/components/document-layout';
import { SystemDocumentTemplateEditorView } from 'src/sections/documents/view/system-document-template-editor-view';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ copyTemplate?: string | string[] }>;
}) {
  const { copyTemplate } = await searchParams;
  return (
    <DocumentLayout>
      <SystemDocumentTemplateEditorView
        slug={null}
        copySlug={typeof copyTemplate === 'string' ? copyTemplate : undefined}
      />
    </DocumentLayout>
  );
}
