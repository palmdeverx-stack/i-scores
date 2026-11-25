import { OutgoingRegistrationView } from 'src/sections/documents/view/outgoing-registration-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ข้อมูลทะเบียนหนังสือส่ง' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <OutgoingRegistrationView id={id} />
    </DepartmentPermissionGuard>
  );
}
