import { IncomingRegistrationView } from 'src/sections/documents/view/incoming-registration-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <IncomingRegistrationView id={id} />
    </DepartmentPermissionGuard>
  );
}
