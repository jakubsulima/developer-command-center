import { t } from "../i18n/language";
import { useEffect } from "react";
import { History } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useStore } from "../app/useStore";
import { isVisibleWorkspaceAction } from "../domain/activity";
import { isOpenAction } from "../domain/weeklyReview";

export function RecentWorkTracker() {
  const { pathname } = useLocation();
  const { state, mode } = useStore();
  const { user } = useAuth();
  const id = pathname.split("/")[2];
  const entity = pathname.startsWith("/projects/") ? state.areas.find((item) => item.id === id && item.visibility === "active") : pathname.startsWith("/actions/") ? state.actions.find((item) => item.id === id && isOpenAction(item) && isVisibleWorkspaceAction(state, item)) : pathname.startsWith("/knowledge/") ? state.knowledge.find((item) => item.id === id && !item.archivedAt && !item.trashedAt) : undefined;
  const title = entity ? "name" in entity ? entity.name : entity.title : undefined;
  useEffect(() => {
    if (!title || !user || (!state.workspaceId && mode !== "demo")) return;
    try { localStorage.setItem(`command-recent:${user.id}:${state.workspaceId ?? "demo-workspace"}`, JSON.stringify({ path: pathname, title })); } catch { /* Optional history. */ }
  }, [pathname, title, user, state.workspaceId, mode]);
  return null;
}
export function ReturnToWork({ recent }: { recent?: { path: string; title: string } }) {
  return recent ? <Link className="return-to-work" to={recent.path}><History aria-hidden="true" /><span><small>{t("Wróć do pracy")}</small><strong>{recent.title}</strong></span></Link> : null;
}
