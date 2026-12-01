import { paths } from 'src/routes/paths';

import { InternalFormDocumentView } from 'src/sections/documents/view/internal-form-document-view';

import { DepartmentPermissionGuard } from 'src/auth/guard';

type Props = { searchParams: Promise<{ preview?: string | string[]; create?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const { preview, create } = await searchParams;
  const registrarForms = paths.admin.documents.registrarForms;

  return (
    <DepartmentPermissionGuard permission="documents.access">
      <InternalFormDocumentView
        key={create === '1' ? 'create' : 'template'}
        backPath={registrarForms}
        documentsPath={paths.admin.documents.my}
        templateMode={create !== '1'}
        initialPreview={preview === '1'}
      />
    </DepartmentPermissionGuard>
  );
}
