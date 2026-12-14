import type { AppState, KnowledgeItem, KnowledgeKind, ReadingStatus } from "./types";
import { projectKnowledgeIds } from "./projectModule";

export type KnowledgeVisibilityFilter = "active" | "archived" | "trashed";

export const libraryFilterKeys = ["visibility", "kind", "format", "readingStatus", "revisit", "goal", "area"];

export function knowledgeSectionHref(section: "library" | "inbox", search: string) {
  const current = new URLSearchParams(search);
  const params = new URLSearchParams();
  if (section === "inbox") params.set("section", "inbox");
  for (const key of [...libraryFilterKeys, "q", "layout"]) {
    const value = current.get(key);
    if (value) params.set(key, value);
  }
  return params.size ? `/knowledge?${params}` : "/knowledge";
}

export interface KnowledgeFilters {
  resourceFormat?: "book";
  readingStatus?: ReadingStatus;
  revisitOnOrBefore?: string;
  knowledgeKind?: KnowledgeKind;
  searchText?: string;
  projectId?: string;
  goalId?: string;
  visibility?: KnowledgeVisibilityFilter;
}

export function knowledgeVisibility(item: KnowledgeItem): KnowledgeVisibilityFilter {
  if (item.trashedAt) return "trashed";
  if (item.archivedAt) return "archived";
  return "active";
}

const polishLetters: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

export function knowledgeSearchText(text: string) {
  return text.toLowerCase().replace(/[ąćęłńóśźż]/g, (letter) => polishLetters[letter]);
}

export function knowledgeSortValue(item: KnowledgeItem, query: string, revisit?: string) {
  if (revisit) return item.revisitOn ?? "";
  const title = knowledgeSearchText(item.title.trim());
  const rank = !query ? 0 : title === query ? 2 : title.includes(query) ? 1 : 0;
  return rank + "|" + (item.updatedAt ?? item.createdAt ?? "");
}

/** Shared list semantics; project membership follows projectKnowledgeIds exactly. */
export function createKnowledgeFilter(state: AppState, filters: KnowledgeFilters = {}) {
  const normalizedSearch = knowledgeSearchText(filters.searchText?.trim() ?? "");
  const projectIds = filters.projectId ? projectKnowledgeIds(state, filters.projectId) : undefined;
  const projectSearchMatches = new Set<string>();
  if (normalizedSearch) {
    for (const project of state.areas) {
      if (!knowledgeSearchText(project.name).includes(normalizedSearch)) continue;
      for (const id of projectKnowledgeIds(state, project.id)) projectSearchMatches.add(id);
    }
  }
  const goalActionIds = filters.goalId ? new Set(state.actions.filter((action) => action.goalId === filters.goalId).map((action) => action.id)) : undefined;
  const linksByKnowledge = new Map<string, typeof state.knowledgeLinks>();
  if (filters.goalId) for (const link of state.knowledgeLinks) {
    if (link.goalId !== filters.goalId && !(link.actionId && goalActionIds?.has(link.actionId))) continue;
    const links = linksByKnowledge.get(link.knowledgeItemId) ?? [];
    links.push(link);
    linksByKnowledge.set(link.knowledgeItemId, links);
  }

  return (item: KnowledgeItem) => knowledgeVisibility(item) === (filters.visibility ?? "active")
      && (!filters.resourceFormat || item.resourceFormat === filters.resourceFormat)
      && (!filters.readingStatus || (item.resourceFormat === "book" && item.readingStatus === filters.readingStatus))
      && (!filters.revisitOnOrBefore || Boolean(!item.archivedAt && !item.trashedAt && item.revisitOn && item.revisitOn <= filters.revisitOnOrBefore && ["resource", "note"].includes(item.type)))
      && (!filters.knowledgeKind || item.type === filters.knowledgeKind)
      && (!filters.projectId || projectIds?.has(item.id))
      && (!filters.goalId || linksByKnowledge.has(item.id))
      && (!normalizedSearch || projectSearchMatches.has(item.id) || [item.title, item.detail, item.resourceAuthor, item.sourceUrl].some((field) => field && knowledgeSearchText(field).includes(normalizedSearch)));
}

export function knowledgeResultTitleKey(title: string) {
  return title.trim().toLocaleLowerCase("pl");
}

export function duplicateKnowledgeResultTitles(items: readonly KnowledgeItem[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    if (item.type !== "artifact") continue;
    const key = knowledgeResultTitleKey(item.title);
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  return duplicates;
}

export function matchesKnowledgeFilters(state: AppState, item: KnowledgeItem, filters: KnowledgeFilters = {}) {
  return createKnowledgeFilter(state, filters)(item);
}
