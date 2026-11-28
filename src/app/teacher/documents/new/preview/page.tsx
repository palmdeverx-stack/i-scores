import { DocumentPreviewView } from 'src/sections/documents/view/document-preview-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'พรีวิวเอกสาร' };

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <DocumentPreviewView />
    </DepartmentPermissionGuard>
  );
}
