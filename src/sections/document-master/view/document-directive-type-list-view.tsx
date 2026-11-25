'use client';

import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import { useAuthContext } from 'src/auth/hooks';

import {
  listDocumentDirectiveTypes,
  createDocumentDirectiveType,
  deleteDocumentDirectiveType,
  updateDocumentDirectiveType,
} from '../document-directive-type-actions';

export function DocumentDirectiveTypeListView() {
  const { user } = useAuthContext();
  return (
    <MasterItemListView
      title="ประเภทการเกษียน / สั่งการ"
      description="จัดการรายการประเภทการเกษียนและสั่งการของโรงเรียน"
      itemLabel="ประเภทการเกษียน / สั่งการ"
      editableCode
      showCode
      showDescription
      showEnglishName={false}
      queryKey={[DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY, user?.school_id ?? '']}
      listItems={listDocumentDirectiveTypes}
      createItem={createDocumentDirectiveType}
      updateItem={updateDocumentDirectiveType}
      deleteItem={deleteDocumentDirectiveType}
    />
  );
}
