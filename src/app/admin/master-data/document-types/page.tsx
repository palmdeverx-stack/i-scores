import { DocumentTypeListView } from 'src/sections/document-master/view/document-type-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ประเภทเอกสาร' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <DocumentTypeListView />
    </DepartmentPermissionGuard>
  );
}
