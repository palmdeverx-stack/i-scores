import { DocumentSignatureRoleListView } from 'src/sections/document-master/view/document-signature-role-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'หน้าที่ในการลงนาม' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <DocumentSignatureRoleListView />
    </DepartmentPermissionGuard>
  );
}
