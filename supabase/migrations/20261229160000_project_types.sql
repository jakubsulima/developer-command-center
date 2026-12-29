alter table public.areas drop constraint areas_preset_check,
  add constraint areas_preset_check check (preset in ('standard','reading','study','knowledge'));
alter table public.project_categories drop constraint project_categories_default_preset_check,
  add constraint project_categories_default_preset_check check (default_preset in ('standard','reading','study','knowledge'));

create table public.project_types (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100 and lower(btrim(name)) not in
    ('standardowy','standard','czytelnia','reading room','nauka','learning','baza wiedzy','knowledge base')),
  description text not null default '',
  preset text not null check (preset in ('standard','reading','study','knowledge')),
  section_order text[] not null check (cardinality(section_order) = 4 and array_ndims(section_order) = 1
    and section_order @> array['overview','goals','actions','knowledge']),
  default_view text not null check (default_view = any(section_order)),
  primary_action text not null check (primary_action in ('action','goal','note','resource','decision')
    or (primary_action = 'book' and preset = 'reading')),
  archived boolean not null default false,
  unique (workspace_id, id, preset)
);
create unique index project_types_name on public.project_types(workspace_id, lower(btrim(name)));
alter table public.project_types enable row level security;
create policy "workspace project types" on public.project_types for all to authenticated
  using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
revoke all on public.project_types from public, anon, authenticated;
grant select, insert, update on public.project_types to authenticated;

alter table public.areas add column project_type_id uuid,
  add constraint areas_project_type_fk foreign key (workspace_id, project_type_id, preset)
    references public.project_types(workspace_id,id,preset),
  add constraint areas_type_needs_preset check (project_type_id is null or preset is not null);
create index areas_project_type_idx on public.areas(workspace_id,project_type_id) where project_type_id is not null;

create function private.check_project_type() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_table_name = 'project_types' then
    if (new.id,new.workspace_id,new.preset) is distinct from (old.id,old.workspace_id,old.preset) then
      raise exception 'project_type_base_immutable';
    end if;
  elsif new.project_type_id is not null and (tg_op = 'INSERT' or new.project_type_id is distinct from old.project_type_id
    or new.workspace_id is distinct from old.workspace_id) then
    perform 1 from public.project_types where id = new.project_type_id and workspace_id = new.workspace_id
      and not archived for share;
    if not found then raise exception 'project_type_unavailable'; end if;
  end if;
  return new;
end $$;
revoke all on function private.check_project_type() from public, anon, authenticated;
create trigger project_type_base before update on public.project_types for each row execute function private.check_project_type();
create trigger project_type_assignment before insert or update of workspace_id,project_type_id on public.areas
  for each row execute function private.check_project_type();
