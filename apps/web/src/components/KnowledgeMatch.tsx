import { knowledgeSearchText } from "../domain/knowledgeFilters";
import type { KnowledgeItem } from "../domain/types";
import { t } from "../i18n/language";

export function knowledgeMatch(item: KnowledgeItem, projects: string[], query: string) {
  const term = knowledgeSearchText(query.trim());
  if (!term) return null;
  const fields = [
    { label: t("Tytuł"), text: item.title },
    { label: t("Autor"), text: item.resourceAuthor },
    ...projects.map(text => ({ label: t("Projekt"), text })),
    { label: "Link", text: item.sourceUrl },
    { label: t("Treść"), text: item.detail }
  ];
  for (const { label, text } of fields) {
    if (!text) continue;
    const index = knowledgeSearchText(text).indexOf(term);
    if (index < 0) continue;
    const start = Math.max(0, index - 16);
    const end = index + term.length;
    return <>{label} · {start > 0 && "…"}{text.slice(start, index)}<mark>{text.slice(index, end)}</mark>{text.slice(end, end + 32)}{text.length > end + 32 && "…"}</>;
  }
  return null;
}
