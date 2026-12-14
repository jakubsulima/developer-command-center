import { canRevisit } from "../domain/readingProgress";
import { useState } from "react";
import { useStore } from "../app/useStore";
import { localDateForTimeZone } from "../domain/activity";
import { shiftActionDate } from "../domain/actionPresentation";
import type { KnowledgeItem } from "../domain/types";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { t } from "../i18n/language";
import { useActionFeedback } from "./action-feedback-context";
import { Button } from "./ui";

export function RevisitFields({ value, onChange, onChoose, scheduled }: {
  value: string; onChange: (date: string) => void; onChoose: (date: string) => void; scheduled: boolean;
}) {
  const { state } = useStore();
  const today = localDateForTimeZone(useWorkspaceClock(), state.workspaceTimezone);
  return <>
    <div className="button-row">
      <Button type="button" variant="secondary" onClick={() => onChoose(shiftActionDate(today, 1))}>{t("Jutro")}</Button>
      <Button type="button" variant="secondary" onClick={() => onChoose(shiftActionDate(today, 7))}>{t("Za tydzień")}</Button>
      {scheduled && <Button type="button" variant="ghost" onClick={() => onChoose("")}>{t("Usuń termin")}</Button>}
    </div>
    <label className="field-label" htmlFor="knowledge-revisit-date">{t("Wróć do materiału")}</label>
    <input id="knowledge-revisit-date" type="date" value={value} onChange={event => onChange(event.target.value)} />
  </>;
}

export function KnowledgeRevisit({ item, due, run }: {
  item: KnowledgeItem; due: boolean; run: (operation: () => Promise<void>) => unknown;
}) {
  const [date, setDate] = useState(item.revisitOn ?? "");
  const { updateKnowledge } = useStore();
  const { notifyUndo } = useActionFeedback();
  if (!canRevisit(item)) return null;
  const choose = (next: string) => run(async () => {
    const version = item.version ?? 1;
    await updateKnowledge(item.id, { revisitOn: next || null }, version);
    notifyUndo({
      event: "saved", message: next ? t("Zapisano termin powrotu.") : t("Usunięto termin powrotu."),
      undo: () => updateKnowledge(item.id, { revisitOn: item.revisitOn ?? null }, version + 1)
    });
  });
  return <>
    {due && item.revisitOn && <Button onClick={() => choose("")}>{t("Przejrzane")}</Button>}
    <details className="knowledge-reading-progress">
      <summary>{due ? t("Przełóż") : t("Data powrotu")}</summary>
      <div className="knowledge-revisit-fields">
        <RevisitFields value={date} onChange={setDate} onChoose={choose} scheduled={Boolean(item.revisitOn)} />
        <Button disabled={!date || date === item.revisitOn} onClick={() => choose(date)}>{t("Zapisz termin")}</Button>
      </div>
    </details>
  </>;
}
