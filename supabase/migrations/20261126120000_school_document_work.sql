create table public.school_document_work (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  document_id uuid not null references public.school_user_documents(id) on delete cascade,
  sender_id uuid references public.app_users(id) on delete set null,
  assignee_id uuid not null references public.app_users(id) on delete cascade,
  assignee_name text not null,
  role_code text not null,
  role_name text not null,
  due_date date,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  result text check (result in ('done', 'approved', 'rejected', 'returned')),
  note text check (char_length(note) <= 2000),
  check ((completed_at is null) = (result is null))
);

create unique index school_document_work_pending_idx
  on public.school_document_work(document_id, assignee_id, role_code)
  where completed_at is null;
create index school_document_work_assignee_idx
  on public.school_document_work(school_id, assignee_id, created_at desc);
create index school_document_work_sender_idx
  on public.school_document_work(school_id, sender_id, created_at desc);

alter table public.school_document_work enable row level security;
revoke all on public.school_document_work from public, anon, authenticated;
grant select, insert, update on public.school_document_work to service_role;
