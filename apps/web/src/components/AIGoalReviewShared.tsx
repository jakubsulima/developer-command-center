import { locale, t } from "../i18n/language";
import { Bot, Plus, Sparkles } from "lucide-react";
import { useId, type FormEvent } from "react";
import type { AIGoalReviewRecommendation } from "../domain/aiGoalReview";
import { Modal } from "./Modal";
import { Button } from "./ui";

export function AIGoalReviewConsentModal({ open, onClose, onConfirm, windowDays = 28, demo = false, provider }: { open: boolean; onClose: () => void; onConfirm: () => void; windowDays?: number; demo?: boolean; provider?: string }) {
  return <Modal open={open} title={t("Zanim uruchomisz Przegląd AI")} onClose={onClose}><div className="ai-consent">{demo ? <p>{t("Symulacja wykorzysta dane demonstracyjne z ostatnich {0} dni. Obliczenia odbywają się w tej przeglądarce.", windowDays)}</p> : <>
    <p>{t("Do {0} trafią aktywne grupy, ich kryteria, powiązane działania, blokady i aktualizacje postępu z ostatnich {1} dni.", provider ? t("dostawcy AI ({0})", provider) : t("skonfigurowanego dostawcy AI"), windowDays)}</p>
    <p className="muted-copy">{t("Analiza otrzymuje wyłącznie wymienione dane i może proponować kolejne kroki. Decyzja o zapisie należy do Ciebie.")}</p>
  </>}<div className="modal-actions"><Button onClick={onClose}>{t("Anuluj")}</Button><Button variant="primary" onClick={onConfirm}><Sparkles />{t("Rozumiem, uruchom analizę")}</Button></div></div></Modal>;
}

export type AIGoalReviewDraft = NonNullable<AIGoalReviewRecommendation["draftAction"]> & {
  scheduledFor?: string;
  idempotencyKey?: string;
  sourceRecommendationId?: string;
  actionId?: string;
  actionVersion?: number;
};

const planDayFormatter = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function AIGoalReviewDraftModal({ draft, saving, error, onChange, onClose, onSubmit, planDates }: {
  draft?: AIGoalReviewDraft;
  saving: boolean;
  error: string;
  onChange: (draft: AIGoalReviewDraft) => void;
  onClose: () => void;
  onSubmit: () => void | Promise<void>;
  planDates?: string[];
}) {
  const titleId = useId();
  const detailId = useId();
  const retryLocked = Boolean(error && draft?.idempotencyKey);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit();
  };
  return (
    <Modal open={Boolean(draft)} title={planDates ? t("Zatwierdź krok AI w Planie") : t("Sprawdź propozycję Działania")} closeDisabled={saving} onClose={onClose}>
      {draft ? (
        <form className="ai-draft-form" onSubmit={submit}>
          <p className="ai-draft-label"><Bot />{t("Przygotowane przez AI — zapis nastąpi dopiero po Twoim zatwierdzeniu.")}</p>
          <label className="field-label" htmlFor={titleId}>
            {t("Nazwa")}
            <input id={titleId} value={draft.title} readOnly={Boolean(draft.actionId || retryLocked)} onChange={(event) => onChange({ ...draft, title: event.target.value })} required />
          </label>
          <label className="field-label" htmlFor={detailId}>
            {t("Opis")}
            <textarea id={detailId} rows={4} value={draft.detail} readOnly={Boolean(draft.actionId || retryLocked)} onChange={(event) => onChange({ ...draft, detail: event.target.value })} />
          </label>
          {planDates ? (
            <label className="field-label" htmlFor={`${detailId}-day`}>
              {t("Dzień w Planie")}
              <select id={`${detailId}-day`} value={draft.scheduledFor ?? ""} disabled={saving || retryLocked} onChange={(event) => onChange({ ...draft, scheduledFor: event.target.value || undefined })}>
                <option value="">{t("Bez dnia")}</option>
                {planDates.map((date) => <option key={date} value={date}>{planDayFormatter.format(new Date(`${date}T12:00:00Z`))}</option>)}
              </select>
            </label>
          ) : null}
          {error ? <p className="auth-message error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <Button type="button" disabled={saving} onClick={onClose}>{t("Anuluj")}</Button>
            <Button type="submit" variant="primary" loading={saving} disabled={!draft.title.trim()}>
              <Plus />{planDates ? draft.actionId ? t("Zapisz w Planie") : t("Zatwierdź i dodaj do Planu") : t("Zatwierdź i dodaj")}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
