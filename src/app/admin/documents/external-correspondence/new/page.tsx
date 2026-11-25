import { IncomingRegistrationView } from 'src/sections/documents/view/incoming-registration-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'ลงทะเบียนหนังสือรับภายนอก' };

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <IncomingRegistrationView />
    </DepartmentPermissionGuard>
  );
}
