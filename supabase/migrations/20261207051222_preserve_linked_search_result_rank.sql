create or replace function public.search_workspace(search_query text, result_limit integer default 20)
returns jsonb language sql stable security invoker set search_path = '' as $$
with member_workspaces as (
  select wm.workspace_id from public.workspace_members wm where wm.user_id = (select auth.uid())
), knowledge_matches as materialized (
  select entity.id, entity.workspace_id, entity.title, content.detail, content.source_inbox_item_id
  from public.entities entity
  join public.knowledge_items content on content.entity_id = entity.id and content.workspace_id = entity.workspace_id
  where entity.workspace_id in (select workspace_id from member_workspaces)
    and entity.type in ('note', 'resource', 'decision', 'artifact', 'investigation')
    and (entity.title ilike '%' || search_query || '%' or content.detail ilike '%' || search_query || '%' or content.resource_author ilike '%' || search_query || '%')
), inbox_matches as (
  select item.id, item.workspace_id, item.raw_content, item.status, item.resolved_to_ids
  from public.inbox_items item
  where item.workspace_id in (select workspace_id from member_workspaces)
    and item.raw_content ilike '%' || search_query || '%'
), replacements as (
  select item.id as source_id, item.raw_content, matched.id as knowledge_id
  from inbox_matches item
  cross join lateral (
    select id
    from knowledge_matches
    where workspace_id = item.workspace_id
      and (source_inbox_item_id = item.id or id = any(item.resolved_to_ids))
    order by title, id
    limit 1
  ) matched
  where item.status = 'resolved'
), replacement_ranks as (
  -- The linked result can inherit the earliest position among the sources it replaces.
  select distinct on (knowledge_id) knowledge_id, raw_content, source_id
  from replacements
  order by knowledge_id, raw_content, source_id
), results as (
  select entity.id, 'goal'::text as type, entity.title, goal.outcome as detail, '/goals/' || entity.id::text as route
    from public.goals goal join public.entities entity on entity.id = goal.id
    where goal.workspace_id in (select workspace_id from member_workspaces) and (goal.title ilike '%' || search_query || '%' or goal.outcome ilike '%' || search_query || '%')
  union all select action.id, 'action', action.title, action.detail, '/actions/' || action.id::text from public.actions action
    where action.workspace_id in (select workspace_id from member_workspaces) and (action.title ilike '%' || search_query || '%' or action.detail ilike '%' || search_query || '%')
  union all select id, 'knowledge', title, detail, '/knowledge/' || id::text from knowledge_matches
  union all select area.id, 'project', area.name, area.description, '/projects/' || area.id::text from public.areas area
    where area.workspace_id in (select workspace_id from member_workspaces) and area.archived_at is null and area.trashed_at is null
      and (area.name ilike '%' || search_query || '%' or area.description ilike '%' || search_query || '%')
  union all select item.id, 'inbox', item.raw_content, null, '/knowledge?section=inbox&item=' || item.id::text
    from inbox_matches item
    where not exists (select 1 from replacements where source_id = item.id)
), limited as (
  select result.*, coalesce(replacement.raw_content, result.title) as sort_title,
    coalesce(replacement.source_id, result.id) as sort_id
  from results result
  left join replacement_ranks replacement on result.type = 'knowledge' and replacement.knowledge_id = result.id
    and (replacement.raw_content, replacement.source_id) < (result.title, result.id)
  where length(btrim(search_query)) >= 2
  order by sort_title, sort_id, result.id
  limit greatest(1, least(coalesce(result_limit, 20), 20))
)
select coalesce(jsonb_agg(jsonb_build_object('id', limited.id, 'type', limited.type, 'title', limited.title, 'detail', limited.detail, 'route', limited.route)
  order by limited.sort_title, limited.sort_id, limited.id), '[]'::jsonb)
from limited;
$$;
