import { language, t } from "../i18n/language";
import type { ActionStatus, GoalKind, GoalStatus, InboxStatus, KnowledgeKind, KnowledgeRelationMeaning, ProgressKind, ReadingStatus } from "./types";

export const goalStatusLabels: Record<GoalStatus, string> = { active: t("Aktywny"), paused: t("Wstrzymany"), achieved: t("Osiągnięty"), abandoned: t("Porzucony") };
export const goalKindLabels: Record<GoalKind, string> = { project: t("Projektowy"), learning: t("Nauka"), personal: t("Osobisty"), maintenance: t("Utrzymanie"), custom: t("Własny") };
export const knowledgeProjectSourceLabels = {
  direct: t("bezpośrednio"), note: t("przez Notatkę"), goal: t("przez grupę działań"),
  action: t("przez Działanie"), "recurring-action": t("przez Rutynę")
};
export const knowledgeKindLabels: Record<KnowledgeKind, string> = { note: t("Notatka"), resource: t("Materiał"), decision: t("Decyzja"), artifact: t("Rezultat"), investigation: t("Poszukiwanie") };
export const readingStatusLabels: Record<ReadingStatus, string> = { to_read: t("Do przeczytania"), reading: t("W trakcie"), read: t("Przeczytana"), paused: t("Wstrzymana"), abandoned: t("Porzucona") };
export const knowledgeKindIcons: Record<KnowledgeKind, string> = { note: "FileText", resource: "Library", decision: "GitBranch", artifact: "CircleCheck", investigation: "Search" };
export const knowledgeRelationMeaningLabels: Record<KnowledgeRelationMeaning, string> = { material: t("Materiał"), result: t("Rezultat"), decision: t("Decyzja"), reference: t("Pozostałe"), source: t("Źródło") };
export function knowledgeDefaultRelationMeaning(kind: KnowledgeKind): KnowledgeRelationMeaning {
  if (kind === "artifact") return "result";
  if (kind === "decision") return "decision";
  if (kind === "resource") return "material";
  return "reference";
}
export const inboxStatusLabels: Record<InboxStatus, string> = { unprocessed: t("Do uporządkowania"), snoozed: t("Odłożone"), someday: t("Kiedyś / Może"), resolved: t("Historia"), discarded: t("Odrzucone") };
export const actionStatusLabels: Record<ActionStatus, string> = { ready: t("Do zrobienia"), in_progress: t("W toku"), testing: t("W trakcie testowania"), blocked: t("Zablokowane"), completed: t("Ukończone"), skipped: t("Pominięte"), cancelled: t("Anulowane") };
export const progressKindLabels: Record<ProgressKind, string> = { note: t("Notatka"), decision: t("Decyzja"), result: t("Rezultat"), evidence: t("Dowód"), blocker: t("Blokada") };
export const visibilityLabels = { active: t("Aktywne"), archived: t("Archiwum"), trashed: t("Kosz") } as const;

export function pluralForm(count: number, one: string, few: string, many: string) {
  if (count === 1) return one;
  if (language === "en") return many;
  const lastTwo = Math.abs(count) % 100;
  const last = Math.abs(count) % 10;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

export function formatCount(count: number, one: string, few: string, many: string) {
  return `${count} ${pluralForm(count, one, few, many)}`;
}
