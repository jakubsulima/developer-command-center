import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { useStore } from "../app/useStore";
import { isVisibleWorkspaceAction } from "../domain/activity";
import { isActionVisibleInList } from "../domain/actionsList";
import { isOpenAction } from "../domain/weeklyReview";

type Recent = { path: string; title: string };
function readRecent(key: string): Recent | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (value && typeof value === "object" && "path" in value && "title" in value && typeof value.path === "string" && /^\/(projects|actions|knowledge)\/[^/?#]+$/.test(value.path) && typeof value.title === "string") return value as Recent;
  } catch { /* An optional shortcut must never prevent work. */ }
}
export function useRecentWork() {
  const { user } = useAuth();
  const { state, mode } = useStore();
  const key = user && (state.workspaceId || mode === "demo")
    ? `command-recent:${user.id}:${state.workspaceId ?? "demo-workspace"}`
    : undefined;
  const value = useMemo(() => key ? readRecent(key) : undefined, [key]);
  const [, kind, id] = value?.path.split("/") ?? [];
  const action = kind === "actions" ? state.actions.find(item => item.id === id) : undefined;
  const knowledge = kind === "knowledge" ? state.knowledge.find(item => item.id === id) : undefined;

  // A paginated workspace may not include the last visited item.
  const needsLookup = mode === "supabase" && kind !== "projects" && !action && !knowledge;
  const [checked, setChecked] = useState<{ source: Recent; recent?: Recent }>();
  useEffect(() => {
    if (!needsLookup || !value || !id) return;
    let active = true;
    const check = async () => {
      const repository = createSupabaseWorkspaceRepository();
      if (kind === "actions") {
        const item = await repository.loadAction(id, state.workspaceId);
        return item && isOpenAction(item) && isVisibleWorkspaceAction(state, item) ? item.title : undefined;
      }
      const item = await repository.loadKnowledgeItem(id);
      return item && !item.archivedAt && !item.trashedAt ? item.title : undefined;
    };
    void check().then((title) => {
      if (active) setChecked({ source: value, recent: title ? { path: value.path, title } : undefined });
    }).catch(() => { /* Keep the shortcut during temporary connection failures. */ });
    return () => { active = false; };
  }, [needsLookup, value, kind, id, state]);

  if (!value) return;
  if (needsLookup) return checked?.source === value ? checked.recent : value;
  let title: string | undefined;
  if (kind === "projects") title = state.areas.find(item => item.id === id && item.visibility === "active")?.name;
  if (action && isOpenAction(action) && isVisibleWorkspaceAction(state, action)) title = action.title;
  if (knowledge && !knowledge.archivedAt && !knowledge.trashedAt) title = knowledge.title;
  return title ? { path: value.path, title } : undefined;
}

export function useResumeKey() {
  const { user } = useAuth();
  const { state, mode } = useStore();
  if (user && (state.workspaceId || mode === "demo")) {
    return `command-resume:${user.id}:${state.workspaceId ?? "demo-workspace"}`;
  }
}

export function useResumeAction() {
  const { state, loading } = useStore();
  const key = useResumeKey();
  const saved = useMemo(() => {
    if (!key) return;
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? "null");
      if (typeof value?.id === "string") return { id: value.id, focus: value.focus === true };
    } catch { /* Optional local preference. */ }
  }, [key]);
  const actions = state.actions.filter(action => action.status === "in_progress" && isActionVisibleInList(state, action));
  const selected = actions.find(action => action.id === saved?.id);
  const action = selected ?? (actions.length === 1 ? actions[0] : undefined);
  if (!key || loading) return {};
  return { action, focus: Boolean(selected && saved?.focus), count: actions.length };
}
