'use client';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import {
  listDocumentContactGroups,
  createDocumentContactGroup,
  deleteDocumentContactGroup,
  updateDocumentContactGroup,
} from '../document-contact-group-actions';

export function DocumentContactGroupListView() {
  return (
    <MasterItemListView
      title="หนังสือส่งออกเรียน"
      description="จัดกลุ่มรายชื่อสำหรับเลือกผู้รับหนังสือ"
      itemLabel="กลุ่มรายชื่อ"
      showPeople
      showSortOrder={false}
      queryKey={['document-contact-groups']}
      listItems={listDocumentContactGroups}
      createItem={createDocumentContactGroup}
      updateItem={updateDocumentContactGroup}
      deleteItem={deleteDocumentContactGroup}
    />
  );
}
