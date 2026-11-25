import { DocumentContactGroupListView } from 'src/sections/document-master/view/document-contact-group-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'รายชื่อบุคคล' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <DocumentContactGroupListView />
    </DepartmentPermissionGuard>
  );
}
