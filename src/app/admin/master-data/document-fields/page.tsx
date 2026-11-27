import { DocumentFieldListView } from 'src/sections/document-master/view/document-field-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ช่องข้อมูลเอกสาร' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <DocumentFieldListView />
    </DepartmentPermissionGuard>
  );
}
