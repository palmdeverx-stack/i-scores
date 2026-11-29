begin;

alter table public.school_user_documents add column archive_location jsonb;

create function public.archive_forwarded_school_document(
  target_school uuid, target_document uuid, owner_id uuid, location jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  archived jsonb;
begin
  perform 1 from public.school_user_documents
  where id = target_document and school_id = target_school and created_by = owner_id
    and status = 'ready' and archive_location is null
  for update;
  if not found then return null; end if;

  if not exists (
    select 1 from public.school_document_work
    where document_id = target_document and school_id = target_school
      and role_code in ('READY_FORWARD', 'READY_ACKNOWLEDGE')
  ) or exists (
    select 1 from public.school_document_work
    where document_id = target_document and school_id = target_school
      and role_code in ('READY_FORWARD', 'READY_ACKNOWLEDGE')
      and (completed_at is null or result is distinct from 'done')
  ) then return null; end if;

  update public.school_user_documents
  set archive_location = location || jsonb_build_object('archivedAt', now())
  where id = target_document
  returning archive_location into archived;
  return archived;
end;
$$;

revoke all on function public.archive_forwarded_school_document(uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.archive_forwarded_school_document(uuid, uuid, uuid, jsonb)
  to service_role;

create function public.check_archived_document_forward()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.school_user_documents
  where id = new.document_id and school_id = new.school_id and archive_location is null
  for update;
  if not found then
    raise exception 'Archived documents cannot be forwarded' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_archived_document_forward
before insert on public.school_document_work
for each row
when (new.role_code in ('READY_FORWARD', 'READY_ACKNOWLEDGE'))
execute function public.check_archived_document_forward();

notify pgrst, 'reload schema';

commit;
