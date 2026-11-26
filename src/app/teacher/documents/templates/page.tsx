import { SchoolDocumentTemplatesView } from 'src/sections/documents/view/school-document-templates-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

// ----------------------------------------------------------------------

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <SchoolDocumentTemplatesView />
    </DepartmentPermissionGuard>
  );
}
