import { t } from "../i18n/language";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useStore } from "../app/useStore";
import { savedActionFilters, savedActionParams, type SavedActionView } from "../domain/savedActionViews";
import { Modal } from "./Modal";
import { Button } from "./ui";
import { useActionFeedback } from "./action-feedback-context";
export function SavedActionViews({ params, onApply }: { params: URLSearchParams; onApply: (params: URLSearchParams) => void }) {
  const { state, saveActionView, deleteActionView, reload } = useStore();
  const { notifyUndo } = useActionFeedback();
  const [editing, setEditing] = useState<SavedActionView | "new">();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pickerRef = useRef<HTMLDetailsElement>(null);
  const triggerRef = useRef<HTMLElement>(null);
  const query = params.toString();
  const views = [...state.savedActionViews ?? []].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

  const closePicker = useCallback((restoreFocus = false) => {
    const picker = pickerRef.current;
    if (!picker?.open) return;
    if (restoreFocus || picker.contains(document.activeElement)) triggerRef.current?.focus({ preventScroll: true });
    picker.open = false;
  }, []);

  useEffect(() => {
    closePicker();
  }, [closePicker, query]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) closePicker();
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [closePicker]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : t("Nie udało się zmienić widoku.")); } finally { setBusy(false); }
  };
  const open = (view: SavedActionView | "new") => {
    closePicker(true);
    setEditing(view);
    setName(view === "new" ? "" : view.name);
    setError("");
  };
  const closeEditor = () => {
    setEditing(undefined);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };
  const submitView = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    void run(async () => {
      const now = new Date().toISOString();
      const view: SavedActionView = editing === "new"
        ? { id: crypto.randomUUID(), name, filters: savedActionFilters(params), filterVersion: 1, position: views.length, version: 1, createdAt: now, updatedAt: now }
        : { ...editing, name, updatedAt: now };
      await saveActionView(view, editing === "new" ? 0 : editing.version);
      closeEditor();
    });
  };

  return <div className="saved-action-views">
    <details className="saved-views-picker" ref={pickerRef}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.preventDefault();
        closePicker(true);
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
      <summary ref={triggerRef}>{t("Moje widoki")}{" "}{views.length ? <span>{views.length}</span> : null}</summary>
      <div className="saved-views-popover">
        <p className="saved-views-hint">{t("Szybki powrót do Twoich filtrów ·")}{" "}{views.length}/5</p>
        {views.map((view) => {
          const missing = Boolean(view.filters.projectId && !state.areas.some((area) => area.id === view.filters.projectId && area.visibility === "active") || view.filters.goalId && !state.goals.some((goal) => goal.id === view.filters.goalId && goal.visibility === "active"));
          return <div className="saved-action-view" key={view.id}>
            <Button variant="ghost" onClick={() => {
              closePicker(true);
              onApply(savedActionParams(view.filters));
            }}>{view.name}</Button>
            {missing ? <small>{t("Nieaktualny filtr — wybierz dostępny Projekt lub Grupa działań i zapisz nowy widok.")}</small> : null}
            <Button variant="ghost" disabled={busy} aria-label={t("Zmień nazwę widoku {0}", view.name)} onClick={() => open(view)}>{t("Zmień nazwę")}</Button>
            <Button variant="ghost" disabled={busy} aria-label={t("Usuń widok {0}", view.name)} onClick={() => void run(async () => {
              await deleteActionView(view.id, view.version);
              notifyUndo({ message: t("Usunięto widok."), undo: () => saveActionView(view, 0) });
            })}>{t("Usuń")}</Button>
          </div>;
        })}
        <Button disabled={busy || views.length >= 5} onClick={() => open("new")}>{t("Zapisz obecny widok")}</Button>
      </div>
    </details>
    {error ? <p role="alert">{error} <Button variant="ghost" onClick={() => void reload()}>{t("Odśwież listę")}</Button></p> : null}
    <Modal open={Boolean(editing)} title={editing === "new" ? t("Zapisz widok Działań") : t("Zmień nazwę widoku")} onClose={closeEditor} closeDisabled={busy}>
      <form onSubmit={submitView}>
        <label className="field-label" htmlFor="saved-view-name">{t("Nazwa widoku")}</label>
        <input id="saved-view-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={60} />
        <p>{t("Filtr „Na dziś” zawsze dotyczy bieżącego dnia.")}</p>
        {error ? <p role="alert">{error}</p> : null}
        <Button type="submit" loading={busy}>{t("Zapisz")}</Button>
      </form>
    </Modal>
  </div>;
}
