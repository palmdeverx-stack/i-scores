import { DocumentWorkView } from 'src/sections/documents/view/document-work-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'งานของฉัน' };

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <DocumentWorkView fullWidth allowGrid />
    </DepartmentPermissionGuard>
  );
}
