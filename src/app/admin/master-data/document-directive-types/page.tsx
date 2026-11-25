import { DocumentDirectiveTypeListView } from 'src/sections/document-master/view/document-directive-type-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ประเภทการเกษียน / สั่งการ' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <DocumentDirectiveTypeListView />
    </DepartmentPermissionGuard>
  );
}
