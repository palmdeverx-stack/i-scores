import { DocumentWorkDetailView } from 'src/sections/documents/view/document-work-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'รายละเอียดงานเอกสาร' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <DocumentWorkDetailView key={id} workId={id} />
    </DepartmentPermissionGuard>
  );
}
