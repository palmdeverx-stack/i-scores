import { OutgoingRegistrationView } from 'src/sections/documents/view/outgoing-registration-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ลงทะเบียนหนังสือส่งภายนอก' };

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <OutgoingRegistrationView />
    </DepartmentPermissionGuard>
  );
}
