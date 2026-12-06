-- Keep filters in one read path for the paginated list, item matches and grouped Library.
create function private.read_knowledge_page(
  grouped boolean,
  target_item_id uuid,
  target_workspace_id uuid,
  page_size integer default 50,
  cursor_sort_value text default null,
  cursor_id uuid default null,
  target_resource_format text default null,
  target_reading_status text default null,
  target_knowledge_kind text default null,
  target_search_text text default null,
  target_project_id uuid default null,
  target_goal_id uuid default null,
  target_visibility text default 'active',
  target_revisit_on date default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
with search as (
  select private.knowledge_search_text(nullif(btrim(target_search_text), '')) as term
), relevant_projects as (
  select project.id, strpos(private.knowledge_search_text(project.name), search.term) > 0 as matches_search
  from public.areas project cross join search
  where project.workspace_id = target_workspace_id
    and (project.id = target_project_id
      or strpos(private.knowledge_search_text(project.name), search.term) > 0)
), linked_projects as materialized (
  select link.knowledge_entity_id, project.id as project_id, project.matches_search
  from public.knowledge_links link
  left join public.goals direct_goal on direct_goal.id = link.goal_id and direct_goal.workspace_id = link.workspace_id
  left join public.actions action on action.id = link.action_id and action.workspace_id = link.workspace_id
  left join public.goals action_goal on action_goal.id = action.goal_id and action_goal.workspace_id = link.workspace_id
  left join public.recurring_action_templates recurring on recurring.id = link.recurring_template_id and recurring.workspace_id = link.workspace_id
  left join public.goals recurring_goal on recurring_goal.id = recurring.goal_id and recurring_goal.workspace_id = link.workspace_id
  join relevant_projects project on project.id in (
    link.area_id, direct_goal.area_id, action.area_id, action_goal.area_id, recurring.area_id, recurring_goal.area_id
  )
  where link.workspace_id = target_workspace_id
    and (target_item_id is null or link.knowledge_entity_id = target_item_id or exists (
      select 1 from public.knowledge_links source
      where source.workspace_id = target_workspace_id and source.meaning = 'source'
        and source.target_knowledge_entity_id = target_item_id
        and source.knowledge_entity_id = link.knowledge_entity_id
    ))
), project_context as (
  select knowledge_entity_id, project_id, matches_search
  from linked_projects
  union
  select source.target_knowledge_entity_id, project.project_id, project.matches_search
  from public.knowledge_links source
  join linked_projects project on project.knowledge_entity_id = source.knowledge_entity_id
  where source.workspace_id = target_workspace_id and source.meaning = 'source'
    and source.target_knowledge_entity_id is not null
    and (target_item_id is null or source.target_knowledge_entity_id = target_item_id)
), candidates as materialized (
  select entity.id, entity.type, entity.title, content.revisit_on, content.created_at, content.updated_at,
    case when private.knowledge_search_text(btrim(entity.title)) = search.term then 2
         when strpos(private.knowledge_search_text(entity.title), search.term) > 0 then 1 else 0 end as relevance
  from public.entities entity
  join public.knowledge_items content on content.entity_id = entity.id and content.workspace_id = entity.workspace_id
  cross join search
  where entity.workspace_id = target_workspace_id
    and (target_item_id is null or entity.id = target_item_id)
    and private.is_workspace_member(entity.workspace_id)
    and entity.type in ('note', 'resource', 'decision', 'artifact', 'investigation')
    and (target_visibility is null or target_visibility = 'all'
      or (target_visibility = 'active' and entity.archived_at is null and entity.trashed_at is null)
      or (target_visibility = 'archived' and entity.archived_at is not null and entity.trashed_at is null)
      or (target_visibility = 'trashed' and entity.trashed_at is not null))
    and (target_revisit_on is null or (entity.type in ('resource','note') and entity.archived_at is null and entity.trashed_at is null and content.revisit_on <= target_revisit_on))
    and (target_resource_format is null or content.resource_format = target_resource_format)
    and (target_reading_status is null or (content.resource_format = 'book' and content.reading_status = target_reading_status))
    and (search.term is null
      or strpos(private.knowledge_search_text(entity.title), search.term) > 0
      or strpos(private.knowledge_search_text(content.detail), search.term) > 0
      or strpos(private.knowledge_search_text(content.resource_author), search.term) > 0
      or strpos(private.knowledge_search_text(content.source_url), search.term) > 0
      or exists (
        select 1 from project_context context
        where context.knowledge_entity_id = entity.id and context.matches_search
      ))
    and (target_goal_id is null or exists (
      select 1 from public.knowledge_links link
      left join public.actions action on action.id = link.action_id and action.workspace_id = link.workspace_id
      where link.workspace_id = target_workspace_id and link.knowledge_entity_id = entity.id
        and (link.goal_id = target_goal_id or action.goal_id = target_goal_id)
    ))
    and (target_project_id is null or exists (
      select 1 from project_context context
      where context.knowledge_entity_id = entity.id and context.project_id = target_project_id
    ))
), filtered as materialized (
  select candidates.*,
    case when grouped then null
         when target_revisit_on is not null then lpad((date '9999-12-31' - revisit_on)::text, 8, '0')
         else relevance::text || '|' || to_char(updated_at at time zone 'UTC', 'YYYYMMDDHH24MISSUS') end as sort_key
  from candidates
  where target_knowledge_kind is null or type::text = target_knowledge_kind
), duplicate_result_titles as (
  select lower(btrim(title)) as title_key
  from filtered
  where type = 'artifact'
  group by lower(btrim(title))
  having count(*) > 1
), ranked as (
  select filtered.*, row_number() over (order by sort_key desc, id desc) as row_no
  from filtered
  where not grouped and (cursor_sort_value is null or (sort_key, id::text) < (cursor_sort_value, cursor_id::text))
  order by sort_key desc, id desc
  limit greatest(1, least(coalesce(page_size, 50), 100)) + 1
), section_ranked as (
  select id, type, title, sort_key, created_at,
    row_number() over (partition by type order by created_at desc nulls last, id desc) as row_no
  from filtered
  where grouped
), visible as (
  select id, type, title, sort_key, created_at, row_no
  from ranked where row_no <= greatest(1, least(coalesce(page_size, 50), 100))
  union all
  select id, type, title, sort_key, created_at, row_no
  from section_ranked where row_no <= 3
)
select jsonb_build_object(
  'items', coalesce((
    select jsonb_agg(public.get_knowledge_item(item.id) order by
      case when grouped then item.type end,
      case when grouped then item.created_at end desc nulls last,
      item.sort_key desc, item.id desc)
    from visible item
  ), '[]'::jsonb),
  'nextCursor', case when exists (select 1 from ranked where row_no = greatest(1, least(coalesce(page_size, 50), 100)) + 1)
    then (select jsonb_build_object('sortValue', item.sort_key, 'id', item.id) from visible item order by item.row_no desc limit 1)
    else null end,
  'duplicateResultIds', coalesce((
    select jsonb_agg(item.id order by item.row_no)
    from visible item
    join duplicate_result_titles duplicate on duplicate.title_key = lower(btrim(item.title))
    where item.type = 'artifact'
  ), '[]'::jsonb),
  'kindCounts', coalesce((select jsonb_object_agg(type, n) from (select type, count(*) as n from candidates group by type) counts), '{}'::jsonb),
  'totalCount', (select count(*) from filtered)
);
$$;

revoke all on function private.read_knowledge_page(boolean, uuid, uuid, integer, text, uuid, text, text, text, text, uuid, uuid, text, date) from public, anon;
grant execute on function private.read_knowledge_page(boolean, uuid, uuid, integer, text, uuid, text, text, text, text, uuid, uuid, text, date) to authenticated;

create or replace function public.get_knowledge_page(
  target_item_id uuid,
  target_workspace_id uuid,
  page_size integer default 50,
  cursor_sort_value text default null,
  cursor_id uuid default null,
  target_resource_format text default null,
  target_reading_status text default null,
  target_knowledge_kind text default null,
  target_search_text text default null,
  target_project_id uuid default null,
  target_goal_id uuid default null,
  target_visibility text default 'active',
  target_revisit_on date default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
select private.read_knowledge_page(
  false, target_item_id, target_workspace_id, page_size, cursor_sort_value, cursor_id,
  target_resource_format, target_reading_status, target_knowledge_kind, target_search_text,
  target_project_id, target_goal_id, target_visibility, target_revisit_on
);
$$;

create function public.get_knowledge_sections(
  target_workspace_id uuid,
  target_project_id uuid default null,
  target_goal_id uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
select private.read_knowledge_page(
  grouped => true,
  target_item_id => null,
  target_workspace_id => target_workspace_id,
  target_project_id => target_project_id,
  target_goal_id => target_goal_id
);
$$;

revoke all on function public.get_knowledge_sections(uuid, uuid, uuid) from public, anon;
grant execute on function public.get_knowledge_sections(uuid, uuid, uuid) to authenticated;
