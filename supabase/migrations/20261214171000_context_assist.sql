alter table public.ai_runs drop constraint ai_runs_capability_check;
alter table public.ai_runs add constraint ai_runs_capability_check
  check (capability in ('goal_portfolio_review','inbox_triage','knowledge_action','project_summary'));
alter table public.ai_runs add column source_keys text[];

-- Same locked budget buckets and service_role grant, extended capability allowlist.
create or replace function public.reserve_ai_run(
  target_workspace_id uuid,
  target_user_id uuid,
  target_capability text,
  target_provider text,
  target_model text,
  target_prompt_version integer,
  target_schema_version integer,
  target_input_chars integer,
  target_reserved_nano_usd bigint,
  target_input_price_nano_per_token integer,
  target_output_price_nano_per_token integer,
  target_daily_limit integer,
  target_force_refresh boolean,
  target_daily_budget_nano_usd bigint,
  target_monthly_budget_nano_usd bigint
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  run_id uuid;
  month_key text := 'project:' || to_char(now() at time zone 'utc', 'YYYY-MM');
  day_key text := 'workspace:' || target_workspace_id::text || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  month_start date := date_trunc('month', now() at time zone 'utc')::date;
  day_start date := (now() at time zone 'utc')::date;
  month_reserved bigint;
  month_accounted bigint;
  day_reserved bigint;
  day_accounted bigint;
  daily_count integer;
begin
  if target_workspace_id is null or target_user_id is null or target_reserved_nano_usd < 0
     or target_daily_budget_nano_usd <= 0 or target_monthly_budget_nano_usd <= 0
     or target_daily_limit not between 1 and 200 or target_input_chars < 0
     or target_capability not in ('goal_portfolio_review', 'inbox_triage', 'knowledge_action', 'project_summary')
     or target_provider is null or target_model is null then
    raise exception 'invalid_ai_reservation';
  end if;
  if not exists (select 1 from public.workspace_members membership
                 where membership.workspace_id = target_workspace_id and membership.user_id = target_user_id) then
    raise exception 'workspace_not_available';
  end if;

  insert into private.ai_budget_buckets (bucket_key, period_start)
  values (month_key, month_start) on conflict do nothing;
  select reserved_nano_usd, accounted_nano_usd into month_reserved, month_accounted
    from private.ai_budget_buckets where bucket_key = month_key for update;
  insert into private.ai_budget_buckets (bucket_key, workspace_id, period_start)
  values (day_key, target_workspace_id, day_start) on conflict do nothing;
  select reserved_nano_usd, accounted_nano_usd into day_reserved, day_accounted
    from private.ai_budget_buckets where bucket_key = day_key for update;

  select count(*) into daily_count from public.ai_runs run
    where run.workspace_id = target_workspace_id and run.user_id = target_user_id
      and run.capability = target_capability and run.created_at >= (day_start::timestamp at time zone 'utc');
  if daily_count >= target_daily_limit then raise exception 'ai_daily_limit'; end if;
  if target_force_refresh and exists (
    select 1 from public.ai_runs run where run.workspace_id = target_workspace_id
      and run.user_id = target_user_id and run.capability = target_capability
      and run.created_at >= now() - interval '5 minutes'
  ) then raise exception 'ai_refresh_cooldown'; end if;
  if month_reserved + month_accounted + target_reserved_nano_usd > target_monthly_budget_nano_usd
     or day_reserved + day_accounted + target_reserved_nano_usd > target_daily_budget_nano_usd then
    raise exception 'ai_budget_exceeded';
  end if;

  update private.ai_budget_buckets set reserved_nano_usd = reserved_nano_usd + target_reserved_nano_usd
    where bucket_key in (month_key, day_key);
  insert into public.ai_runs (
    workspace_id, user_id, capability, provider, model, prompt_version,
    schema_version, status, input_chars, reserved_nano_usd,
    input_price_nano_per_token, output_price_nano_per_token
  ) values (
    target_workspace_id, target_user_id, target_capability, target_provider,
    target_model, target_prompt_version, target_schema_version, 'running',
    target_input_chars, target_reserved_nano_usd,
    target_input_price_nano_per_token, target_output_price_nano_per_token
  ) returning id into run_id;
  return run_id;
end;
$$;
revoke all on function public.reserve_ai_run(uuid, uuid, text, text, text, integer, integer, integer, bigint, integer, integer, integer, boolean, bigint, bigint) from public, anon, authenticated;
grant execute on function public.reserve_ai_run(uuid, uuid, text, text, text, integer, integer, integer, bigint, integer, integer, integer, boolean, bigint, bigint) to service_role;

create function public.get_action_source(target_workspace_id uuid, source_id uuid, project_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',e.id,'title',e.title,'detail',k.detail,'version',e.version,'project',p.name)
  from public.entities e join public.knowledge_items k on k.entity_id=e.id and k.workspace_id=e.workspace_id
  left join public.areas p on p.workspace_id=e.workspace_id and p.id=project_id and p.archived_at is null and p.trashed_at is null
  where e.workspace_id=target_workspace_id and e.id=source_id and e.type in ('note','resource')
    and e.archived_at is null and e.trashed_at is null and (project_id is null or p.id is not null)
    and private.is_workspace_member(target_workspace_id);
$$;
revoke all on function public.get_action_source(uuid,uuid,uuid) from public,anon;
grant execute on function public.get_action_source(uuid,uuid,uuid) to authenticated;
