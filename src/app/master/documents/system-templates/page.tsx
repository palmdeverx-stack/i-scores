import { DocumentLayout } from 'src/sections/documents/components/document-layout';
import { SchoolDocumentTemplatesView } from 'src/sections/documents/view/school-document-templates-view';

export default function Page() {
  return (
    <DocumentLayout>
      <SchoolDocumentTemplatesView system />
    </DocumentLayout>
  );
}
