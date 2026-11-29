'use client';

import { DOCUMENT_PROPOSAL_TYPES_QUERY_KEY } from 'src/lib/document-proposal-types';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import { useAuthContext } from 'src/auth/hooks';

import {
  listDocumentProposalTypes,
  createDocumentProposalType,
  deleteDocumentProposalType,
  updateDocumentProposalType,
} from '../document-proposal-type-actions';

export function DocumentProposalTypeListView() {
  const { user } = useAuthContext();
  return (
    <MasterItemListView
      title="ประเภทการเสนอหนังสือ"
      description="กำหนดการดำเนินการที่ผู้รับทำได้ในแต่ละหัวข้อ"
      itemLabel="ประเภทการเสนอหนังสือ"
      editableCode
      showCode
      showProposalAction
      showDescription
      showEnglishName={false}
      queryKey={[DOCUMENT_PROPOSAL_TYPES_QUERY_KEY, user?.school_id ?? '']}
      listItems={listDocumentProposalTypes}
      createItem={createDocumentProposalType}
      updateItem={updateDocumentProposalType}
      deleteItem={deleteDocumentProposalType}
    />
  );
}
