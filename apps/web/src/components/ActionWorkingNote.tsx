import { useEffect, useRef, useState } from "react";
import { Bold, Italic, Pencil, SquarePen } from "lucide-react";
import { useStore } from "../app/useStore";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { actionDescription } from "../domain/actionPresentation";
import { safeHttpUrl } from "../domain/http-url";
import type { GoalAction } from "../domain/types";
import { t } from "../i18n/language";
import { Button } from "./ui";

// Keep the stored description plain text. Render only supported inline tokens.
function NoteText({ text }: { text: string }) {
  return <p className="working-note-text">{text.split(/(https?:\/\/[^\s<>]+|\*\*[^*\n]+\*\*|_[^_\n]+_)/gi).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("_")) return <em key={index}>{part.slice(1, -1)}</em>;
    const url = safeHttpUrl(part.replace(/[.,;!?)]+$/, ""));
    return url ? <span key={index}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a>{part.slice(url.length)}</span> : part;
  })}</p>;
}

export function ActionWorkingNote({ action, readOnly, onSavingChange }: { action: GoalAction; readOnly: boolean; onSavingChange: (saving: boolean) => void }) {
  const { updateAction } = useStore();
  const description = actionDescription(action);
  const draft = usePersistentDraft("action-working-note", description, 200, {
    targetId: action.id, baseVersion: action.version, includeLegacyKey: false, enabled: !readOnly,
    validate: (value): value is string => typeof value === "string"
  });
  const [editing, setEditing] = useState(false);
  const [reviewDraft, setReviewDraft] = useState(draft.restored && draft.value.trim() !== description);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(false);
  const revision = useRef(0);
  const base = useRef(action.detail);
  const conflict = !saving && (draft.dirty || draft.restored) && draft.value.trim() !== description &&
    (base.current !== action.detail || (reviewDraft && draft.baseVersion !== action.version));
  const change = (text: string) => {
    if (!draft.dirty && !draft.restored) base.current = action.detail;
    revision.current++;
    draft.setValue(text);
    setError("");
  };
  const save = async (explicit = false) => {
    if (readOnly || pending.current || (!draft.dirty && !draft.restored) || (!explicit && (conflict || reviewDraft || error))) return;
    const value = draft.value.trim();
    if (value === description) { setReviewDraft(false); draft.clear(description); return; }
    pending.current = true;
    const attempt = revision.current;
    draft.flush();
    setSaving(true);
    onSavingChange(true);
    setError("");
    try {
      await updateAction(action.id, { detail: value }, action.version);
      setReviewDraft(false);
      base.current = value;
      if (revision.current === attempt) draft.clear(editing ? draft.value : value);
    } catch {
      setError(t("Nie udało się zapisać notatki."));
    } finally {
      pending.current = false;
      setSaving(false);
      onSavingChange(false);
    }
  };
  useEffect(() => {
    if (!draft.dirty || saving || reviewDraft || conflict || error || readOnly) return;
    const timer = window.setTimeout(() => void save(), 900);
    return () => window.clearTimeout(timer);
  });
  const format = (marker: string) => {
    const field = input.current;
    if (!field) return;
    const { selectionStart: start, selectionEnd: end, value } = field;
    change(value.slice(0, start) + marker + value.slice(start, end) + marker + value.slice(end));
    field.focus();
    requestAnimationFrame(() => field.setSelectionRange(start + marker.length, end + marker.length));
  };
  if (readOnly) return description ? <NoteText text={description} /> : null;
  const showEditor = editing || (draft.dirty && (!draft.restored || reviewDraft)) || saving || Boolean(error);
  return <section className="working-note" aria-label={t("Notatka robocza")} onBlur={event => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setEditing(false);
    void save();
  }}>
    {showEditor ? <>
      <textarea ref={input} autoFocus={editing} rows={3} value={draft.value} aria-label={t("Notatka robocza")}
        placeholder={t("Dodaj notatkę…")} onFocus={() => setEditing(true)} onChange={event => change(event.target.value)} />
      <div className="working-note-tools">
        <Button variant="ghost" aria-label={t("Pogrubienie")} title={t("Pogrubienie")} onClick={() => format("**")}><Bold /></Button>
        <Button variant="ghost" aria-label={t("Kursywa")} title={t("Kursywa")} onClick={() => format("_")}><Italic /></Button>
        <small role="status">{saving ? t("Zapisywanie…") : revision.current > 0 && !draft.dirty && !error ? t("Zapisano") : ""}</small>
        {!reviewDraft && !conflict && !error && <Button variant="ghost" disabled={saving} onClick={() => { setEditing(false); void save(true); }}>{t("Gotowe")}</Button>}
      </div>
      {(conflict || error || reviewDraft) && <div className="working-note-recovery">
        <p role="alert">{conflict ? t("Opis zmienił się w innym miejscu. Zapisanie zastąpi aktualny opis.") : error || t("Odzyskano szkic notatki.")}</p>
        {conflict && <NoteText text={action.detail} />}
        <Button variant="secondary" disabled={saving} onClick={() => void save(true)}>{conflict ? t("Zastąp opis") : t("Zapisz")}</Button>
        <Button variant="ghost" disabled={saving} onClick={() => { setError(""); setEditing(false); setReviewDraft(false); draft.clear(description); }}>{t("Odrzuć szkic")}</Button>
      </div>}
      {draft.status === "error" && <p role="alert">{draft.errorMessage}</p>}
    </> : description ? <div className="working-note-content">
      <NoteText text={description} />
      <Button variant="ghost" aria-label={t("Edytuj notatkę")} onClick={() => setEditing(true)}><Pencil /></Button>
    </div> : <button type="button" className="working-note-empty" onClick={() => setEditing(true)}><SquarePen aria-hidden="true" />{t("Dodaj notatkę…")}</button>}
  </section>;
}
