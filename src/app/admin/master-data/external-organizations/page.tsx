import { ExternalOrganizationListView } from 'src/sections/document-master/view/external-organization-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'หน่วยงานภายนอก' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <ExternalOrganizationListView />
    </DepartmentPermissionGuard>
  );
}
