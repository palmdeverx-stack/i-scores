'use client';

import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import { useAuthContext } from 'src/auth/hooks';

import {
  listDocumentSignatureRoles,
  createDocumentSignatureRole,
  deleteDocumentSignatureRole,
  updateDocumentSignatureRole,
} from '../document-signature-role-actions';

export function DocumentSignatureRoleListView() {
  const { user } = useAuthContext();
  return (
    <MasterItemListView
      title="หน้าที่ในการลงนาม"
      description="จัดการหน้าที่ที่เลือกได้ในฟอร์มเอกสาร"
      itemLabel="หน้าที่ในการลงนาม"
      editableCode
      showCode
      showDescription
      showEnglishName={false}
      showSortOrder={false}
      queryKey={[DOCUMENT_SIGNATURE_ROLES_QUERY_KEY, user?.school_id ?? '']}
      listItems={listDocumentSignatureRoles}
      createItem={createDocumentSignatureRole}
      updateItem={updateDocumentSignatureRole}
      deleteItem={deleteDocumentSignatureRole}
    />
  );
}
