alter table public.marketplace_free_documents
  drop constraint if exists marketplace_free_documents_template_slug_check,
  add constraint marketplace_free_documents_template_slug_check
    check (char_length(template_slug) <= 80 and template_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column template_name text check (char_length(template_name) between 1 and 200),
  add column page_layout jsonb not null default '{}'::jsonb
    check (jsonb_typeof(page_layout) = 'object');

update public.marketplace_free_documents
set template_name = case template_slug
  when 'blank' then 'เอกสารเปล่า'
  when 'memo' then 'บันทึกข้อความ'
end
where template_slug in ('blank', 'memo');
