create function public.preview_school_document_number(target_school uuid, target_department uuid default null)
returns jsonb
language plpgsql stable set search_path = public
as $$
declare
  school public.schools%rowtype;
  department_name text;
  number_prefix text;
  current_sequence bigint;
  next_sequence bigint;
  candidate text;
  current_number text;
begin
  select * into school from schools where id = target_school;
  if not found then return null; end if;
  number_prefix := nullif(regexp_replace(btrim(school.document_prefix), '/+$', ''), '');

  if target_department is null then
    current_sequence := school.document_sequence_current;
  else
    select name into department_name from departments
      where id = target_department and school_id = target_school;
    if not found then return null; end if;

    select counters.current_sequence into current_sequence
      from school_document_department_counters counters
      where school_id = target_school and department_id = target_department;
    current_sequence := coalesce(current_sequence, 0);
  end if;

  if current_sequence > 0 then
    select document_number into current_number from school_user_documents
      where school_id = target_school
        and document_number_department_id is not distinct from target_department
        and document_sequence = current_sequence;
    current_number := coalesce(current_number, case
      when target_department is not null then concat_ws('/',
        number_prefix,
        left(btrim(department_name), 128 - coalesce(char_length(number_prefix), 0) - char_length(current_sequence::text)),
        current_sequence::text
      )
      when nullif(btrim(school.document_prefix), '') is null then current_sequence::text
      else regexp_replace(btrim(school.document_prefix), '/+$', '') || '/' || current_sequence::text
    end);
  end if;

  next_sequence := current_sequence + 1;
  while next_sequence <= 999999999999 loop
    candidate := case
      when target_department is not null then concat_ws('/',
        number_prefix,
        left(btrim(department_name), 128 - coalesce(char_length(number_prefix), 0) - char_length(next_sequence::text)),
        next_sequence::text
      )
      when nullif(btrim(school.document_prefix), '') is null then next_sequence::text
      else regexp_replace(btrim(school.document_prefix), '/+$', '') || '/' || next_sequence::text
    end;

    if target_department is null then
      exit when not exists (
        select 1 from school_user_documents where school_id = target_school
          and document_number_department_id is null and document_sequence = next_sequence
      );
    else
      exit when not exists (
        select 1 from school_user_documents
          where school_id = target_school and document_number = candidate
      );
    end if;

    next_sequence := next_sequence + 1;
  end loop;

  return jsonb_build_object(
    'current', current_number,
    'next', case when next_sequence <= 999999999999 then candidate end
  );
end;
$$;

revoke all on function public.preview_school_document_number(uuid, uuid) from public, anon, authenticated;
grant execute on function public.preview_school_document_number(uuid, uuid) to service_role;
