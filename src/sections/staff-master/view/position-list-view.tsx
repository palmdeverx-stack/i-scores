'use client';

import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import {
  listStaffPositions,
  createStaffMasterItem,
  deleteStaffMasterItem,
  updateStaffMasterItem,
  STAFF_POSITIONS_QUERY_KEY,
} from '../staff-master-actions';

// ----------------------------------------------------------------------

export function PositionListView() {
  return (
    <MasterItemListView
      title="ตำแหน่ง"
      description="รายการตำแหน่งที่เลือกใช้ในข้อมูลการทำงาน"
      itemLabel="ตำแหน่ง"
      queryKey={STAFF_POSITIONS_QUERY_KEY}
      listItems={listStaffPositions}
      createItem={(values) => createStaffMasterItem({ category: 'position', ...values })}
      updateItem={updateStaffMasterItem}
      deleteItem={deleteStaffMasterItem}
    />
  );
}
