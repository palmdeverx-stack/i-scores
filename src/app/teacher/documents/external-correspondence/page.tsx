import { paths } from 'src/routes/paths';

import { MyDocumentListView } from 'src/sections/documents/view/my-document-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'หนังสือรับ–ส่งภายนอก' };

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <MyDocumentListView
        detailBasePath={paths.teacher.documents.root}
        externalCorrespondence
        allowGrid
      />
    </DepartmentPermissionGuard>
  );
}
