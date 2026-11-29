begin;

create table public.school_document_proposal_types (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text not null check (code ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text check (char_length(description) <= 1000),
  sort_order integer not null check (sort_order >= 0),
  is_active boolean not null default true,
  action text not null check (action in ('acknowledge', 'comment', 'verify', 'instruct', 'approve')),
  unique (school_id, code)
);

create unique index school_document_proposal_types_school_name_idx
  on public.school_document_proposal_types (school_id, lower(btrim(name)));

alter table public.school_document_proposal_types enable row level security;
revoke all on public.school_document_proposal_types from public, anon, authenticated;
grant select, insert, update, delete on public.school_document_proposal_types to service_role;

create function public.seed_school_document_proposal_types(target_school_id uuid)
returns void language sql set search_path = '' as $$
  insert into public.school_document_proposal_types (school_id, code, name, action, sort_order)
  select target_school_id, defaults.code, defaults.name, defaults.action, defaults.sort_order
  from (values
    ('ACKNOWLEDGE', 'เพื่อทราบ', 'acknowledge', 10),
    ('COMMENT', 'ขอความเห็น', 'comment', 20),
    ('VERIFY', 'ขอให้ตรวจสอบ', 'verify', 30),
    ('INSTRUCT', 'พิจารณาสั่งการ', 'instruct', 40),
    ('APPROVE', 'พิจารณาอนุมัติ', 'approve', 50)
  ) as defaults(code, name, action, sort_order)
  on conflict (school_id, code) do nothing;
$$;

create function public.seed_new_school_document_proposal_types()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform public.seed_school_document_proposal_types(new.id);
  return new;
end;
$$;

revoke all on function public.seed_school_document_proposal_types(uuid)
  from public, anon, authenticated;
revoke all on function public.seed_new_school_document_proposal_types()
  from public, anon, authenticated;

create trigger seed_new_school_document_proposal_types
  after insert on public.schools
  for each row execute function public.seed_new_school_document_proposal_types();

select public.seed_school_document_proposal_types(id) from public.schools;

create function public.snapshot_school_document_proposal_action()
returns trigger language plpgsql set search_path = '' as $$
declare
  proposal record;
begin
  select master.name, master.action into proposal
  from public.school_user_documents as document
  join public.school_document_proposal_types as master
    on master.school_id = document.school_id
    and lower(btrim(master.name)) = lower(btrim(document.content->>'incomingProposalSubject'))
    and master.is_active
  where document.id = new.document_id and document.school_id = new.school_id;

  if found then
    new.role_code := 'PROPOSAL_' || upper(proposal.action);
    new.role_name := proposal.name;
  end if;
  return new;
end;
$$;

revoke all on function public.snapshot_school_document_proposal_action()
  from public, anon, authenticated;

create trigger snapshot_school_document_proposal_action
  before insert on public.school_document_work
  for each row when (new.role_code = 'INCOMING_REVIEW')
  execute function public.snapshot_school_document_proposal_action();

commit;
