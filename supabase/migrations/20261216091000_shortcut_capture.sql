-- Only a digest is stored. One credential per member per workspace.
create table private.shortcut_keys (
  workspace_id uuid not null, user_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  primary key (workspace_id,user_id),
  foreign key (workspace_id,user_id) references public.workspace_members(workspace_id,user_id) on delete cascade
);
revoke all on private.shortcut_keys from public,anon,authenticated;
alter table private.shortcut_keys enable row level security;
create function private.configure_shortcut(target_workspace_id uuid, digest_hex text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_workspace_member(target_workspace_id) then raise exception 'workspace_access_denied'; end if;
  delete from private.shortcut_keys where user_id=auth.uid() and workspace_id=target_workspace_id;
  if digest_hex is not null then
    insert into private.shortcut_keys values (target_workspace_id,auth.uid(),digest_hex);
  end if;
end;
$$;
create function public.configure_shortcut(target_workspace_id uuid, digest_hex text)
returns void language sql security invoker set search_path = '' as $$
  select private.configure_shortcut(target_workspace_id,digest_hex);
$$;
revoke all on function private.configure_shortcut(uuid,text), public.configure_shortcut(uuid,text) from public,anon;
grant execute on function private.configure_shortcut(uuid,text), public.configure_shortcut(uuid,text) to authenticated;

create function private.shortcut_capture(digest_hex text, content text, request_id uuid)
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
  perform private.append_activity_event_once(credential.workspace_id,credential.user_id,'user','capture_item','{}',
    jsonb_build_object('inboxItemId',saved,'source','iOS'),request_id);
  return true;
end;
$$;
create function public.shortcut_capture(digest_hex text, content text, request_id uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select private.shortcut_capture(digest_hex,content,request_id);
$$;
revoke all on function private.shortcut_capture(text,text,uuid),public.shortcut_capture(text,text,uuid) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.shortcut_capture(text,text,uuid),public.shortcut_capture(text,text,uuid) to service_role;
