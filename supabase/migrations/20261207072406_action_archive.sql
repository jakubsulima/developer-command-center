create index actions_archive_page_idx on public.actions (workspace_id, archived_at desc, id desc)
  where archived_at is not null and trashed_at is null;

create index activity_action_visibility_history_idx
  on public.activity_events (workspace_id, (entity_ids[1]), occurred_at desc, id desc)
  where command_name = 'set_action_visibility_checked';

create function private.action_context_visibility(action public.actions)
returns text language sql stable security invoker set search_path = '' as $$
select case
  when (action.goal_id is not null and (goal.id is null or goal.trashed_at is not null))
    or (action.area_id is not null and (project.id is null or project.trashed_at is not null))
    or (goal.area_id is not null and (group_project.id is null or group_project.trashed_at is not null))
  then 'trashed'
  when goal.archived_at is not null or project.archived_at is not null or group_project.archived_at is not null
  then 'archived'
  else 'active'
end
from (values (action.workspace_id)) as workspace(id)
left join public.goals goal on goal.id = action.goal_id and goal.workspace_id = workspace.id
left join public.areas project on project.id = action.area_id and project.workspace_id = workspace.id
left join public.areas group_project on group_project.id = goal.area_id and group_project.workspace_id = workspace.id;
$$;

create function private.action_payload(action public.actions)
returns jsonb language sql stable security invoker set search_path = '' as $$
select jsonb_build_object(
  'id', action.id, 'version', action.version, 'goalId', action.goal_id, 'areaId', action.area_id,
  'title', action.title, 'detail', action.detail, 'archivedAt', action.archived_at, 'trashedAt', action.trashed_at, 'reviewOn', action.review_on, 'status', action.status, 'priority', action.priority, 'blocker', action.blocker,
  'position', action.position, 'isNext', action.is_next, 'pinnedToToday', action.pinned_to_today,
  'scheduledFor', action.scheduled_for, 'completedAt', action.completed_at, 'skippedAt', action.skipped_at,
  'cancelledAt', action.cancelled_at, 'recurringTemplateId', action.recurring_template_id,
  'occurrenceDate', action.occurrence_date, 'checklist', action.checklist,
  'legacySourceId', action.legacy_source_id, 'createdAt', action.created_at, 'updatedAt', action.updated_at
);
$$;

revoke all on function private.action_context_visibility(public.actions), private.action_payload(public.actions) from public, anon;
grant execute on function private.action_context_visibility(public.actions), private.action_payload(public.actions) to authenticated;

create or replace function public.get_action_item(target_action_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
select private.action_payload(action) || jsonb_build_object(
  'archivedContext', context.visibility = 'archived',
  'previousScheduledFor', restored.previous_date
)
from public.actions action
cross join lateral (select private.action_context_visibility(action) as visibility) context
left join lateral (
  select event.summary_diff ->> 'scheduledFor' as previous_date
  from public.activity_events event
  where event.workspace_id = action.workspace_id and event.entity_ids[1] = action.id
    and event.command_name = 'set_action_visibility_checked'
    and event.summary_diff ->> 'clearedSchedule' = 'true'
  order by event.occurred_at desc, event.id desc
  limit 1
) restored on true
where action.id = target_action_id and action.trashed_at is null
  and private.is_workspace_member(action.workspace_id)
  and context.visibility <> 'trashed'
  and (context.visibility = 'active' or action.archived_at is not null or exists (
    select 1 from public.activity_events event
    where event.workspace_id = action.workspace_id and event.entity_ids[1] = action.id
      and event.command_name = 'set_action_visibility_checked'
  ));
$$;

create function public.get_archived_actions_page(
  target_workspace_id uuid, page_size integer default 30,
  cursor_sort_value text default null, cursor_id uuid default null
)
returns jsonb language sql stable security invoker set search_path = '' as $$
with candidates as materialized (
  select action, action.archived_at, action.id
  from public.actions action
  where action.workspace_id = target_workspace_id and private.is_workspace_member(target_workspace_id)
    and action.archived_at is not null and action.trashed_at is null
    and private.action_context_visibility(action) <> 'trashed'
    and (cursor_sort_value is null or (action.archived_at, action.id) < (cursor_sort_value::timestamptz, cursor_id))
  order by action.archived_at desc, action.id desc
  limit greatest(1, least(coalesce(page_size, 30), 100)) + 1
), visible as (
  select * from candidates order by archived_at desc, id desc
  limit greatest(1, least(coalesce(page_size, 30), 100))
)
select jsonb_build_object(
  'items', coalesce((select jsonb_agg(private.action_payload(visible.action) order by archived_at desc, id desc) from visible), '[]'::jsonb),
  'nextCursor', case when (select count(*) from candidates) > (select count(*) from visible)
    then (select jsonb_build_object('sortValue', archived_at, 'id', id) from visible order by archived_at, id limit 1)
    else null end
);
$$;

create function public.set_action_visibility_checked(
  target_workspace_id uuid, target_action_id uuid, expected_version integer,
  target_visibility text, command_idempotency_key uuid
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  item public.actions;
  applied public.activity_events;
  local_today date;
  changed_at timestamptz;
  clear_date boolean;
begin
  if (select auth.uid()) is null or not private.is_workspace_member(target_workspace_id) then
    raise exception 'workspace_access_denied';
  end if;
  if target_visibility is null or target_visibility not in ('active', 'archived')
    or expected_version is null or command_idempotency_key is null then
    raise exception 'invalid_action_visibility_command';
  end if;

  select * into item from public.actions
  where workspace_id = target_workspace_id and id = target_action_id for update;
  if not found or item.trashed_at is not null or private.action_context_visibility(item) = 'trashed' then
    raise exception 'action_not_found';
  end if;

  select * into applied from public.activity_events
  where workspace_id = target_workspace_id and correlation_id = command_idempotency_key;
  if found then
    if applied.actor_user_id is distinct from (select auth.uid())
      or applied.command_name <> 'set_action_visibility_checked'
      or applied.entity_ids is distinct from array[item.id]
      or applied.summary_diff ->> 'visibility' is distinct from target_visibility
      or applied.summary_diff ->> 'expectedVersion' is distinct from expected_version::text then
      raise exception 'action_visibility_command_conflict';
    end if;
    return public.get_action_item(item.id);
  end if;
  if item.version <> expected_version then raise exception 'action_version_conflict'; end if;
  if (item.archived_at is not null) = (target_visibility = 'archived') then
    raise exception 'action_visibility_unchanged';
  end if;

  changed_at := clock_timestamp();
  select (changed_at at time zone timezone)::date into local_today
  from public.workspaces where id = target_workspace_id;
  clear_date := target_visibility = 'active' and item.scheduled_for is not null and item.scheduled_for < local_today;
  update public.actions set
    archived_at = case when target_visibility = 'archived' then changed_at end,
    pinned_to_today = false,
    is_next = false,
    scheduled_for = case when clear_date then null else item.scheduled_for end,
    updated_at = changed_at,
    version = version + 1
  where workspace_id = target_workspace_id and id = item.id;

  perform private.append_activity_event(
    item.workspace_id, (select auth.uid()), 'user', 'set_action_visibility_checked', array[item.id],
    jsonb_build_object('visibility', target_visibility, 'expectedVersion', expected_version,
      'scheduledFor', item.scheduled_for, 'changedAt', changed_at, 'clearedSchedule', clear_date),
    command_idempotency_key
  );
  return public.get_action_item(item.id);
end;
$$;

revoke all on function public.get_archived_actions_page(uuid, integer, text, uuid),
  public.set_action_visibility_checked(uuid, uuid, integer, text, uuid) from public, anon;
grant execute on function public.get_archived_actions_page(uuid, integer, text, uuid),
  public.set_action_visibility_checked(uuid, uuid, integer, text, uuid) to authenticated;

-- Older writers must not modify the contents of an archived action.
create function private.guard_archived_action_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.archived_at is not null and new.archived_at is not distinct from old.archived_at
    and new is distinct from old then
    raise exception 'action_is_archived';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_archived_action_update() from public, anon, authenticated;

create trigger guard_archived_action_update before update on public.actions
for each row execute function private.guard_archived_action_update();

create or replace function public.set_next_action_checked(
  target_goal_id uuid, target_action_id uuid, command_idempotency_key uuid
)
returns public.actions
language plpgsql
security invoker
set search_path = ''
as $$
declare item public.actions;
begin
  perform 1 from public.goals where id = target_goal_id for update;
  if not found then raise exception 'goal_not_found'; end if;
  select * into item from public.actions where id = target_action_id and goal_id = target_goal_id
    and archived_at is null and trashed_at is null for update;
  if not found then raise exception 'action_not_found'; end if;
  if not private.is_workspace_member(item.workspace_id) then raise exception 'workspace_access_denied'; end if;
  if item.status not in ('ready', 'in_progress') then raise exception 'next_action_not_ready'; end if;
  if private.activity_command_was_applied(item.workspace_id, command_idempotency_key, 'set_next_action_checked') then return item; end if;
  update public.actions set is_next = false, updated_at = now(), version = version + 1 where goal_id = target_goal_id and is_next and id <> item.id
    and archived_at is null and trashed_at is null;
  update public.actions set is_next = true, updated_at = now(), version = version + 1
  where id = target_action_id and not is_next returning * into item;
  if not found then select * into item from public.actions where id = target_action_id; end if;
  perform private.append_activity_event_once(
    item.workspace_id, (select auth.uid()), 'user', 'set_next_action_checked', array[item.id],
    jsonb_build_object('goalId', target_goal_id), command_idempotency_key
  );
  return item;
end;
$$;

create or replace function public.update_recurring_action_template(
  target_template_id uuid, template_changes jsonb, update_future_actions boolean,
  effective_from date, command_idempotency_key uuid
)
returns public.recurring_action_templates
language plpgsql
security invoker
set search_path = ''
as $$
declare item public.recurring_action_templates;
declare target_goal_id uuid := nullif(template_changes ->> 'goalId', '')::uuid;
declare target_area_id uuid := nullif(template_changes ->> 'areaId', '')::uuid;
begin
  select * into item from public.recurring_action_templates where id = target_template_id for update;
  if not found then raise exception 'recurring_template_not_found'; end if;
  if not private.is_workspace_member(item.workspace_id) then raise exception 'workspace_access_denied'; end if;
  if exists (select 1 from public.activity_events where workspace_id = item.workspace_id and correlation_id = command_idempotency_key) then return item; end if;
  if template_changes ? 'title' and btrim(coalesce(template_changes ->> 'title', '')) = '' then raise exception 'recurring_title_required'; end if;
  if template_changes ? 'startsOn' and nullif(template_changes ->> 'startsOn', '') is null then raise exception 'recurring_start_required'; end if;
  if template_changes ? 'rule' and jsonb_typeof(template_changes -> 'rule') <> 'object' then raise exception 'recurring_rule_required'; end if;
  if template_changes ? 'checklist' and jsonb_typeof(template_changes -> 'checklist') <> 'array' then raise exception 'recurring_checklist_must_be_array'; end if;
  if template_changes ? 'missedPolicy' and template_changes ->> 'missedPolicy' not in ('skip_missed', 'carry_one') then raise exception 'invalid_missed_policy'; end if;
  if template_changes ? 'goalId' and target_goal_id is not null and not exists (select 1 from public.goals where id = target_goal_id and workspace_id = item.workspace_id) then raise exception 'goal_not_found'; end if;
  if template_changes ? 'areaId' and target_area_id is not null and not exists (select 1 from public.areas where id = target_area_id and workspace_id = item.workspace_id) then raise exception 'area_not_found'; end if;
  update public.recurring_action_templates set
    title = case when template_changes ? 'title' then btrim(template_changes ->> 'title') else title end,
    detail = case when template_changes ? 'detail' then btrim(coalesce(template_changes ->> 'detail', '')) else detail end,
    goal_id = case when template_changes ? 'goalId' then target_goal_id else goal_id end,
    area_id = case when template_changes ? 'areaId' then target_area_id else area_id end,
    timezone = case when template_changes ? 'timezone' then template_changes ->> 'timezone' else timezone end,
    starts_on = case when template_changes ? 'startsOn' then (template_changes ->> 'startsOn')::date else starts_on end,
    recurrence_rule = case when template_changes ? 'rule' then template_changes -> 'rule' else recurrence_rule end,
    missed_policy = case when template_changes ? 'missedPolicy' then template_changes ->> 'missedPolicy' else missed_policy end,
    checklist = case when template_changes ? 'checklist' then template_changes -> 'checklist' else checklist end,
    updated_at = now(), version = version + 1
  where id = item.id returning * into item;
  if coalesce(update_future_actions, false) then
    update public.actions set
      title = case when template_changes ? 'title' then btrim(template_changes ->> 'title') else title end,
      detail = case when template_changes ? 'detail' then btrim(coalesce(template_changes ->> 'detail', '')) else detail end,
      goal_id = case when template_changes ? 'goalId' then target_goal_id else goal_id end,
      area_id = case when template_changes ? 'areaId' then target_area_id else area_id end,
      checklist = case when template_changes ? 'checklist' then template_changes -> 'checklist' else checklist end,
      updated_at = now(), version = version + 1
    where recurring_template_id = item.id and occurrence_date >= effective_from
      and archived_at is null and trashed_at is null
      and status in ('ready', 'in_progress', 'blocked');
  end if;
  perform private.append_activity_event(item.workspace_id, (select auth.uid()), 'user', 'update_recurring_action_template', array[item.id],
    template_changes || jsonb_build_object('updateFutureActions', coalesce(update_future_actions, false), 'effectiveFrom', effective_from), command_idempotency_key);
  return item;
end;
$$;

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
    where action.workspace_id in (select workspace_id from member_workspaces)
      and action.archived_at is null and action.trashed_at is null
      and private.action_context_visibility(action) = 'active'
      and (action.title ilike '%' || search_query || '%' or action.detail ilike '%' || search_query || '%')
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

create or replace function public.get_workspace_core(target_user_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
with membership as (
  select wm.workspace_id
  from public.workspace_members wm
  where wm.user_id = target_user_id
    and wm.user_id = (select auth.uid())
  limit 1
)
select jsonb_build_object(
  'workspaceId', w.id,
  'workspaceTimezone', w.timezone,
  'projectCategories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'color', c.color) order by c.name) from public.project_categories c where c.workspace_id = w.id), '[]'::jsonb),
  'areas', coalesce((select jsonb_agg(jsonb_build_object(
    'categoryIds', to_jsonb(area.category_ids), 'parentProjectId', area.parent_project_id, 'id', area.id, 'name', area.name, 'description', area.description,
    'color', area.color, 'visibility', case when area.trashed_at is not null then 'trashed' when area.archived_at is not null then 'archived' else 'active' end,
    'createdAt', area.created_at, 'updatedAt', area.updated_at
  ) order by area.name, area.id) from public.areas area where area.workspace_id = w.id and area.archived_at is null and area.trashed_at is null), '[]'::jsonb),
  'goalTemplates', coalesce((select jsonb_agg(jsonb_build_object(
    'id', template.id, 'name', template.name, 'kind', template.kind,
    'outcomePrompt', template.outcome_prompt, 'criterionPrompt', template.criterion_prompt,
    'defaultActions', template.default_actions, 'system', template.is_system,
    'visibility', case when template.trashed_at is not null then 'trashed' when template.archived_at is not null then 'archived' else 'active' end,
    'createdAt', template.created_at, 'updatedAt', template.updated_at
  ) order by template.is_system desc, template.name, template.id) from public.goal_templates template where (template.workspace_id = w.id or template.is_system) and template.archived_at is null and template.trashed_at is null), '[]'::jsonb),
  'goals', coalesce((select jsonb_agg(jsonb_build_object(
    'id', goal.id, 'version', goal.version, 'title', goal.title, 'groupType', goal.group_type, 'outcome', goal.outcome, 'kind', goal.kind,
    'status', goal.status, 'visibility', case when goal.trashed_at is not null then 'trashed' when goal.archived_at is not null then 'archived' else 'active' end,
    'priority', goal.priority, 'areaId', goal.area_id, 'templateId', goal.template_id,
    'targetDate', goal.target_date, 'legacySource', goal.legacy_source,
    'createdAt', goal.created_at, 'updatedAt', goal.updated_at
  ) order by goal.created_at, goal.id) from public.goals goal where goal.workspace_id = w.id and goal.trashed_at is null), '[]'::jsonb),
  'goalCriteria', coalesce((select jsonb_agg(jsonb_build_object(
    'id', criterion.id, 'goalId', criterion.goal_id, 'title', criterion.title,
    'completed', criterion.completed, 'legacySourceId', criterion.legacy_source_id
  ) order by criterion.goal_id, criterion.position, criterion.id) from public.goal_criteria criterion where criterion.workspace_id = w.id), '[]'::jsonb),
  'actions', coalesce((select jsonb_agg(jsonb_build_object(
    'id', action.id, 'version', action.version, 'goalId', action.goal_id, 'areaId', action.area_id,
    'title', action.title, 'detail', action.detail, 'status', action.status, 'priority', action.priority, 'blocker', action.blocker,
    'position', action.position, 'isNext', action.is_next, 'pinnedToToday', action.pinned_to_today,
    'scheduledFor', action.scheduled_for, 'completedAt', action.completed_at, 'skippedAt', action.skipped_at,
    'cancelledAt', action.cancelled_at, 'recurringTemplateId', action.recurring_template_id,
    'occurrenceDate', action.occurrence_date, 'checklist', action.checklist,
    'legacySourceId', action.legacy_source_id, 'createdAt', action.created_at, 'updatedAt', action.updated_at
  ) order by action.position, action.id) from public.actions action
    where action.workspace_id = w.id and action.trashed_at is null and action.archived_at is null
      and private.action_context_visibility(action) <> 'trashed'
      and action.status not in ('completed', 'cancelled', 'skipped')), '[]'::jsonb),
  'projects', coalesce((select jsonb_agg(jsonb_build_object(
    'id', entity.id, 'name', entity.title, 'initials', upper(left(regexp_replace(entity.title, '[^[:alnum:]]+', ' ', 'g'), 2)),
    'color', 'violet', 'technology', coalesce(nullif(regexp_replace(project.constraints_md, '.*[Tt]echnologie:\\s*([^\\n]+).*', '\\1'), project.constraints_md), 'Projekt developerski'),
    'outcome', project.outcome,
    'status', case when coalesce(commitment.status::text, '') in ('paused', 'released') or project.status = 'draft' then 'Gotowy do decyzji' when exists (select 1 from public.work_items item where item.primary_context_entity_id = entity.id and item.status = 'blocked') then 'Zagrożony' else 'W trakcie' end,
    'domainStatus', project.status, 'commitmentStatus', commitment.status,
    'nextStep', coalesce((select next_entity.title from public.work_items next_item join public.entities next_entity on next_entity.id = next_item.entity_id where next_item.primary_context_entity_id = entity.id and next_item.status not in ('completed', 'cancelled') order by next_entity.created_at, next_entity.id limit 1), 'Brak następnego kroku'),
    'blocker', (select item.blocker from public.work_items item where item.primary_context_entity_id = entity.id and item.status = 'blocked' order by item.entity_id limit 1),
    'primary', coalesce(commitment.is_primary, false), 'effortBudgetMinutes', commitment.effort_budget_minutes, 'usedMinutes', 0,
    'requirements', coalesce((select jsonb_agg(jsonb_build_object('id', requirement.entity_id, 'title', requirement.description, 'status', requirement.status) order by requirement.entity_id) from public.requirements requirement where requirement.project_id = entity.id), '[]'::jsonb),
    'workItems', coalesce((select jsonb_agg(jsonb_build_object('id', item.entity_id, 'title', item_entity.title, 'detail', item.description, 'completed', item.status = 'completed', 'status', item.status, 'blocker', item.blocker) order by item_entity.created_at, item.entity_id) from public.work_items item join public.entities item_entity on item_entity.id = item.entity_id where item.primary_context_entity_id = entity.id), '[]'::jsonb)
  ) order by entity.created_at, entity.id) from public.entities entity join public.projects project on project.entity_id = entity.id left join lateral (select c.* from public.commitments c where c.target_entity_id = entity.id order by c.started_at desc limit 1) commitment on true where entity.workspace_id = w.id and entity.type = 'project' and entity.trashed_at is null), '[]'::jsonb),
  'recurringActionTemplates', coalesce((select jsonb_agg(jsonb_build_object(
    'id', template.id, 'title', template.title, 'detail', template.detail, 'goalId', template.goal_id, 'areaId', template.area_id,
    'timezone', template.timezone, 'startsOn', template.starts_on, 'rule', template.recurrence_rule, 'missedPolicy', template.missed_policy,
    'status', template.status, 'checklist', template.checklist, 'lastMaterializedOn', template.last_materialized_on,
    'skippedOccurrenceCount', template.skipped_occurrence_count, 'createdAt', template.created_at, 'updatedAt', template.updated_at
  ) order by template.starts_on, template.id) from public.recurring_action_templates template where template.workspace_id = w.id and template.trashed_at is null), '[]'::jsonb),
  'knowledgeLinks', coalesce((select jsonb_agg(jsonb_build_object(
    'id', link.id, 'knowledgeItemId', link.knowledge_entity_id, 'targetKnowledgeItemId', link.target_knowledge_entity_id,
    'areaId', link.area_id, 'goalId', link.goal_id, 'actionId', link.action_id, 'recurringTemplateId', link.recurring_template_id,
    'meaning', link.meaning, 'createdAt', link.created_at
  ) order by link.created_at, link.id) from public.knowledge_links link where link.workspace_id = w.id), '[]'::jsonb),
  'counts', jsonb_build_object(
    'inbox', (select count(*) from public.inbox_items item where item.workspace_id = w.id and item.status = 'unprocessed'),
    'knowledge', (select count(*) from public.entities entity where entity.workspace_id = w.id and entity.type in ('note', 'resource', 'decision', 'artifact', 'investigation') and entity.archived_at is null and entity.trashed_at is null),
    'openActions', (select count(*) from public.actions action where action.workspace_id = w.id and action.status not in ('completed', 'cancelled', 'skipped') and action.archived_at is null and private.action_context_visibility(action) = 'active' and action.trashed_at is null),
    'start', (select count(*) from public.actions action where action.workspace_id = w.id and action.pinned_to_today and action.status not in ('completed', 'cancelled', 'skipped') and action.archived_at is null and private.action_context_visibility(action) = 'active' and action.trashed_at is null)
  ),
  'weeklySummary', jsonb_build_object(
    'completedActions', (select count(*) from public.actions action where action.workspace_id = w.id and action.status = 'completed' and action.completed_at >= date_trunc('week', now())),
    'focusMinutes', coalesce((select round(sum(extract(epoch from (session.ended_at - session.started_at)) / 60))::integer from public.focus_sessions session where session.workspace_id = w.id and session.ended_at >= date_trunc('week', now())), 0),
    'knowledgeAdded', (select count(*) from public.knowledge_items item where item.workspace_id = w.id and item.created_at >= date_trunc('week', now())),
    'progressUpdates', (select count(*) from public.progress_entries entry where entry.workspace_id = w.id and entry.created_at >= date_trunc('week', now())),
    'recentReviews', coalesce((select jsonb_agg(jsonb_build_object('id', review.id, 'type', review.type, 'templateVersion', review.template_version, 'answers', review.answers, 'summary', review.summary, 'completedAt', review.completed_at) order by review.completed_at desc) from (select * from public.reviews review where review.workspace_id = w.id order by review.completed_at desc limit 4) review), '[]'::jsonb)
  )
)
from public.workspaces w
join membership on membership.workspace_id = w.id;
$$;

create or replace function public.get_completed_actions_page(target_workspace_id uuid, page_size integer default 50, cursor_sort_value text default null, cursor_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
with ranked as (
  select action, action.id, action.completed_at, row_number() over (order by action.completed_at, action.id) as row_no
  from public.actions action
  where action.workspace_id = target_workspace_id and private.is_workspace_member(action.workspace_id) and action.status = 'completed'
    and action.trashed_at is null and private.action_context_visibility(action) <> 'trashed'
    and (cursor_sort_value is null or (action.completed_at::text, action.id::text) > (cursor_sort_value, cursor_id::text))
  order by action.completed_at, action.id
  limit greatest(1, least(coalesce(page_size, 50), 100)) + 1
), visible as (select * from ranked where row_no <= greatest(1, least(coalesce(page_size, 50), 100)))
select jsonb_build_object('items', coalesce((select jsonb_agg(private.action_payload(action.action) order by action.completed_at, action.id) from visible action), '[]'::jsonb), 'nextCursor', case when exists (select 1 from ranked where row_no = greatest(1, least(coalesce(page_size, 50), 100)) + 1) then (select jsonb_build_object('sortValue', action.completed_at::text, 'id', action.id) from visible action order by action.completed_at desc, action.id desc limit 1) else null end);
$$;

-- Historical completion rows remain visible after individual archiving.
create or replace function public.get_workspace_weekly_summary(target_workspace_id uuid)
returns jsonb
language sql
stable
security invoker set search_path = ''
as $$
with workspace as (
  select
    w.id,
    w.timezone,
    (date_trunc('week', now() at time zone w.timezone)::date::timestamp at time zone w.timezone) as week_start,
    ((date_trunc('week', now() at time zone w.timezone)::date + 7)::timestamp at time zone w.timezone) as week_end
  from public.workspaces w
  where w.id = target_workspace_id
    and private.is_workspace_member(w.id)
)
select jsonb_build_object(
  'periodStart', to_char(workspace.week_start at time zone workspace.timezone, 'YYYY-MM-DD'),
  'periodEnd', to_char(workspace.week_end at time zone workspace.timezone, 'YYYY-MM-DD'),
  'completedActions', (
    select count(*)
    from public.actions action
    where action.workspace_id = workspace.id
      and action.status = 'completed'
      and action.trashed_at is null
      and action.completed_at >= workspace.week_start
      and action.completed_at < workspace.week_end
      and (action.goal_id is null or not exists (
        select 1 from public.goals goal
        where goal.id = action.goal_id
          and (goal.archived_at is not null or goal.trashed_at is not null)
      ))
      and (action.area_id is null or not exists (
        select 1 from public.areas area
        where area.id = action.area_id
          and (area.archived_at is not null or area.trashed_at is not null)
      ))
  ),
  'focusMinutes', coalesce((
    select round(sum(extract(epoch from (session.ended_at - session.started_at)) / 60))::integer
    from public.focus_sessions session
    where session.workspace_id = workspace.id
      and session.ended_at >= workspace.week_start
      and session.ended_at < workspace.week_end
  ), 0),
  'knowledgeAdded', (
    select count(*)
    from public.knowledge_items item
    join public.entities entity on entity.id = item.entity_id and entity.workspace_id = item.workspace_id
    where item.workspace_id = workspace.id
      and item.created_at >= workspace.week_start
      and item.created_at < workspace.week_end
      and entity.archived_at is null
      and entity.trashed_at is null
  ),
  'progressUpdates', (
    select count(*)
    from public.progress_entries entry
    join public.goals goal on goal.id = entry.goal_id and goal.workspace_id = entry.workspace_id
    where entry.workspace_id = workspace.id
      and entry.created_at >= workspace.week_start
      and entry.created_at < workspace.week_end
      and goal.archived_at is null
      and goal.trashed_at is null
  )
)
from workspace;
$$;

revoke all on function public.get_workspace_weekly_summary(uuid) from public, anon;
grant execute on function public.get_workspace_weekly_summary(uuid) to authenticated;

-- Paginated source records use the same Workspace week, timezone and visibility
-- rules as get_workspace_weekly_summary. Counts are returned independently of
-- the current page so mobile detail lists can reconcile as the user pages.
create or replace function public.get_weekly_activity_page(
  target_workspace_id uuid,
  target_activity_kind text,
  period_start date,
  period_end_exclusive date,
  period_timezone text,
  page_size integer default 25,
  cursor_sort_value text default null,
  cursor_id uuid default null,
  target_project_id uuid default null,
  target_goal_id uuid default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  workspace_timezone text;
  result jsonb;
begin
  if not private.is_workspace_member(target_workspace_id) then
    raise exception 'workspace_access_denied' using errcode = '42501';
  end if;
  if target_activity_kind not in ('actions', 'knowledge', 'progress') then
    raise exception 'invalid_weekly_activity_kind';
  end if;
  if period_start is null or period_end_exclusive is null or period_end_exclusive <> period_start + 7 then
    raise exception 'invalid_review_period';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = period_timezone) then
    raise exception 'invalid_review_timezone';
  end if;

  select workspace.timezone into workspace_timezone
  from public.workspaces workspace
  where workspace.id = target_workspace_id;
  if workspace_timezone is null then raise exception 'workspace_not_found'; end if;

  with activity as (
    select action.id, 'actions'::text as kind, action.title, action.detail,
      action.completed_at as occurred_at, action.goal_id,
      coalesce(action.area_id, goal.area_id) as project_id
    from public.actions action
    left join public.goals goal on goal.id = action.goal_id and goal.workspace_id = action.workspace_id
    where target_activity_kind = 'actions'
      and action.workspace_id = target_workspace_id
      and action.status = 'completed'
      and action.trashed_at is null
      and action.completed_at >= (period_start::timestamp at time zone period_timezone)
      and action.completed_at < (period_end_exclusive::timestamp at time zone period_timezone)
      and (action.goal_id is null or (goal.archived_at is null and goal.trashed_at is null))
      and (action.area_id is null or not exists (select 1 from public.areas area where area.id = action.area_id and (area.archived_at is not null or area.trashed_at is not null)))
    union all
    select entity.id, 'knowledge'::text, entity.title, item.detail, item.created_at,
      relation.goal_id, coalesce(relation.area_id, goal.area_id)
    from public.knowledge_items item
    join public.entities entity on entity.id = item.entity_id and entity.workspace_id = item.workspace_id
    left join lateral (
      select link.goal_id, link.area_id from public.knowledge_links link
      where link.workspace_id = item.workspace_id and link.knowledge_entity_id = item.entity_id
      order by link.created_at, link.id limit 1
    ) relation on true
    left join public.goals goal on goal.id = relation.goal_id and goal.workspace_id = item.workspace_id
    where target_activity_kind = 'knowledge'
      and item.workspace_id = target_workspace_id
      and item.created_at >= (period_start::timestamp at time zone period_timezone)
      and item.created_at < (period_end_exclusive::timestamp at time zone period_timezone)
      and entity.archived_at is null and entity.trashed_at is null
    union all
    select entry.id, 'progress'::text, goal.title, entry.content, entry.created_at,
      entry.goal_id, goal.area_id
    from public.progress_entries entry
    join public.goals goal on goal.id = entry.goal_id and goal.workspace_id = entry.workspace_id
    where target_activity_kind = 'progress'
      and entry.workspace_id = target_workspace_id
      and entry.created_at >= (period_start::timestamp at time zone period_timezone)
      and entry.created_at < (period_end_exclusive::timestamp at time zone period_timezone)
      and goal.archived_at is null and goal.trashed_at is null
  ), filtered as (
    select * from activity
    where (target_project_id is null or project_id = target_project_id)
      and (target_goal_id is null or goal_id = target_goal_id)
  ), ranked as (
    select filtered.*, row_number() over (order by occurred_at, id) as row_no
    from filtered
    where cursor_sort_value is null or (occurred_at, id) > (cursor_sort_value::timestamptz, cursor_id)
    order by occurred_at, id
    limit greatest(1, least(coalesce(page_size, 25), 100)) + 1
  ), visible as (
    select * from ranked where row_no <= greatest(1, least(coalesce(page_size, 25), 100))
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', item.id, 'kind', item.kind, 'title', item.title, 'detail', item.detail,
      'occurredAt', item.occurred_at, 'goalId', item.goal_id, 'projectId', item.project_id
    ) order by item.occurred_at, item.id) from visible item), '[]'::jsonb),
    'totalCount', (select count(*) from filtered),
    'nextCursor', case when exists (
      select 1 from ranked where row_no = greatest(1, least(coalesce(page_size, 25), 100)) + 1
    ) then (select jsonb_build_object('sortValue', item.occurred_at::text, 'id', item.id)
      from visible item order by item.occurred_at desc, item.id desc limit 1)
    else null end
  ) into result;
  return result;
end;
$$;

revoke all on function public.get_weekly_activity_page(uuid, text, date, date, text, integer, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.get_weekly_activity_page(uuid, text, date, date, text, integer, text, uuid, uuid, uuid) to authenticated;
