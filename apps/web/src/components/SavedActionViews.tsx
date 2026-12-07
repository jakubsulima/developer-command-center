import { t } from "../i18n/language";
import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useStore } from "../app/useStore";
import { savedActionFilters, savedActionParams, type SavedActionView } from "../domain/savedActionViews";
import { Button } from "./ui";
import { useActionFeedback } from "./action-feedback-context";
export function SavedActionViews({ params, onApply }: { params: URLSearchParams; onApply: (params: URLSearchParams) => void }) {
  const { state, saveActionView, deleteActionView, reload } = useStore();
  const { notifyUndo } = useActionFeedback();
  const [editing, setEditing] = useState<SavedActionView | "new">();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const headingId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const editorTrigger = useRef<HTMLButtonElement>(null);
  const views = [...state.savedActionViews ?? []].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : t("Nie udało się zmienić widoku.")); } finally { setBusy(false); }
  };
  const open = (view: SavedActionView | "new", trigger: HTMLButtonElement) => {
    editorTrigger.current = trigger;
    setEditing(view);
    setName(view === "new" ? "" : view.name);
    setError("");
  };
  const closeEditor = () => {
    setEditing(undefined);
    setError("");
    requestAnimationFrame(() => editorTrigger.current?.focus({ preventScroll: true }));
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

  const editorLabel = editing === "new" ? t("Zapisz widok Działań") : t("Zmień nazwę widoku");
  return <section className="saved-action-views" aria-labelledby={headingId}>
    <div className="saved-action-views-heading">
      <h3 id={headingId}>{t("Moje widoki")}</h3>
      <span>{views.length}/5</span>
    </div>
    {views.map((view) => {
      const missing = Boolean(view.filters.projectId && !state.areas.some((area) => area.id === view.filters.projectId && area.visibility === "active") || view.filters.goalId && !state.goals.some((goal) => goal.id === view.filters.goalId && goal.visibility === "active"));
      const renameLabel = t("Zmień nazwę widoku {0}", view.name);
      const removeLabel = t("Usuń widok {0}", view.name);
      return <div className="saved-action-view" key={view.id}>
        <Button className="saved-action-view-name" variant="ghost" disabled={busy} onClick={() => onApply(savedActionParams(view.filters))}>{view.name}</Button>
        <Button variant="ghost" size="icon" disabled={busy} aria-label={renameLabel} title={renameLabel} onClick={(event) => open(view, event.currentTarget)}><Pencil aria-hidden="true" /></Button>
        <Button variant="ghost" size="icon" disabled={busy} aria-label={removeLabel} title={removeLabel} onClick={() => void run(async () => {
          await deleteActionView(view.id, view.version);
          notifyUndo({ message: t("Usunięto widok."), undo: () => saveActionView(view, 0) });
        })}><Trash2 aria-hidden="true" /></Button>
        {missing ? <small>{t("Nieaktualny filtr — wybierz dostępny Projekt lub Grupa działań i zapisz nowy widok.")}</small> : null}
      </div>;
    })}
    <Button className="saved-action-view-save" disabled={busy || views.length >= 5} onClick={(event) => open("new", event.currentTarget)}>{t("Zapisz obecny widok")}</Button>
    {error && !editing ? <p role="alert">{error} <Button variant="ghost" onClick={() => void reload()}>{t("Odśwież listę")}</Button></p> : null}
    {editing ? <form className="saved-action-view-editor" aria-label={editorLabel} onSubmit={submitView} onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (!busy) closeEditor();
    }}>
      <label className="actions-filter-field">
        <span>{t("Nazwa widoku")}</span>
        <input ref={inputRef} value={name} onChange={(event) => setName(event.target.value)} disabled={busy} required maxLength={60} />
      </label>
      <p>{t("Filtr „Na dziś” zawsze dotyczy bieżącego dnia.")}</p>
      {error ? <p role="alert">{error}</p> : null}
      <div className="button-row">
        <Button type="button" variant="ghost" disabled={busy} onClick={closeEditor}>{t("Anuluj")}</Button>
        <Button type="submit" variant="primary" loading={busy}>{t("Zapisz")}</Button>
      </div>
    </form> : null}
  </section>;
}
