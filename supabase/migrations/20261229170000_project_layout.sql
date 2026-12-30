-- Null inherits the template. An empty hidden list explicitly shows every tab.
create function private.valid_project_layout(layout jsonb) returns boolean
language plpgsql immutable strict set search_path = '' as $$
declare
  field text;
  val jsonb;
  allowed text[];
  n integer;
begin
  if jsonb_typeof(layout) <> 'object' then return false; end if;
  for field, val in select * from jsonb_each(layout) loop
    case field
      when 'sectionOrder','hidden','overview','shortcuts' then
        if jsonb_typeof(val) <> 'array' then return false; end if;
        allowed := case field
          when 'overview' then array['next','goals','knowledge','blocked']
          when 'shortcuts' then array['action','goal','note','resource','decision','book']
          else array['overview','goals','actions','knowledge'] end;
        n := jsonb_array_length(val);
        if (field='sectionOrder' and n<>4) or (field='hidden' and n>=4)
          or (field='overview' and n=0)
          or n<>(select count(distinct value) from jsonb_array_elements_text(val) where value=any(allowed))
          then return false; end if;
      when 'books','grouped' then if jsonb_typeof(val)<>'boolean' then return false; end if;
      when 'knowledgeKind' then if not ('["all","note","resource","decision","artifact","investigation"]'::jsonb ? coalesce(val#>>'{}','')) then return false; end if;
      when 'actionFilter' then if not ('["open","ready","in_progress","testing","blocked","waiting","completed","skipped","cancelled","today","overdue","unscheduled","history"]'::jsonb ? coalesce(val#>>'{}','')) then return false; end if;
      when 'primary' then if not ('["action","goal","note","resource","decision","book"]'::jsonb ? coalesce(val#>>'{}','')) then return false; end if;
      else return false;
    end case;
  end loop;
  return true;
end $$;

alter table public.areas add column project_layout jsonb check (private.valid_project_layout(project_layout));
do $$
declare old_check name;
begin
  select conname into strict old_check from pg_constraint
    where conrelid='public.project_types'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%primary_action%';
  execute format('alter table public.project_types drop constraint %I', old_check);
end $$;

alter table public.project_types
  add column project_layout jsonb check (private.valid_project_layout(project_layout)
    and not (project_layout ?| array['primary','sectionOrder'])),
  add constraint project_types_primary_action_check check (
    primary_action in ('action','goal','note','resource','decision')
    or (primary_action='book' and coalesce((project_layout->>'books')::boolean, preset='reading'))
  );
revoke all on function private.valid_project_layout(jsonb) from public, anon;
grant execute on function private.valid_project_layout(jsonb) to authenticated;
