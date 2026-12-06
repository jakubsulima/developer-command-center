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
  union all select item.id, 'inbox', item.raw_content, null, '/knowledge?section=inbox&item=' || item.id::text from public.inbox_items item
    where item.workspace_id in (select workspace_id from member_workspaces) and item.raw_content ilike '%' || search_query || '%'
      and (item.status <> 'resolved' or not exists (
        select 1 from knowledge_matches matched
        where matched.workspace_id = item.workspace_id
          and (matched.source_inbox_item_id = item.id or matched.id = any(item.resolved_to_ids))
      ))
), limited as (
  select * from results where length(btrim(search_query)) >= 2 order by title, id limit greatest(1, least(coalesce(result_limit, 20), 20))
)
select coalesce(jsonb_agg(jsonb_build_object('id', limited.id, 'type', limited.type, 'title', limited.title, 'detail', limited.detail, 'route', limited.route) order by limited.title, limited.id), '[]'::jsonb) from limited;
$$;
