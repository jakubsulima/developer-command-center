import { parsePlan, type Suggestion } from "../../../../supabase/functions/_shared/ai/inbox-plan";
import { language, t } from "../i18n/language";
import { suggestCaptureKind } from "./capture";
import { createDemoAIInboxTriageProposal } from "./demoAIInboxTriage";
import type { AppState, InboxItem } from "./types";

export type PlanRow = Suggestion & { original: string; version?: number; edited?: boolean };
export const planChoices = {
  action:t("Działanie"), note:t("Notatka"), resource:t("Materiał"), someday:t("Kiedyś / Może"),
  merge:t("Scal z Działaniem"), discard:t("Odrzuć"), keep:t("Pozostaw w Skrzynce")
};

export function destinations(state: AppState, row: Suggestion) {
  const projects = state.areas.filter(p => p.visibility === "active" && p.name === row.project.trim());
  const project = projects[0];
  const groups = state.goals.filter(g => g.visibility === "active" && g.status === "active" && g.title === row.group.trim()
    && g.areaId === project?.id && (!row.project.trim() || project));
  return {project, group:groups[0], ambiguous:projects.length > 1 || groups.length > 1};
}

export async function analyzeInbox(state: AppState, entries: InboxItem[], pending: PlanRow[], demo: boolean) {
  const words = new Set(entries.flatMap(entry => entry.content.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(word => word.length > 3));
  const relevant = (title:string) => title.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(word => words.has(word));
  const actions = state.actions.filter(a => !a.archivedAt && !a.trashedAt && !["completed","cancelled","skipped"].includes(a.status) && relevant(a.title)).slice(0,20);
  const context = {
    projects:state.areas.filter(p => p.visibility === "active").map(p => p.name),
    groups:state.goals.filter(g => g.visibility === "active" && g.status === "active").map(g => ({title:g.title, project:state.areas.find(p => p.id === g.areaId)?.name})),
    actions:actions.map(a => ({id:a.id,title:a.title,detail:a.detail.slice(0,400)})),
    library:state.knowledge.filter(k => !k.archivedAt && !k.trashedAt && relevant(k.title)).slice(0,12).map(k => k.title),
    someday:state.inbox.filter(i => i.status === "someday" && relevant(i.content)).slice(0,8).map(i => i.content.slice(0,200)),
    pending:pending.map(({title,choice,group,project}) => ({title,choice,group,project}))
  };
  const ids = entries.map(e => e.id);
  let result: unknown;
  if (demo) {
    result = {items: entries.map(entry => {
      const {proposal:p} = createDemoAIInboxTriageProposal(state,entry);
      const group = state.goals.find(g => g.id === p.linkedId);
      const duplicate = actions.find(a => a.title.toLowerCase() === entry.content.trim().toLowerCase());
      const step = suggestCaptureKind(entry.content) === "action";
      const idea = /^(pomysł|może|kiedyś|idea|maybe)/i.test(entry.content);
      return {id:entry.id, title:entry.content.trim().slice(0,200), detail:duplicate ? (duplicate.detail || entry.content).slice(0,3000) : "", reason:duplicate ? t("Identyczny tytuł") : idea ? t("Pomysł na później") : step ? t("Konkretny krok") : p.reason,
        project:state.areas.find(a => a.id === (group?.areaId ?? p.linkedId))?.name ?? "", group:group?.title ?? "",
        duplicate:duplicate?.id ?? "", choice:duplicate ? "merge" : idea ? "someday" : entry.content.startsWith("http") ? "resource" : step || p.decision === "action" ? "action" : "keep"};
    })};
  } else {
    const {getSupabase} = await import("../lib/supabase");
    const {data,error} = await getSupabase().functions.invoke("ai-inbox-triage", {body:{
      workspaceId:state.workspaceId, inboxItemId:ids[0], language, batch:{ids,context}
    }});
    if (error) throw error;
    result = data;
  }
  return parsePlan(result,ids,actions.map(a => a.id)).map(row => ({
    ...row, original:entries.find(e => e.id === row.id)!.content, version:actions.find(a => a.id === row.duplicate)?.version
  }));
}
