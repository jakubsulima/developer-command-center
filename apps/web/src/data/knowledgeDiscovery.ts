import { t } from "../i18n/language";
import type { AppState, KnowledgeItem } from "../domain/types";
import { projectKnowledgeIds } from "../domain/projectModule";
import { knowledgeUrlKey } from "../domain/http-url";
import { createKnowledgeFilter, knowledgeSearchText } from "../domain/knowledgeFilters";

export async function findKnowledgeSuggestions(state: AppState, mode: "demo" | "supabase", options: { url?: string; projectId?: string; excludedIds?: string[] }) {
  if (mode === "demo") {
    const key = knowledgeUrlKey(options.url);
    const filter = createKnowledgeFilter(state, { projectId: options.projectId });
    return state.knowledge.filter((item) => item.type === "resource" && !options.excludedIds?.includes(item.id) && !item.archivedAt && !item.trashedAt && (options.url ? item.type === "resource" && key && knowledgeUrlKey(item.sourceUrl) === key : filter(item)))
      .sort((a, b) => (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? "") || a.id.localeCompare(b.id)).slice(0, 6);
  }
  const { getSupabase } = await import("../lib/supabase");
  const { data, error } = await getSupabase().rpc("get_knowledge_suggestions", { target_workspace_id: state.workspaceId, target_source_url: options.url ?? null, target_project_id: options.projectId ?? null, excluded_item_ids: options.excludedIds ?? [] });
  if (error || !Array.isArray(data)) throw new Error(t("Nie udało się sprawdzić istniejącej Wiedzy. Możesz kontynuować zapis."));
  return data as KnowledgeItem[];
}


const stopWords = new Set("oraz tego jest with from that this notatka note material projekt project".split(" "));
function keywords(title: string) {
  return knowledgeSearchText(title).split(/[^a-z0-9]+/).filter(word => word.length >= 4 && !stopWords.has(word));
}

export async function relatedKnowledge(state: AppState, mode: "demo" | "supabase", source: KnowledgeItem) {
  if (source.archivedAt || source.trashedAt) return [];
  if (mode === "supabase") {
    const { getSupabase } = await import("../lib/supabase");
    const { data, error } = await getSupabase().rpc("get_related_knowledge", { target_workspace_id: state.workspaceId, source_id: source.id });
    if (error || !Array.isArray(data)) throw new Error("related_unavailable");
    return data as KnowledgeItem[];
  }
  const excluded = new Set([source.id]);
  for (const link of state.knowledgeLinks) {
    if (link.knowledgeItemId === source.id && link.targetKnowledgeItemId) excluded.add(link.targetKnowledgeItemId);
    if (link.targetKnowledgeItemId === source.id) excluded.add(link.knowledgeItemId);
  }
  const groups = state.areas.filter(p => p.visibility === "active").map(p => projectKnowledgeIds(state,p.id)).filter(ids => ids.has(source.id));
  const words = new Set(keywords(source.title));
  const url = knowledgeUrlKey(source.sourceUrl);
  const exact = (item: KnowledgeItem) => Number(Boolean(url && url === knowledgeUrlKey(item.sourceUrl)));
  return state.knowledge.filter(item => !excluded.has(item.id) && !item.archivedAt && !item.trashedAt
    && (item.type === "note" || item.type === "resource")
    && (exact(item) || (groups.some(ids => ids.has(item.id)) && keywords(item.title).some(word => words.has(word)))))
    .sort((a,b) => exact(b)-exact(a) || (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? "") || a.id.localeCompare(b.id)).slice(0,3);
}
