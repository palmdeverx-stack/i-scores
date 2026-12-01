create table public.marketplace_template_views (
  template_slug text primary key,
  view_count bigint not null default 0 check (view_count >= 0)
);
alter table public.marketplace_template_views enable row level security;
revoke all on public.marketplace_template_views from public, anon, authenticated;
grant select, insert, update on public.marketplace_template_views to service_role;

create function public.record_marketplace_template_view(template text)
returns void language sql set search_path = '' as $$
  insert into public.marketplace_template_views (template_slug, view_count)
  values (template, 1)
  on conflict (template_slug) do update
  set view_count = public.marketplace_template_views.view_count + 1;
$$;
revoke all on function public.record_marketplace_template_view(text) from public, anon, authenticated;
grant execute on function public.record_marketplace_template_view(text) to service_role;

create index marketplace_free_documents_template_slug_idx
  on public.marketplace_free_documents (template_slug);

create function public.read_marketplace_document_metrics()
returns table (slug text, created_count bigint, view_count bigint)
language sql stable set search_path = '' as $$
  with creations as (
    select template_slug, count(*) as created_count
    from public.marketplace_free_documents
    group by template_slug
  )
  select templates.slug, coalesce(creations.created_count, 0), coalesce(views.view_count, 0)
  from public.system_document_templates templates
  left join creations on creations.template_slug = templates.slug
  left join public.marketplace_template_views views on views.template_slug = templates.slug
  where templates.version = 'published'
    and templates.data->'content'->>'marketplaceFree' = 'true';
$$;
revoke all on function public.read_marketplace_document_metrics() from public, anon, authenticated;
grant execute on function public.read_marketplace_document_metrics() to service_role;
