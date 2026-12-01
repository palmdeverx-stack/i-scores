import { redirect } from 'next/navigation';

import { paths } from 'src/routes/paths';

import { MyDocumentListView } from 'src/sections/documents/view/my-document-list-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

// ----------------------------------------------------------------------

type Props = { searchParams: Promise<{ form?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const { form } = await searchParams;
  if (form === 'pp5') redirect(`${paths.teacher.documents.registrarForms}/pp5`);

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <MyDocumentListView detailBasePath={paths.teacher.documents.root} allowGrid showUpdatedAt />
    </DepartmentPermissionGuard>
  );
}
