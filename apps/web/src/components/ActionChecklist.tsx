import { t } from "../i18n/language";
import { Plus, ArrowUp } from "lucide-react";
import { Button } from "./ui";
import { useId, useRef, useState } from "react";
import { useStore } from "../app/useStore";
import type { GoalAction } from "../domain/types";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import "./action-checklist.css";

type ChecklistChange = { id: string; completed: boolean };

export function ActionChecklist({ action, busy = false, collapsible = false, inline = false }: {
  action: GoalAction;
  busy?: boolean;
  collapsible?: boolean;
  inline?: boolean;
}) {
  const { updateAction } = useStore();
  const mutation = useKeyedMutation();
  const contentId = useId();
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const adding = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [lastChange, setLastChange] = useState<ChecklistChange>();
  const completeCount = action.checklist.filter((entry) => entry.completed).length;
  const readOnly = Boolean(action.archivedAt || action.archivedContext) || ["completed", "cancelled", "skipped"].includes(action.status);
  const disabled = busy || readOnly || mutation.isBusy(action.id);
  const error = mutation.error(action.id);

  if (!action.checklist.length && (!inline || readOnly)) return null;

  const addItem = async () => {
    if (!title.trim() || disabled || adding.current) return;
    adding.current = true;
    setLastChange(undefined);
    const entry = { id: crypto.randomUUID(), title: title.trim(), completed: false };
    const saved = await mutation.run(action.id, () => updateAction(action.id, {
      checklist: [...action.checklist, entry]
    }, action.version));
    adding.current = false;
    if (saved) setTitle("");
    if (document.activeElement === document.body) input.current?.focus({ preventScroll: true });
  };

  const changeItem = (change: ChecklistChange) => {
    if (disabled) return;
    setLastChange(change);
    void mutation.run(action.id, async () => {
      const item = action.checklist.find((entry) => entry.id === change.id);
      if (!item || item.completed === change.completed) return;
      const checklist = action.checklist.map((entry) => entry.id === change.id ? { ...entry, completed: change.completed } : entry);
      await updateAction(action.id, { checklist }, action.version);
    });
  };

  return <div className="action-checklist">
    {inline && action.checklist.length > 0 && <div className="steps-meter">
      <progress aria-label={t("Postęp kroków")} value={completeCount} max={action.checklist.length} />
      <span>{completeCount} {t("z")} {action.checklist.length} {t("ukończonych")}</span>
    </div>}
    {!inline && (collapsible
      ? <button type="button" className="action-checklist-toggle" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded((current) => !current)}>{t("Checklista")}{" "}{completeCount}/{action.checklist.length}</button>
      : <p className="action-checklist-progress">{completeCount} {t("z")}{" "}{action.checklist.length} {t("ukończonych")}</p>)}
    <div id={contentId} hidden={collapsible && !expanded}>
      <ul className="action-checklist-entries">
        {action.checklist.map((entry) => <li key={entry.id}>
          <label><input type="checkbox" checked={entry.completed} disabled={disabled} onChange={(event) => changeItem({ id: entry.id, completed: event.target.checked })} /><span>{entry.title}</span></label>
        </li>)}
      </ul>
      {inline && !readOnly && <form className="step-entry" onSubmit={event => { event.preventDefault(); void addItem(); }}>
        <Plus aria-hidden="true" />
        <input ref={input} aria-label={t("Dodaj krok")} placeholder={t("Dodaj krok")} value={title} readOnly={disabled}
          onChange={event => setTitle(event.target.value)} />
        {title.trim() && <Button type="submit" variant="ghost" aria-label={t("Zapisz krok")} disabled={disabled}><ArrowUp /></Button>}
      </form>}
      {error && !lastChange && <p role="alert" className="inline-mutation-error">{error}</p>}
      {error && lastChange ? <p className="inline-mutation-error" role="alert">{error} <button type="button" disabled={disabled} onClick={() => changeItem(lastChange)}>{t("Spróbuj ponownie")}</button></p> : null}
    </div>
  </div>;
}
