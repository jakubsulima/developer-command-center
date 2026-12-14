import { createKnowledgeFilter, knowledgeSearchText, type KnowledgeFilters } from "./knowledgeFilters";
import type { AppState } from "./types";

// Small, auditable concept vocabulary for the local demo. Nothing survives a query.
const topics = [
  /\b(backup|kopi\w* zapasow|odtwarza\w* baz|odzysk\w* dan|przywroc\w* baz|restore)/,
  /\b(code review|przeglad\w* kod|pull request|recenz\w* zmian)/,
  /\b(onboarding|wdraz\w* pracownik|now\w* pracownik|pierwsz\w* dni)/,
  /\b(powtork\w* rozlozon|zapomn\w* przeczytan|zapamiet\w* lektur|spaced repetition|utrwal\w* wiedz)/,
  /\b(opoznieni\w* api|czas\w* odpowiedzi|woln\w* odpowia|latency|woln\w* api)/,
  /\b(oszczednosc|fundusz awaryjny|poduszk\w* finansow|emergency fund)/,
  /\b(replikacj|replik\w* baz|replication|dostepnosc odczytu)/,
  /\b(rachunk|koszt\w* mieszkani|ogrzewani|czynsz)/
];

export interface StudyAccess { user:string; workspace:string; consent:boolean }
export function thematicMatches(state:AppState, access:StudyAccess, filters:KnowledgeFilters) {
  if (!access.consent || access.user !== "demo-user" || access.workspace !== (state.workspaceId ?? "demo-workspace") ||
      (filters.visibility && filters.visibility !== "active") || state.knowledge.length > 500) return [];
  const query = knowledgeSearchText(filters.searchText?.trim() ?? "");
  if (!query || query.length > 200) return [];
  const concepts = topics.filter(pattern => pattern.test(query));
  if (!concepts.length) return [];
  const year = query.match(/\b(?:19|20)\d{2}\b/)?.[0];
  const eligible = createKnowledgeFilter(state,{...filters,searchText:undefined});
  const exact = createKnowledgeFilter(state,filters);
  const ranked = state.knowledge.filter(item=>eligible(item) && !exact(item)).flatMap(item=>{
    const title = knowledgeSearchText(item.title.slice(0,300));
    const detail = knowledgeSearchText(item.detail.slice(0,2000));
    if (year && !title.includes(year) && !detail.includes(year)) return [];
    const score = concepts.reduce((sum,pattern)=>sum + Number(pattern.test(title)) + 2*Number(pattern.test(detail)),0);
    return score ? [{item,score}] : [];
  }).sort((a,b)=>b.score-a.score || (b.item.updatedAt ?? "").localeCompare(a.item.updatedAt ?? "") || a.item.id.localeCompare(b.item.id));
  const editions = new Set<string>();
  return ranked.filter(({item}) => {
    const topic = knowledgeSearchText(item.title).replace(/\s+(?:19|20)\d{2}$/, "");
    if (editions.has(topic)) return false;
    editions.add(topic);
    return true;
  }).slice(0,3).map(({item})=>item);
}
