create or replace function public.get_high_priority_actions_page(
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
    and action.priority = 'high'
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
revoke all on function public.get_high_priority_actions_page(uuid,text,text,uuid,uuid,date,integer,text,uuid) from public, anon;
grant execute on function public.get_high_priority_actions_page(uuid,text,text,uuid,uuid,date,integer,text,uuid) to authenticated;

create or replace function private.validate_saved_action_view() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.user_id is distinct from (select auth.uid()) then raise exception 'saved_view_access_denied'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text || new.workspace_id::text, 0));
  if tg_op = 'INSERT' and (select count(*) from public.saved_action_views where user_id = new.user_id and workspace_id = new.workspace_id) >= 5 then raise exception 'saved_view_limit'; end if;
  if tg_op = 'UPDATE' and (new.workspace_id <> old.workspace_id or new.user_id <> old.user_id or new.version <> old.version + 1) then raise exception 'saved_view_version_conflict'; end if;
  if tg_op = 'INSERT' and new.version <> 1 then raise exception 'saved_view_version_conflict'; end if;
  if jsonb_typeof(new.filters) <> 'object' or new.filters ->> 'view' is null or new.filters ->> 'view' not in ('open','ready','in_progress','testing','waiting','blocked','completed','cancelled','skipped','today','overdue','unscheduled')
    or exists (select 1 from jsonb_object_keys(new.filters) key where key not in ('view','priority','schedule','projectId','goalId')) then raise exception 'invalid_saved_view_filters'; end if;
  if new.filters ? 'priority' and new.filters ->> 'priority' is distinct from 'high' then raise exception 'invalid_saved_view_priority'; end if;
  if new.filters ? 'schedule' and (jsonb_typeof(new.filters -> 'schedule') <> 'string' or new.filters ->> 'schedule' not in ('today','overdue','unscheduled')) then raise exception 'invalid_saved_view_schedule'; end if;
  if new.filters ? 'projectId' and (jsonb_typeof(new.filters -> 'projectId') <> 'string' or not exists (select 1 from public.areas where id = (new.filters ->> 'projectId')::uuid and workspace_id = new.workspace_id)) then raise exception 'saved_view_project_unavailable'; end if;
  if new.filters ? 'goalId' and (jsonb_typeof(new.filters -> 'goalId') <> 'string' or not exists (select 1 from public.goals where id = (new.filters ->> 'goalId')::uuid and workspace_id = new.workspace_id)) then raise exception 'saved_view_goal_unavailable'; end if;
  new.updated_at := now();
  return new;
end;
$$;
