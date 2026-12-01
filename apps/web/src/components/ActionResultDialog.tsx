import { t } from "../i18n/language";
import type { CreationReceipt } from "./creationDraft";
import { useMemo, useRef, useState } from "react";
import { useStore } from "../app/useStore";
import type { GoalAction } from "../domain/types";
import { knowledgeKindLabels } from "../domain/labels";
import { Button } from "./ui";
import { CreationBody, CreationDialog, CreationFooter } from "./CreationForm";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { useCreationReceipt } from "./useCreationReceipt";
import { DraftStatus } from "./DraftStatus";
import { useActionFeedback } from "./action-feedback-context";

export function ActionResultDialog({ action, open, onClose }: { action?: GoalAction; open: boolean; onClose: () => void }) {
  const { state, recordActionResult } = useStore();
  const { notifySuccess } = useActionFeedback();
  const draft = usePersistentDraft("action-result", { title: action ? t("Rezultat: {0}", action.title) : "", detail: "", existingId: "", receipt: undefined as CreationReceipt | undefined }, 250, { targetId: action?.id ?? "none", enabled: open && Boolean(action) });
  const completion = useCreationReceipt(draft.storageKey, { value: draft.value.receipt, save: (receipt) => { draft.setValue((current) => ({ ...current, receipt })); return draft.flush(); } });
  const { title, detail, existingId } = draft.value;
  const setTitle = (title: string) => draft.setValue((value) => ({ ...value, title }));
  const setDetail = (detail: string) => draft.setValue((value) => ({ ...value, detail }));
  const setExistingId = (existingId: string) => draft.setValue((value) => ({ ...value, existingId }));
  const locked = useRef(false);
  const [saving, setSaving] = useState<"new" | "existing">();
  const [error, setError] = useState("");
  const activeArtifacts = useMemo(() => state.knowledge.filter((item) => item.type === "artifact" && !item.archivedAt && !item.trashedAt), [state.knowledge]);

  const canLink = activeArtifacts.some((item) => item.id === existingId);
  const save = async (kind: "new" | "existing") => {
    if (!action || locked.current || completion.receipt) return;
    if (kind === "new" ? !title.trim() : !canLink) return;
    if (!draft.flush()) return;
    const payload = kind === "new" ? { kind: "new" as const, title, detail } : { kind: "existing" as const, knowledgeItemId: existingId };
    locked.current = true;
    setSaving(kind); setError("");
    try {
      await recordActionResult(action.id, payload);
      completion.remember({ id: action.id, url: `/actions/${action.id}`, message: t("Rezultat zapisano.") });
      if (!completion.finish(draft.clear)) { setError(t("Rezultat zapisano. Usuń zapisany szkic.")); return; }
      notifySuccess(t("Dodano rezultat dla „{0}”.", action.title));
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("Nie udało się zapisać rezultatu."));
    } finally { locked.current = false; setSaving(undefined); }
  };

  const close = () => { if (!locked.current && draft.flush()) onClose(); };
  return <CreationDialog open={open && Boolean(action)} closeDisabled={Boolean(saving)} title={t("Dodaj rezultat")} onClose={close}>
    <div className="quick-add">
      <CreationBody>
        <p>{t("Działanie:")}{" "}{action?.title}</p>
        <p className="modal-intro">{action?.status === "completed" ? t("Działanie jest już ukończone.") : t("Status działania pozostanie bez zmian.")}</p>
        <form className="action-result-section" aria-labelledby="create-result-title" onSubmit={(event) => { event.preventDefault(); void save("new"); }}>
          <h3 id="create-result-title">{t("Utwórz rezultat")}</h3>
          <fieldset className="creation-fields" disabled={Boolean(saving || completion.receipt)}>
            <label className="field-label" htmlFor="action-result-title">{t("Tytuł rezultatu")}</label>
            <input id="action-result-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
            <label className="field-label" htmlFor="action-result-detail">{t("Opis")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label>
            <textarea id="action-result-detail" rows={3} value={detail} onChange={(event) => setDetail(event.target.value)} />
            <Button type="submit" variant="primary" loading={saving === "new"} disabled={!title.trim()}>{t("Utwórz")}</Button>
          </fieldset>
        </form>
        <form className="action-result-section" aria-labelledby="link-result-title" onSubmit={(event) => { event.preventDefault(); void save("existing"); }}>
          <h3 id="link-result-title">{t("Połącz istniejący rezultat")}</h3>
          <fieldset className="creation-fields" disabled={Boolean(saving || completion.receipt)}>
            {activeArtifacts.length ? <>
              <label className="field-label" htmlFor="action-existing-result">{t("Aktywny rezultat")}</label>
              <select id="action-existing-result" value={existingId} onChange={(event) => setExistingId(event.target.value)} required>
                <option value="">{t("Wybierz rezultat…")}</option>
                {activeArtifacts.map((item) => <option key={item.id} value={item.id}>{knowledgeKindLabels[item.type]} · {item.title}</option>)}
              </select>
              <Button type="submit" loading={saving === "existing"} disabled={!canLink}>{t("Połącz")}</Button>
            </> : <p className="muted-copy">{t("Brak aktywnych elementów typu Rezultat.")}</p>}
          </fieldset>
        </form>
        <DraftStatus status={draft.status} restored={draft.restored} errorMessage={draft.errorMessage} onRetry={draft.retry} />
        {error && <p className="auth-message error" role="alert">{error}</p>}
      </CreationBody>
      <CreationFooter>
        <Button type="button" disabled={Boolean(saving)} onClick={close}>{t("Anuluj")}</Button>
        {completion.receipt && <Button type="button" onClick={() => { if (completion.finish(draft.clear)) onClose(); }}>{t("Usuń zapisany szkic")}</Button>}
      </CreationFooter>
    </div>
  </CreationDialog>;
}
