'use client';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import {
  listDocumentTypes,
  createDocumentType,
  deleteDocumentType,
  updateDocumentType,
} from '../document-type-actions';

export function DocumentTypeListView() {
  return (
    <MasterItemListView
      title="ประเภทเอกสาร"
      description="จัดการรายการประเภทเอกสารธุรการของโรงเรียน"
      itemLabel="ประเภทเอกสาร"
      showDescription
      showSourceRule
      showApprovalRoute
      showSortOrder={false}
      queryKey={['document-types']}
      listItems={listDocumentTypes}
      createItem={createDocumentType}
      updateItem={updateDocumentType}
      deleteItem={deleteDocumentType}
    />
  );
}
