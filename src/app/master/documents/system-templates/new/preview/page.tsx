import { DocumentLayout } from 'src/sections/documents/components/document-layout';
import { DocumentPreviewView } from 'src/sections/documents/view/document-preview-view';

export const metadata = { title: 'พรีวิวแม่แบบกลาง' };

export default function Page() {
  return (
    <DocumentLayout>
      <DocumentPreviewView systemTemplateSlug={null} />
    </DocumentLayout>
  );
}
