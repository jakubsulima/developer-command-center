-- A weekly decision fills an empty slot. It must never replace a concurrent decision.
create function public.choose_weekly_action(
  target_goal_id uuid, target_action_id uuid, action_title text default null,
  action_detail text default '', action_scheduled_for date default null,
  action_pinned_to_today boolean default false
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  parent public.goals;
  chosen public.actions;
begin
  select * into parent from public.goals where id = target_goal_id and group_type = 'task'
    and status = 'active' and archived_at is null and trashed_at is null for update;
  if not found or not private.is_workspace_member(parent.workspace_id) then raise exception 'goal_not_found'; end if;
  if parent.area_id is not null and not exists (select 1 from public.areas where id = parent.area_id
    and workspace_id = parent.workspace_id and archived_at is null and trashed_at is null) then raise exception 'goal_not_found'; end if;

  select * into chosen from public.actions where goal_id = parent.id and is_next
    and status in ('ready','in_progress') and archived_at is null and trashed_at is null for update;
  if found then
    if chosen.id = target_action_id then return chosen.id; end if;
    raise exception 'next_action_changed';
  end if;
  if action_title is not null then
    if exists (select 1 from public.actions where goal_id = parent.id and archived_at is null
      and trashed_at is null and status in ('ready','in_progress','testing','blocked')) then
      raise exception 'next_action_changed';
    end if;
    chosen := public.create_action_item(parent.workspace_id, target_action_id, parent.id, parent.area_id,
      action_title, action_detail, action_scheduled_for, action_pinned_to_today, target_action_id);
    if chosen.id is distinct from target_action_id or chosen.goal_id is distinct from parent.id then
      raise exception 'action_id_conflict';
    end if;
  end if;
  perform public.set_next_action_checked(parent.id, target_action_id, gen_random_uuid());
  return target_action_id;
end;
$$;
revoke all on function public.choose_weekly_action(uuid,uuid,text,text,date,boolean) from public, anon;
grant execute on function public.choose_weekly_action(uuid,uuid,text,text,date,boolean) to authenticated;
