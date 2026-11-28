import { IncomingRegistrationDetailView } from 'src/sections/documents/view/incoming-registration-detail-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <IncomingRegistrationDetailView id={id} />
      {children}
    </DepartmentPermissionGuard>
  );
}
