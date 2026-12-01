alter table public.ai_goal_reviews
  add column language text not null default 'pl' check (language in ('pl', 'en'));

alter table public.ai_inbox_triage_proposals
  add column language text not null default 'pl' check (language in ('pl', 'en'));

create index ai_goal_reviews_language_latest_idx
  on public.ai_goal_reviews (workspace_id, language, created_at desc);

create index ai_inbox_triage_language_latest_idx
  on public.ai_inbox_triage_proposals (workspace_id, inbox_item_id, language, created_at desc);
