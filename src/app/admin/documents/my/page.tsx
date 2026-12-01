import { redirect } from 'next/navigation';

import { paths } from 'src/routes/paths';

import { MyDocumentListView } from 'src/sections/documents/view/my-document-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

// ----------------------------------------------------------------------

type Props = { searchParams: Promise<{ form?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const { form } = await searchParams;
  if (form === 'pp5') redirect(`${paths.admin.documents.registrarForms}/pp5?create=1`);

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <MyDocumentListView allowGrid showUpdatedAt showNumberUnderTitle />
    </DepartmentPermissionGuard>
  );
}
