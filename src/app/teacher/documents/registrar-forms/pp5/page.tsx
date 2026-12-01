import { paths } from 'src/routes/paths';

import { InternalFormDocumentView } from 'src/sections/documents/view/internal-form-document-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

type Props = { searchParams: Promise<{ preview?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const { preview } = await searchParams;
  const registrarForms = paths.teacher.documents.registrarForms;

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <InternalFormDocumentView
        backPath={registrarForms}
        documentsPath={paths.teacher.documents.my}
        initialPreview={preview === '1'}
      />
    </DepartmentPermissionGuard>
  );
}
