import { DocumentProposalTypeListView } from 'src/sections/document-master/view/document-proposal-type-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ประเภทการเสนอหนังสือ' };

export default function Page() {
  return (
    <DepartmentPermissionGuard>
      <DocumentProposalTypeListView />
    </DepartmentPermissionGuard>
  );
}
