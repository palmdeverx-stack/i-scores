import { DocumentFieldListView } from 'src/sections/document-master/view/document-field-list-view';

export const metadata = { title: 'ช่องข้อมูลเอกสาร' };

export default function Page() {
  return <DocumentFieldListView allowCreate />;
}
