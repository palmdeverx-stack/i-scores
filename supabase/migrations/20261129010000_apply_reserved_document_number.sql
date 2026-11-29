begin;

alter table public.school_user_documents
  add column applied_number_reservation_id uuid;

create function public.apply_school_document_number_reservation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  reservation public.school_user_documents%rowtype;
begin
  if new.applied_number_reservation_id is not distinct from old.applied_number_reservation_id then
    return new;
  end if;

  if old.applied_number_reservation_id is not null
    or new.applied_number_reservation_id is null
    or new.status <> 'draft'
    or old.status <> 'draft'
    or new.created_by is distinct from old.created_by
    or new.incoming_registration is not null
    or new.outgoing_registration is not null
    or new.content is null
    or new.document_number is not null
    or new.document_sequence is not null
    or new.reserved_at is not null then
    raise exception 'Document cannot receive a reserved number' using errcode = '23514';
  end if;

  perform 1 from public.schools where id = new.school_id for update;

  delete from public.school_user_documents as source
    where source.id = new.applied_number_reservation_id
      and source.school_id = new.school_id
      and source.created_by = new.created_by
      and source.status = 'reserved'
      and source.content is null
      and source.reserved_at is not null
      and source.document_number is not null
      and source.document_sequence is not null
      and not exists (
        select 1 from public.school_document_work as work where work.document_id = source.id
      )
    returning source.* into reservation;

  if not found then
    raise exception 'Reserved document number is unavailable' using errcode = '23514';
  end if;

  new.document_number := reservation.document_number;
  new.document_sequence := reservation.document_sequence;
  new.document_number_department_id := reservation.document_number_department_id;
  new.requested_document_sequence := reservation.requested_document_sequence;
  new.reserved_at := reservation.reserved_at;
  new.planned_date := reservation.planned_date;
  new.content := pg_catalog.jsonb_set(new.content, '{documentNumber}', pg_catalog.to_jsonb(new.document_number));
  return new;
end;
$$;

revoke execute on function public.apply_school_document_number_reservation()
  from public, anon, authenticated;

-- PostgreSQL runs triggers with the same timing in name order. Apply the
-- reservation after the standard immutable-number and numbering checks.
create trigger school_documents_use_reservation
  before update of applied_number_reservation_id on public.school_user_documents
  for each row execute function public.apply_school_document_number_reservation();

commit;
