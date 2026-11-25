'use client';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import {
  listExternalOrganizations,
  createExternalOrganization,
  deleteExternalOrganization,
  updateExternalOrganization,
} from '../external-organization-actions';

export function ExternalOrganizationListView() {
  return (
    <MasterItemListView
      title="หน่วยงานภายนอก"
      description="จัดการรายการหน่วยงานภายนอกที่ติดต่อกับโรงเรียน"
      itemLabel="หน่วยงานภายนอก"
      showExternalOrganizationDetails
      showSortOrder={false}
      queryKey={['external-organizations']}
      listItems={listExternalOrganizations}
      createItem={createExternalOrganization}
      updateItem={updateExternalOrganization}
      deleteItem={deleteExternalOrganization}
    />
  );
}
