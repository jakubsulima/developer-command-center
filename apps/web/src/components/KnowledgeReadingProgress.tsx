import { BookOpen, CalendarDays } from "lucide-react";
import { DetailSummary } from "./DetailSurface";
import { RevisitFields } from "./KnowledgeRevisit";
import { t } from "../i18n/language";
import { useState } from "react";
import { useStore } from "../app/useStore";
import type { KnowledgeItem } from "../domain/types";
import { canRevisit, readingPositionLabel } from "../domain/readingProgress";
import { formatActionDate } from "../domain/actionPresentation";
import { useActionFeedback } from "./action-feedback-context";
import { Button } from "./ui";
export function KnowledgeReadingProgress({ item }: { item: KnowledgeItem }) {
  const { updateKnowledge, state } = useStore();
  const { notifyUndo } = useActionFeedback();
  const [revisitOn, setRevisitOn] = useState(item.revisitOn ?? "");
  const [currentPage, setCurrentPage] = useState(item.currentPage === undefined ? "" : String(item.currentPage));
  const [totalPages, setTotalPages] = useState(item.totalPages === undefined ? "" : String(item.totalPages));
  const [location, setLocation] = useState(item.readingLocation ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!canRevisit(item)) return null;
  const isBook = item.resourceFormat === "book";
  return <details className="knowledge-reading-progress"><DetailSummary icon={isBook ? BookOpen : CalendarDays}>{isBook ? t("Pozycja czytania{0}", readingPositionLabel(item) ? ` · ${readingPositionLabel(item)}` : "") : t("Data powrotu")}{item.revisitOn ? t(" · powrót {0}", formatActionDate(item.revisitOn, state.workspaceTimezone, { style: "detail" })) : ""}</DetailSummary>
    <form onSubmit={(event) => { event.preventDefault(); setBusy(true); setError(""); void (async () => {
      const previous = { revisitOn: item.revisitOn ?? null, ...(isBook ? { currentPage: item.currentPage ?? null, totalPages: item.totalPages ?? null, readingLocation: item.readingLocation ?? null } : {}) };
      try { await updateKnowledge(item.id, { revisitOn: revisitOn || null, ...(isBook ? { currentPage: currentPage === "" ? null : Number(currentPage), totalPages: totalPages === "" ? null : Number(totalPages), readingLocation: location.trim() || null } : {}) }, item.version); notifyUndo({ event: "saved", message: t("Zapisano pozycję i datę powrotu."), undo: () => updateKnowledge(item.id, previous, (item.version ?? 1) + 1) }); } catch (cause) { setError(cause instanceof Error ? cause.message : t("Nie udało się zapisać pozycji. Odśwież materiał i spróbuj ponownie.")); } finally { setBusy(false); }
    })(); }}><RevisitFields value={revisitOn} onChange={setRevisitOn} onChoose={setRevisitOn} scheduled={Boolean(item.revisitOn)} />
    {isBook ? <><label className="field-label" htmlFor="reading-current-page">{t("Bieżąca strona")}</label><input id="reading-current-page" type="number" min={0} step={1} value={currentPage} onChange={(event) => setCurrentPage(event.target.value)} /><label className="field-label" htmlFor="reading-total-pages">{t("Liczba stron")}</label><input id="reading-total-pages" type="number" min={1} step={1} value={totalPages} onChange={(event) => setTotalPages(event.target.value)} /><label className="field-label" htmlFor="reading-location">{t("Rozdział lub miejsce")}</label><input id="reading-location" maxLength={200} value={location} onChange={(event) => setLocation(event.target.value)} /><p>{t("Zapis pozycji nie zmienia statusu książki ani grupy. Wniosek dodaj jako Notatkę.")}</p></> : null}{error ? <p role="alert">{error}</p> : null}<Button type="submit" loading={busy}>{t("Zapisz")}</Button></form>
  </details>;
}
