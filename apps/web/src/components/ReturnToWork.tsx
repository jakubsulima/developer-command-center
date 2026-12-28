import { t } from "../i18n/language";
import { useEffect, useState } from "react";
import { AIContextExport } from "./AIContextExport";
import { resolveKnowledgeProjectContexts } from "../domain/knowledge";
import { Play, History, ChevronDown, BookOpen } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useResumeKey } from "../hooks/useRecentWork";
import { useAuth } from "../auth/useAuth";
import { useStore } from "../app/useStore";
import { isVisibleWorkspaceAction } from "../domain/activity";
import { isOpenAction } from "../domain/weeklyReview";

export function RecentWorkTracker() {
  const { pathname, search } = useLocation();
  const resumeKey = useResumeKey();
  const { state, mode } = useStore();
  const { user } = useAuth();
  const id = pathname.split("/")[2];
  const entity = pathname.startsWith("/projects/") ? state.areas.find((item) => item.id === id && item.visibility === "active") : pathname.startsWith("/actions/") ? state.actions.find((item) => item.id === id && isOpenAction(item) && isVisibleWorkspaceAction(state, item)) : pathname.startsWith("/knowledge/") ? state.knowledge.find((item) => item.id === id && !item.archivedAt && !item.trashedAt) : undefined;
  const inProgress = pathname.startsWith("/actions/") && entity && "status" in entity && entity.status === "in_progress";
  useEffect(() => {
    if (!resumeKey || !inProgress) return;
    try {
      localStorage.setItem(resumeKey, JSON.stringify({ id, focus: new URLSearchParams(search).get("focus") === "1" }));
    } catch { /* The list of active actions remains available. */ }
  }, [resumeKey, inProgress, id, search]);
  const title = entity ? "name" in entity ? entity.name : entity.title : undefined;
  useEffect(() => {
    if (!title || !user || (!state.workspaceId && mode !== "demo")) return;
    try { localStorage.setItem(`command-recent:${user.id}:${state.workspaceId ?? "demo-workspace"}`, JSON.stringify({ path: pathname, title })); } catch { /* Optional history. */ }
  }, [pathname, title, user, state.workspaceId, mode]);
  return null;
}
export function ReturnToWork({ recent, resumeLabel }: { resumeLabel?: string; recent?: { path: string; title: string } }) {
  if (!recent) return null;
  return <Link className="return-to-work" to={recent.path}>
      {resumeLabel ? <Play aria-hidden="true" /> : <History aria-hidden="true" />}
      <span><small>{resumeLabel ?? t("Ostatnio otwierane")}</small><strong>{recent.title}</strong></span>
  </Link>;
}

export function RecentWorkReminder({ path }: { path: string }) {
  const {state} = useStore();
  const {user} = useAuth();
  const [online,setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("offline",update);
    window.addEventListener("online",update);
    return () => { window.removeEventListener("offline",update); window.removeEventListener("online",update); };
  },[]);
  const [,kind,id] = path.split("/");
  const activeGoals = new Map(state.goals.filter(g => g.visibility === "active").map(g => [g.id,g.areaId]));
  const projects = new Set<string>();
  if (kind === "projects") projects.add(id);
  if (kind === "actions") {
    const action = state.actions.find(a => a.id === id && isOpenAction(a) && isVisibleWorkspaceAction(state,a));
    if (!action || (action.goalId && !activeGoals.has(action.goalId))) return null;
    if (action.areaId) projects.add(action.areaId);
    const inherited = action.goalId && activeGoals.get(action.goalId);
    if (inherited) projects.add(inherited);
  }
  if (kind === "knowledge") {
    if (!state.knowledge.some(k => k.id === id && !k.archivedAt && !k.trashedAt)) return null;
    for (const context of resolveKnowledgeProjectContexts(state,id)) projects.add(context.projectId);
  }
  const project = state.areas.find(p => projects.has(p.id) && p.visibility === "active");
  if (projects.size !== 1 || !project || !online) return null;
  const actions = state.actions.filter(a => isOpenAction(a) && isVisibleWorkspaceAction(state,a)
    && (!a.goalId || activeGoals.has(a.goalId))
    && (!a.areaId || a.areaId === project.id)
    && (!a.goalId || !activeGoals.get(a.goalId) || activeGoals.get(a.goalId) === project.id)
    && (a.areaId === project.id || (a.goalId && activeGoals.get(a.goalId) === project.id)));
  const linked = kind === "knowledge" ? actions.filter(a => state.knowledgeLinks.some(l => l.knowledgeItemId === id && l.actionId === a.id)) : [];
  const step = kind === "actions" ? actions.find(a => a.id === id) : linked.length === 1 ? linked[0] : actions.find(a => a.isNext) ?? actions[0];
  const decision = state.progressEntries.filter(p => p.kind === "decision" && activeGoals.get(p.goalId) === project.id)
    .sort((a,b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!step && !decision) return null;
  return <details className="start-ai-help" key={JSON.stringify([user?.id,state.workspaceId,project.id,step?.id,decision?.id])}>
    <summary><BookOpen aria-hidden="true"/><span>{t("Przypomnij kontekst")} · {project.name}</span><ChevronDown aria-hidden="true"/></summary>
    {decision && <p>{t("Ostatnie ustalenie")} · <Link to={`/goals/${decision.goalId}?progress=${decision.id}`}>{decision.content.slice(0,200)}</Link></p>}
    {step && <p>{t("Otwarty krok")} · <Link to={`/actions/${step.id}`}>{step.title}</Link></p>}
    <AIContextExport compact target={{type:"project",id:project.id}} />
  </details>;
}
