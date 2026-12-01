import { paths } from 'src/routes/paths';

import { RegistrarFormsView } from 'src/sections/documents/view/registrar-forms-view';

export default function Page() {
  return <RegistrarFormsView pp5Path={`${paths.teacher.documents.registrarForms}/pp5`} />;
}
