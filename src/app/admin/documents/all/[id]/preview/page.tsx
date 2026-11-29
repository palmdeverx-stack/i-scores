import { SchoolDocumentDetailView } from 'src/sections/documents/view/school-document-detail-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'พรีวิวเอกสาร' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <SchoolDocumentDetailView id={id} />
    </DepartmentPermissionGuard>
  );
}
