import { DocumentLayout } from 'src/sections/documents/components/document-layout';
import { SystemDocumentTemplateEditorView } from 'src/sections/documents/view/system-document-template-editor-view';

export default function Page() {
  return (
    <DocumentLayout>
      <SystemDocumentTemplateEditorView slug={null} />
    </DocumentLayout>
  );
}
