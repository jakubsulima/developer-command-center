alter table public.actions
  add column priority text not null default 'normal'
  constraint actions_priority_check check (priority in ('normal', 'high'));

create or replace function public.update_action_checked(
  target_action_id uuid, expected_version integer, action_changes jsonb, command_idempotency_key uuid
)
returns public.actions
language plpgsql
security invoker
set search_path = ''
as $$
declare item public.actions;
begin
  select * into item from public.actions where id = target_action_id for update;
  if not found then raise exception 'action_not_found'; end if;
  if not private.is_workspace_member(item.workspace_id) then raise exception 'workspace_access_denied'; end if;
  if exists (select 1 from public.activity_events where workspace_id = item.workspace_id and correlation_id = command_idempotency_key) then return item; end if;
  if item.version <> expected_version then raise exception 'action_version_conflict'; end if;
  if action_changes ? 'title' and btrim(coalesce(action_changes ->> 'title', '')) = '' then raise exception 'action_title_required'; end if;
  if action_changes ? 'checklist' and jsonb_typeof(action_changes -> 'checklist') <> 'array' then raise exception 'action_checklist_must_be_array'; end if;
  if action_changes ? 'priority' and (
    jsonb_typeof(action_changes -> 'priority') is distinct from 'string'
    or action_changes ->> 'priority' not in ('normal', 'high')
  ) then raise exception 'invalid_action_priority'; end if;
  update public.actions set
    priority = case when action_changes ? 'priority' then action_changes ->> 'priority' else priority end,
    title = case when action_changes ? 'title' then btrim(action_changes ->> 'title') else title end,
    detail = case when action_changes ? 'detail' then btrim(coalesce(action_changes ->> 'detail', '')) else detail end,
    scheduled_for = case when action_changes ? 'scheduledFor' then nullif(action_changes ->> 'scheduledFor', '')::date else scheduled_for end,
    pinned_to_today = case when action_changes ? 'pinnedToToday' then (action_changes ->> 'pinnedToToday')::boolean else pinned_to_today end,
    goal_id = case when action_changes ? 'goalId' then nullif(action_changes ->> 'goalId', '')::uuid else goal_id end,
    area_id = case when action_changes ? 'areaId' then nullif(action_changes ->> 'areaId', '')::uuid else area_id end,
    position = case when action_changes ? 'position' then (action_changes ->> 'position')::integer else position end,
    checklist = case when action_changes ? 'checklist' then action_changes -> 'checklist' else checklist end,
    updated_at = now(), version = version + 1
  where id = item.id returning * into item;
  perform private.append_activity_event(
    item.workspace_id, (select auth.uid()), 'user', 'update_action_checked', array[item.id], action_changes, command_idempotency_key
  );
  return item;
end;
$$;

-- A separate endpoint keeps clients from sending priority changes to the old writer.
create function public.update_action_with_priority_checked(
  target_action_id uuid, expected_version integer, action_changes jsonb, command_idempotency_key uuid
)
returns public.actions
language sql
security invoker
set search_path = ''
as $$
select public.update_action_checked(target_action_id, expected_version, action_changes, command_idempotency_key);
$$;

revoke all on function public.update_action_with_priority_checked(uuid, integer, jsonb, uuid) from public, anon;
grant execute on function public.update_action_with_priority_checked(uuid, integer, jsonb, uuid) to authenticated;

create or replace function public.get_action_item(target_action_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
select jsonb_build_object(
  'id', action.id, 'version', action.version, 'goalId', action.goal_id, 'areaId', action.area_id,
  'title', action.title, 'detail', action.detail, 'status', action.status, 'priority', action.priority, 'blocker', action.blocker,
  'position', action.position, 'isNext', action.is_next, 'pinnedToToday', action.pinned_to_today,
  'scheduledFor', action.scheduled_for, 'completedAt', action.completed_at, 'skippedAt', action.skipped_at,
  'cancelledAt', action.cancelled_at, 'recurringTemplateId', action.recurring_template_id,
  'occurrenceDate', action.occurrence_date, 'checklist', action.checklist,
  'legacySourceId', action.legacy_source_id, 'createdAt', action.created_at, 'updatedAt', action.updated_at
)
from public.actions action
left join public.goals goal on goal.id = action.goal_id and goal.workspace_id = action.workspace_id
left join public.areas action_project on action_project.id = action.area_id and action_project.workspace_id = action.workspace_id
left join public.areas goal_project on goal_project.id = goal.area_id and goal_project.workspace_id = action.workspace_id
where action.id = target_action_id
  and action.archived_at is null
  and action.trashed_at is null
  and private.is_workspace_member(action.workspace_id)
  and (action.goal_id is null or (goal.id is not null and goal.archived_at is null and goal.trashed_at is null))
  and (action.area_id is null or (action_project.id is not null and action_project.archived_at is null and action_project.trashed_at is null))
  and (goal.area_id is null or (goal_project.id is not null and goal_project.archived_at is null and goal_project.trashed_at is null));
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
  ) order by action.position, action.id) from public.actions action where action.workspace_id = w.id and action.trashed_at is null and action.archived_at is null and action.status not in ('completed', 'cancelled', 'skipped')), '[]'::jsonb),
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
    'openActions', (select count(*) from public.actions action where action.workspace_id = w.id and action.status not in ('completed', 'cancelled', 'skipped') and action.archived_at is null and action.trashed_at is null),
    'start', (select count(*) from public.actions action where action.workspace_id = w.id and action.pinned_to_today and action.status not in ('completed', 'cancelled', 'skipped') and action.archived_at is null and action.trashed_at is null)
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
returns jsonb language sql stable security invoker as $$
with ranked as (
  select action.*, row_number() over (order by action.completed_at, action.id) as row_no
  from public.actions action
  where action.workspace_id = target_workspace_id and private.is_workspace_member(action.workspace_id) and action.status = 'completed'
    and (cursor_sort_value is null or (action.completed_at::text, action.id::text) > (cursor_sort_value, cursor_id::text))
  order by action.completed_at, action.id
  limit greatest(1, least(coalesce(page_size, 50), 100)) + 1
), visible as (select * from ranked where row_no <= greatest(1, least(coalesce(page_size, 50), 100)))
select jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('id', action.id, 'version', action.version, 'goalId', action.goal_id, 'areaId', action.area_id, 'title', action.title, 'detail', action.detail, 'status', action.status, 'priority', action.priority, 'blocker', action.blocker, 'position', action.position, 'isNext', action.is_next, 'pinnedToToday', action.pinned_to_today, 'scheduledFor', action.scheduled_for, 'completedAt', action.completed_at, 'skippedAt', action.skipped_at, 'cancelledAt', action.cancelled_at, 'recurringTemplateId', action.recurring_template_id, 'occurrenceDate', action.occurrence_date, 'checklist', action.checklist, 'legacySourceId', action.legacy_source_id, 'createdAt', action.created_at, 'updatedAt', action.updated_at) order by action.completed_at, action.id) from visible action), '[]'::jsonb), 'nextCursor', case when exists (select 1 from ranked where row_no = greatest(1, least(coalesce(page_size, 50), 100)) + 1) then (select jsonb_build_object('sortValue', action.completed_at::text, 'id', action.id) from visible action order by action.completed_at desc, action.id desc limit 1) else null end);
$$;

-- The ordinary list and the waiting list share the filtered list cursor.
-- Active keys encode section, date and priority. The action ID breaks ties.
create or replace function public.get_actions_filtered_page(
  target_workspace_id uuid,
  target_view text default 'open',
  target_schedule text default null,
  target_project_id uuid default null,
  target_goal_id uuid default null,
  target_today date default null,
  page_size integer default 30,
  cursor_sort_value text default null,
  cursor_id uuid default null
)
returns jsonb
language sql
stable
security invoker set search_path = ''
as $$
with workspace_context as (
  select w.id, coalesce(target_today, (now() at time zone w.timezone)::date) as today
  from public.workspaces w
  where w.id = target_workspace_id
    and private.is_workspace_member(w.id)
), candidates as (
  select
    action.*,
    goal.area_id as goal_area_id,
    case when target_view in ('completed', 'cancelled', 'skipped')
      then coalesce(action.completed_at, action.cancelled_at, action.skipped_at, action.updated_at, '0001-01-01 00:00:00+00'::timestamptz)::text
      -- Finish an existing pagination chain in the order used to produce its last cursor.
      when cursor_sort_value not like '_:%'
        then coalesce((case when target_view = 'waiting' then action.review_on else action.scheduled_for end)::text, '9999-12-31')
      else
        (case
          when target_view <> 'open' or target_schedule is not distinct from 'today' then '0'
          when action.scheduled_for < workspace.today then '0'
          when action.scheduled_for = workspace.today then '1'
          when action.scheduled_for is null and action.pinned_to_today then '2'
          when action.scheduled_for is not null then '3'
          else '4'
        end) || ':' ||
        coalesce((case when target_view = 'waiting' then action.review_on else action.scheduled_for end)::text, '9999-12-31') || ':' ||
        (case when action.priority = 'high' then '0' else '1' end)
    end as sort_value
  from public.actions action
  join workspace_context workspace on workspace.id = action.workspace_id
  left join public.goals goal on goal.id = action.goal_id and goal.workspace_id = action.workspace_id
  left join public.areas action_project on action_project.id = action.area_id and action_project.workspace_id = action.workspace_id
  left join public.areas goal_project on goal_project.id = goal.area_id and goal_project.workspace_id = action.workspace_id
  where action.workspace_id = target_workspace_id
    and action.archived_at is null
    and action.trashed_at is null
    and (action.goal_id is null or (goal.id is not null and goal.archived_at is null and goal.trashed_at is null))
    and (action.area_id is null or (action_project.id is not null and action_project.archived_at is null and action_project.trashed_at is null))
    and (goal.area_id is null or (goal_project.id is not null and goal_project.archived_at is null and goal_project.trashed_at is null))
    and (target_goal_id is null or action.goal_id = target_goal_id)
    and (target_project_id is null or action.area_id = target_project_id or goal.area_id = target_project_id)
    and case target_schedule
      when 'today' then action.scheduled_for = workspace.today or action.pinned_to_today
      when 'overdue' then action.scheduled_for < workspace.today
      when 'unscheduled' then action.scheduled_for is null and not action.pinned_to_today
      else target_schedule is null
    end
    and case target_view
      when 'completed' then action.status = 'completed'
      when 'cancelled' then action.status = 'cancelled'
      when 'skipped' then action.status = 'skipped'
      when 'ready' then action.status = 'ready'
      when 'in_progress' then action.status = 'in_progress'
      when 'testing' then action.status = 'testing'
      when 'blocked' then action.status = 'blocked'
      when 'waiting' then action.status = 'blocked' and action.review_on <= workspace.today
      when 'today' then action.status in ('ready', 'in_progress', 'testing', 'blocked')
        and (action.scheduled_for = workspace.today or action.pinned_to_today)
      when 'overdue' then action.status in ('ready', 'in_progress', 'testing', 'blocked')
        and action.scheduled_for < workspace.today
      when 'unscheduled' then action.status in ('ready', 'in_progress', 'testing', 'blocked')
        and action.scheduled_for is null
        and not action.pinned_to_today
      else action.status in ('ready', 'in_progress', 'testing', 'blocked')
    end
), ranked as (
  select candidates.*, row_number() over (
    order by
      case when target_view in ('completed', 'cancelled', 'skipped') then sort_value end desc nulls last,
      case when target_view not in ('completed', 'cancelled', 'skipped') then sort_value end asc nulls last,
      case when target_view in ('completed', 'cancelled', 'skipped') then id end desc,
      case when target_view not in ('completed', 'cancelled', 'skipped') then id end asc
  ) as row_no
  from candidates
  where cursor_sort_value is null
    or (target_view in ('completed', 'cancelled', 'skipped') and (sort_value, id) < (cursor_sort_value, cursor_id))
    or (target_view not in ('completed', 'cancelled', 'skipped') and (sort_value, id) > (cursor_sort_value, cursor_id))
  order by
    case when target_view in ('completed', 'cancelled', 'skipped') then sort_value end desc nulls last,
    case when target_view not in ('completed', 'cancelled', 'skipped') then sort_value end asc nulls last,
    case when target_view in ('completed', 'cancelled', 'skipped') then id end desc,
    case when target_view not in ('completed', 'cancelled', 'skipped') then id end asc
  limit greatest(1, least(coalesce(page_size, 30), 100)) + 1
), visible as (
  select * from ranked where row_no <= greatest(1, least(coalesce(page_size, 30), 100))
)
select jsonb_build_object(
  'items', coalesce((select jsonb_agg(jsonb_build_object(
    'id', item.id, 'version', item.version, 'goalId', item.goal_id, 'areaId', item.area_id,
    'title', item.title, 'detail', item.detail, 'status', item.status, 'priority', item.priority, 'blocker', item.blocker,
    'reviewOn',item.review_on,'position', item.position, 'isNext', item.is_next, 'pinnedToToday', item.pinned_to_today,
    'scheduledFor', item.scheduled_for, 'completedAt', item.completed_at, 'skippedAt', item.skipped_at,
    'cancelledAt', item.cancelled_at, 'recurringTemplateId', item.recurring_template_id,
    'occurrenceDate', item.occurrence_date, 'checklist', item.checklist,
    'legacySourceId', item.legacy_source_id, 'createdAt', item.created_at, 'updatedAt', item.updated_at
  ) order by item.row_no) from visible item), '[]'::jsonb),
  'nextCursor', case when exists (select 1 from ranked where row_no = greatest(1, least(coalesce(page_size, 30), 100)) + 1)
    then (select jsonb_build_object('sortValue', item.sort_value, 'id', item.id)
      from visible item order by item.row_no desc limit 1)
    else null end
);
$$;

create or replace function public.get_waiting_actions_page(
  target_workspace_id uuid,
  target_view text default 'waiting',
  target_project_id uuid default null,
  target_goal_id uuid default null,
  target_today date default null,
  page_size integer default 30,
  cursor_sort_value text default null,
  cursor_id uuid default null
)
returns jsonb language sql stable security invoker set search_path = '' as $$
select case when target_view = 'waiting' then
  public.get_actions_filtered_page(target_workspace_id, 'waiting', null, target_project_id,
    target_goal_id, target_today, page_size, cursor_sort_value, cursor_id)
  else jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null)
end;
$$;
