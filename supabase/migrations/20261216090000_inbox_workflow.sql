alter type public.inbox_status add value if not exists 'someday';
alter table public.inbox_items add column reviewed_at timestamptz, add column capture_source text;

create function private.inbox_review_time() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status::text = 'someday' then new.reviewed_at := now(); end if;
  return new;
end;
$$;
create trigger inbox_review_time before update of status on public.inbox_items
for each row execute function private.inbox_review_time();

-- Preserve earlier destinations when the same source is used again.
update public.inbox_items i set resolved_to_ids =
  array_append(coalesce(i.resolved_to_ids, '{}'), e.entity_ids[1])
from public.activity_events e where e.workspace_id = i.workspace_id
  and e.command_name = 'triage_inbox_intent' and e.summary_diff->>'inboxItemId' = i.id::text
  and e.entity_ids[1] is not null and not (e.entity_ids[1] = any(coalesce(i.resolved_to_ids, '{}')));

alter function public.triage_inbox_intent(uuid,uuid,jsonb,uuid) set schema private;
create function public.triage_inbox_intent(target_workspace_id uuid, target_inbox_item_id uuid,
  target_intent jsonb, command_idempotency_key uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare result uuid;
begin
  if not private.is_workspace_member(target_workspace_id) then raise exception 'workspace_access_denied'; end if;
  perform 1 from public.inbox_items where id=target_inbox_item_id and workspace_id=target_workspace_id for update;
  if not found then raise exception 'inbox_item_not_found'; end if;
  select entity_ids[1] into result from public.activity_events where workspace_id=target_workspace_id
    and command_name='triage_inbox_intent' and correlation_id=command_idempotency_key
    and summary_diff->>'inboxItemId'=target_inbox_item_id::text;
  if found then return result; end if;
  if exists(select from public.activity_events where workspace_id=target_workspace_id
    and command_name='triage_inbox_intent' and correlation_id=command_idempotency_key)
    then raise exception 'inbox_command_conflict'; end if;
  result := private.triage_inbox_intent(target_workspace_id,target_inbox_item_id,target_intent,command_idempotency_key);
  if target_intent->>'kind'='action' and target_intent->>'complete'='true' then
    update public.actions set status='completed', completed_at=now(), is_next=false, version=version+1
      where id=result and workspace_id=target_workspace_id;
  end if;
  update public.inbox_items set resolved_to_ids=array_append(coalesce(resolved_to_ids,'{}'),result)
    where id=target_inbox_item_id and not (result=any(coalesce(resolved_to_ids,'{}')));
  return result;
end;
$$;
revoke all on function public.triage_inbox_intent(uuid,uuid,jsonb,uuid) from public,anon;
grant execute on function public.triage_inbox_intent(uuid,uuid,jsonb,uuid) to authenticated;
create or replace function public.get_inbox_filtered_page(target_workspace_id uuid, target_status text default null, page_size integer default 50, cursor_sort_value text default null, cursor_id uuid default null, target_item_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
with candidates as (
  select * from public.inbox_items where workspace_id=target_workspace_id
    and private.is_workspace_member(workspace_id)
    and (target_status is null or status::text=target_status)
    and (target_item_id is null or id=target_item_id)
), ranked as (
  select *, row_number() over (order by created_at desc,id desc) row_no from candidates
  where cursor_sort_value is null or (created_at,id) < (cursor_sort_value::timestamptz,cursor_id)
  order by created_at desc,id desc limit greatest(1,least(coalesce(page_size,50),100))+1
), visible as (select * from ranked where row_no<=greatest(1,least(coalesce(page_size,50),100)))
select jsonb_build_object('totalCount',(select count(*) from candidates),'items',coalesce((select jsonb_agg(jsonb_build_object(
  'id',id,'kind',kind,'content',raw_content,'createdAt',created_at,'status',status,'snoozedUntil',snoozed_until,'discardedAt',discarded_at,'resolvedToIds',resolved_to_ids,'reviewedAt',reviewed_at,'source',capture_source
) order by row_no) from visible),'[]'::jsonb),'nextCursor',case when exists(select 1 from ranked where row_no>greatest(1,least(coalesce(page_size,50),100))) then
(select jsonb_build_object('sortValue',created_at::text,'id',id) from visible order by row_no desc limit 1) else null end);
$$;

revoke all on function private.inbox_review_time() from public, anon, authenticated;

create function public.change_inbox_action(source_id uuid, action_id uuid, detach boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare item public.inbox_items;
begin
  select * into item from public.inbox_items where id=source_id for update;
  if not found or not private.is_workspace_member(item.workspace_id) or item.status <> 'unprocessed'
    then raise exception 'inbox_item_not_available'; end if;
  if not exists(select from public.actions a where a.workspace_id=item.workspace_id and a.id=action_id)
    then raise exception 'action_not_found'; end if;
  update public.inbox_items set
    resolved_to_ids=case when detach then array_remove(resolved_to_ids,action_id)
      else array_append(array_remove(resolved_to_ids,action_id),action_id) end,
    status=case when detach then status else 'resolved' end,
    resolved_at=case when detach then null else now() end
    where id=source_id;
end;
$$;
revoke all on function public.change_inbox_action(uuid,uuid,boolean) from public,anon;
grant execute on function public.change_inbox_action(uuid,uuid,boolean) to authenticated;

-- Linking and editing a duplicate are a single user decision.
create function public.merge_inbox_action(source_id uuid, action_id uuid, expected_version integer, merged_detail text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if expected_version is null or merged_detail is null then raise exception 'invalid_merge'; end if;
  perform public.change_inbox_action(source_id,action_id,false);
  perform public.update_action_checked(action_id,expected_version,jsonb_build_object('detail',merged_detail),gen_random_uuid());
end;
$$;
revoke all on function public.merge_inbox_action(uuid,uuid,integer,text) from public,anon;
grant execute on function public.merge_inbox_action(uuid,uuid,integer,text) to authenticated;
