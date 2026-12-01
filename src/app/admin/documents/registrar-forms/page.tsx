import { paths } from 'src/routes/paths';

import { RegistrarFormsView } from 'src/sections/documents/view/registrar-forms-view';

export default function Page() {
  return <RegistrarFormsView manage pp5Path={`${paths.admin.documents.registrarForms}/pp5`} />;
}
