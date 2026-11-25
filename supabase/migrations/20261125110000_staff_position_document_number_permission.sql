alter table public.staff_master_items
  add column can_issue_document_number boolean not null default false,
  add constraint staff_master_document_number_permission_position_only
    check (category = 'position' or not can_issue_document_number);
