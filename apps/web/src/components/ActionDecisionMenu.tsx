import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useStore } from "../app/useStore";
import { shiftDate } from "../domain/activity";
import type { GoalAction } from "../domain/types";
import { t } from "../i18n/language";
import { useActionFeedback } from "./action-feedback-context";
import { Button } from "./ui";
import { Modal } from "./Modal";

export function ActionDecisionMenu({ action, today, onClose }: {
  action: GoalAction;
  today: string;
  onClose: () => void;
}) {
  const { updateAction, mode, state } = useStore();
  const client = useQueryClient();
  const { notifyUndo } = useActionFeedback();
  const [customDate, setCustomDate] = useState("");
  const [keepPin, setKeepPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const tomorrow = shiftDate(today, 1);
  const unpin = action.pinnedToToday && !keepPin;
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: ["workspace-page", "actions", mode, state.workspaceId] }),
    client.invalidateQueries({ queryKey: ["workspace-action", mode, state.workspaceId, action.id] }),
    client.invalidateQueries({ queryKey: ["actions-highlight", mode, state.workspaceId, action.id] })
  ]);

  async function save(date: string | null) {
    if (pending.current) return;
    const removePin = date && date > today && unpin;
    if (date === (action.scheduledFor ?? null) && !removePin) return onClose();
    const rows = Array.from(document.querySelectorAll<HTMLElement>("main [data-action-id]")).filter(row => row.getClientRects().length);
    const index = rows.findIndex(row => row.dataset.actionId === action.id);
    const neighbors = [rows[index + 1], rows[index - 1]];
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await updateAction(action.id, { scheduledFor: date, ...(removePin && { pinnedToToday: false }) }, action.version);
    } catch {
      await refresh();
      setError(t("Nie udało się zmienić terminu. Sprawdź aktualne dane i spróbuj ponownie."));
      pending.current = false;
      setBusy(false);
      return;
    }
    await refresh();
    notifyUndo({
      message: removePin ? t("Zmieniono termin i odpięto od Startu.") : t("Zmieniono termin."),
      undo: async () => {
        await updateAction(action.id, { scheduledFor: action.scheduledFor ?? null, pinnedToToday: action.pinnedToToday }, action.version + 1);
        await refresh();
      }
    });
    onClose();
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const target = [rows[index], ...neighbors].find(row => row?.isConnected && row.getClientRects().length)
        ?? document.querySelector<HTMLElement>("[data-actions-empty], #start-today-title");
      target?.focus({ preventScroll: true });
    });
  }

  return <Modal open closeDisabled={busy} title={t("Zmień termin")} onClose={onClose}>
    <p className="modal-intro"><strong>{action.title}</strong></p>
    <div className="guided-section">
      {action.pinnedToToday && <label className="switch-card">
        <input type="checkbox" checked={keepPin} disabled={busy} onChange={event => setKeepPin(event.target.checked)} />
        <span><strong>{t("Pozostaw na Starcie")}</strong><small>{t("Dotyczy przeniesienia na później. Bez terminu pinezka zostaje.")}</small></span>
      </label>}
      <div className="quick-choice-row">
        <Button disabled={busy} onClick={() => void save(today)}>{t("Dzisiaj")}</Button>
        <Button disabled={busy} onClick={() => void save(tomorrow)}>{unpin ? t("Przenieś na jutro i odepnij") : t("Jutro")}</Button>
        <Button disabled={busy} onClick={() => void save(null)}>{t("Bez terminu")}</Button>
      </div>
      <label className="field-label" htmlFor="reschedule-date">{t("Wybierz datę")}</label>
      <input id="reschedule-date" type="date" min={today} value={customDate} disabled={busy} onChange={event => setCustomDate(event.target.value)} />
    </div>
    {error && <p role="alert" className="inline-mutation-error">{error}</p>}
    <div className="modal-actions">
      <Button disabled={busy} onClick={onClose}>{t("Anuluj")}</Button>
      <Button className="whitespace-normal" variant="primary" loading={busy} disabled={!customDate || customDate < today} onClick={() => void save(customDate)}>
        {unpin && customDate > today ? t("Zapisz termin i odepnij") : t("Zapisz termin")}
      </Button>
    </div>
  </Modal>;
}
