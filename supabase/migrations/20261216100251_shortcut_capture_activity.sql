create or replace function private.shortcut_capture(digest_hex text, content text, request_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare credential private.shortcut_keys;
declare saved uuid;
begin
  select * into credential from private.shortcut_keys where token_hash=digest_hex for update;
  if not found or request_id is null or nullif(btrim(content),'') is null or length(content)>16000 then return false; end if;
  if exists(select from public.inbox_items where workspace_id=credential.workspace_id and idempotency_key=request_id)
    then return exists(select from public.inbox_items where workspace_id=credential.workspace_id
      and idempotency_key=request_id and created_by=credential.user_id and capture_source='iOS' and raw_content=content); end if;
  if (select count(*) from public.inbox_items where workspace_id=credential.workspace_id and created_by=credential.user_id
      and capture_source='iOS' and created_at > now()-interval '1 minute') >= 60 then return false; end if;
  insert into public.inbox_items(workspace_id,kind,raw_content,idempotency_key,created_by,capture_source)
    values (credential.workspace_id,case when content ~* '^https?://[^[:space:]]+$' then 'link'::public.capture_kind else 'text' end,
      content,request_id,credential.user_id,'iOS') returning id into saved;
  -- The service role has no user JWT. Both identities come from the locked
  -- credential, whose composite foreign key requires current membership.
  insert into public.activity_events (
    workspace_id, actor_user_id, source, command_name, entity_ids, summary_diff, correlation_id
  ) values (
    credential.workspace_id, credential.user_id, 'user', 'capture_item', '{}',
    jsonb_build_object('inboxItemId',saved,'source','iOS'), request_id
  );
  return true;
end;
$$;
