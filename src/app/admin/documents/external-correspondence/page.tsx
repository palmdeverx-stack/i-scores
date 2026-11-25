import { paths } from 'src/routes/paths';

import { MyDocumentListView } from 'src/sections/documents/view/my-document-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'หนังสือรับ–ส่งภายนอก' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string | string[] }>;
}) {
  const { direction } = await searchParams;
  const initialDirection = direction === 'outgoing' ? 'outgoing' : 'incoming';

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <MyDocumentListView
        detailBasePath={paths.admin.documents.root}
        key={initialDirection}
        initialDirection={initialDirection}
        externalCorrespondence
        allowGrid
      />
    </DepartmentPermissionGuard>
  );
}
