begin;

create function public.queue_number_after_self_signing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.school_document_types as document_type
    where document_type.school_id = new.school_id
      and document_type.id::text = new.content->>'documentTypeId'
      and document_type.approval_route->>'numberingTiming' = 'after_signing'
      and document_type.approval_route->>'numbering' in ('issue', 'department')
  ) then
    perform public.advance_school_document_workflow_for(new.school_id, new.id, 'SIGNATORY');
  end if;
  return new;
end;
$$;

revoke all on function public.queue_number_after_self_signing() from public, anon, authenticated;

create trigger school_documents_queue_self_signed_numbering
after update of status on public.school_user_documents
for each row
when (
  old.status = 'draft'
  and new.status = 'submitted'
  and new.incoming_registration is null
  and new.outgoing_registration is null
  and new.content->>'selfSignBeforeSubmit' = 'true'
)
execute function public.queue_number_after_self_signing();

commit;
