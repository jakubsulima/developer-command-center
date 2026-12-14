import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { useStore } from "../app/useStore";
import { isVisibleWorkspaceAction } from "../domain/activity";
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
  const [recent, setRecent] = useState<Recent>();
  useEffect(() => {
    let active = true;
    setRecent(undefined);
    const value = readRecent(`command-recent:${user?.id}:${state.workspaceId ?? "demo-workspace"}`);
    if (!value) return;
    const id = value.path.split("/")[2]!;
    const check = async () => {
      if (value.path.startsWith("/projects/")) {
        return state.areas.find((item) => item.id === id && item.visibility === "active")?.name;
      }
      if (value.path.startsWith("/actions/")) {
        const item = mode === "demo" ? state.actions.find((item) => item.id === id) : await createSupabaseWorkspaceRepository().loadAction(id, state.workspaceId);
        return item && isOpenAction(item) && isVisibleWorkspaceAction(state, item) ? item.title : undefined;
      }
      const item = mode === "demo" ? state.knowledge.find((item) => item.id === id) : await createSupabaseWorkspaceRepository().loadKnowledgeItem(id);
      return item && !item.archivedAt && !item.trashedAt ? item.title : undefined;
    };
    void check().then((title) => { if (active && title) setRecent({ path: value.path, title }); }).catch(() => undefined);
    return () => { active = false; };
  }, [mode, state, user?.id]);
  return recent;
}
