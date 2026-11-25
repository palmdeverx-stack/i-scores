import { DocumentWorkflowGuideView } from 'src/sections/documents/view/document-workflow-guide-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

export const metadata = { title: 'คู่มือขั้นตอนงานเอกสาร' };

export default function Page() {
  return (
    <DepartmentPermissionGuard permission="documents.access">
      <DocumentWorkflowGuideView />
    </DepartmentPermissionGuard>
  );
}
