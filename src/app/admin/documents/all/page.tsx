import { SchoolDocumentListView } from 'src/sections/documents/view/school-document-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <SchoolDocumentListView />
    </DepartmentPermissionGuard>
  );
}
