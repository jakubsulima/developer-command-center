-- Keep historical action/result workflows intact. Only the Knowledge picker requires an open target.
create function public.link_open_action(target_workspace_id uuid, target_knowledge_id uuid,
  target_action_id uuid, target_link_id uuid, target_meaning text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  existing_id uuid;
begin
  perform 1 from public.actions a
    left join public.goals g on g.id = a.goal_id and g.workspace_id = a.workspace_id
    left join public.areas p on p.id = a.area_id and p.workspace_id = a.workspace_id
    left join public.areas gp on gp.id = g.area_id and gp.workspace_id = a.workspace_id
    where a.id = target_action_id and a.workspace_id = target_workspace_id
      and a.status in ('ready','in_progress','testing','blocked')
      and a.archived_at is null and a.trashed_at is null
      and (a.goal_id is null or (g.id is not null and g.archived_at is null and g.trashed_at is null))
      and (a.area_id is null or (p.id is not null and p.archived_at is null and p.trashed_at is null))
      and (g.area_id is null or (gp.id is not null and gp.archived_at is null and gp.trashed_at is null))
    for update of a;
  if not found then raise exception 'action_not_found'; end if;

  perform 1 from public.entities e where e.workspace_id = target_workspace_id and e.id = target_knowledge_id
    and e.archived_at is null and e.trashed_at is null
    and target_meaning = case e.type when 'decision' then 'decision' when 'artifact' then 'result'
      when 'note' then 'material' when 'resource' then 'material' else 'reference' end
    for share;
  if not found then raise exception 'knowledge_item_not_found'; end if;

  select id into existing_id from public.knowledge_links where workspace_id = target_workspace_id
    and knowledge_entity_id = target_knowledge_id and action_id = target_action_id and meaning = target_meaning;
  if found then return existing_id; end if;
  insert into public.knowledge_links(id,workspace_id,knowledge_entity_id,action_id,meaning)
    values (target_link_id,target_workspace_id,target_knowledge_id,target_action_id,target_meaning);
  return target_link_id;
end;
$$;
revoke all on function public.link_open_action(uuid,uuid,uuid,uuid,text) from public, anon;
grant execute on function public.link_open_action(uuid,uuid,uuid,uuid,text) to authenticated;
