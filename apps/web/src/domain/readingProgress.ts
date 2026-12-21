import { t } from "../i18n/language";
import type { KnowledgeItem } from "./types";
export function canRevisit(item: KnowledgeItem) {
  return (item.type === "note" || item.type === "resource") && !item.archivedAt && !item.trashedAt;
}

export interface ReadingChanges { revisitOn?: string | null; currentPage?: number | null; totalPages?: number | null; readingLocation?: string | null }
// The knowledge RPC includes explicit nulls for unused reading fields.
export function normalizeReadingFields(item: Omit<KnowledgeItem, keyof ReadingChanges> & ReadingChanges): KnowledgeItem {
  return {
    ...item,
    revisitOn: item.revisitOn ?? undefined,
    currentPage: item.currentPage ?? undefined,
    totalPages: item.totalPages ?? undefined,
    readingLocation: item.readingLocation ?? undefined
  };
}

export function applyReadingChanges(item: KnowledgeItem, changes: ReadingChanges): KnowledgeItem {
  const next = normalizeReadingFields(item);
  if (changes.revisitOn && !canRevisit(item)) throw new Error(t("Termin powrotu wymaga aktywnego Materiału lub Notatki."));
  for (const key of ["revisitOn", "currentPage", "totalPages", "readingLocation"] as const) {
    if (changes[key] !== undefined) Object.assign(next, { [key]: changes[key] === null ? undefined : changes[key] });
  }
  if (next.type !== "resource" && next.type !== "note") next.revisitOn = undefined;
  if (next.revisitOn && (!/^\d{4}-\d{2}-\d{2}$/.test(next.revisitOn) || !Number.isFinite(Date.parse(next.revisitOn)) || new Date(`${next.revisitOn}T00:00:00Z`).toISOString().slice(0, 10) !== next.revisitOn)) throw new Error(t("Nieprawidłowa data powrotu."));
  if ([changes.currentPage, changes.totalPages, changes.readingLocation].some((value) => value !== undefined && value !== null) && next.resourceFormat !== "book") throw new Error(t("Postęp czytania wymaga książki."));
  if (next.currentPage !== undefined && (!Number.isSafeInteger(next.currentPage) || next.currentPage < 0) || next.totalPages !== undefined && (!Number.isSafeInteger(next.totalPages) || next.totalPages <= 0) || next.currentPage !== undefined && next.totalPages !== undefined && next.currentPage > next.totalPages) throw new Error(t("Sprawdź bieżącą stronę i liczbę stron książki."));
  if ((next.readingLocation?.length ?? 0) > 200) throw new Error(t("Opis pozycji może mieć maksymalnie 200 znaków."));
  return next;
}
export function readingPositionLabel(item: KnowledgeItem) {
  const page = item.currentPage === undefined ? undefined : t("str. {0}{1}", item.currentPage, item.totalPages ? ` / ${item.totalPages} (${Math.round(item.currentPage / item.totalPages * 100)}%)` : "");
  return [page, item.readingLocation].filter(Boolean).join(" · ");
}
