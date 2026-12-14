-- Keep get_knowledge_suggestions intact for existing capture and linking flows.
create function public.get_related_knowledge(target_workspace_id uuid, source_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
with direct as (
  select l.knowledge_entity_id id, p.id project
  from public.knowledge_links l
  left join public.goals g on g.id=l.goal_id
  left join public.actions a on a.id=l.action_id
  left join public.goals ag on ag.id=a.goal_id
  left join public.recurring_action_templates r on r.id=l.recurring_template_id
  left join public.goals rg on rg.id=r.goal_id
  join public.areas p on p.workspace_id=l.workspace_id and p.id in (l.area_id,g.area_id,a.area_id,ag.area_id,r.area_id,rg.area_id)
  where l.workspace_id=target_workspace_id and p.archived_at is null and p.trashed_at is null
), membership as (
  select * from direct union
  select l.target_knowledge_entity_id, d.project from direct d join public.knowledge_links l on l.knowledge_entity_id=d.id
  where l.workspace_id=target_workspace_id and l.meaning='source'
), active as (
  select e.id,e.type,k.updated_at,private.knowledge_url_key(k.source_url) url,
    regexp_split_to_array(lower(translate(e.title,'ĄĆĘŁŃÓŚŹŻąćęłńóśźż','ACELNOSZZacelnoszz')), '[^a-z0-9]+') words
  from public.entities e join public.knowledge_items k on k.entity_id=e.id and k.workspace_id=e.workspace_id
  where e.workspace_id=target_workspace_id and e.archived_at is null and e.trashed_at is null
), ranked as (
  select c.id,c.updated_at,coalesce(c.url=s.url,false) exact_url
  from active s join active c on c.id<>s.id and c.type in ('note','resource')
  where s.id=source_id and not exists (
    select 1 from public.knowledge_links l where l.workspace_id=target_workspace_id and
      ((l.knowledge_entity_id=s.id and l.target_knowledge_entity_id=c.id) or
       (l.knowledge_entity_id=c.id and l.target_knowledge_entity_id=s.id)))
    and (c.url=s.url or (
      exists(select 1 from membership m join membership n using(project) where m.id=s.id and n.id=c.id)
      and exists(select 1 from unnest(s.words) w where length(w)>=4 and w not in ('oraz','tego','jest','with','from','that','this','notatka','note','material','projekt','project') and w=any(c.words))))
  order by exact_url desc,c.updated_at desc,c.id limit 3
)
select coalesce(jsonb_agg(public.get_knowledge_item(id) order by exact_url desc,updated_at desc,id),'[]'::jsonb) from ranked;
$$;
revoke all on function public.get_related_knowledge(uuid,uuid) from public,anon;
grant execute on function public.get_related_knowledge(uuid,uuid) to authenticated;
