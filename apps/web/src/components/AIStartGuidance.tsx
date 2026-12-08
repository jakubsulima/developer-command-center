import { locale, t } from "../i18n/language";
import { WeeklyMetricsNotice } from "./WeeklyMetricsNotice";
import { Activity, AlertTriangle, ArrowRight, Bot, CalendarClock, ChevronDown, CircleAlert, Plus, RefreshCw, Sparkles, ThumbsDown, ThumbsUp, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { formatInclusiveDateRange, formatWorkspaceDateRange, isVisibleWorkspaceAction } from "../domain/activity";
import { aiGoalReviewErrorCopy, aiGoalReviewFreshnessCopy, aiGoalStatusLabels, aiReviewHorizonLabels, selectAIStartGuidance, shortenAIStartSummary } from "../domain/aiStartGuidance";
import type { HomeSummary } from "../domain/homeSummary";
import { humanizeEntityReferences } from "../domain/humanizeAIText";
import { formatCount, pluralForm } from "../domain/labels";
import type { GoalAction } from "../domain/types";
import { AIGoalReviewConsentModal, AIGoalReviewDraftModal, type AIGoalReviewDraft } from "./AIGoalReviewShared";
import { useActionFeedback } from "./action-feedback-context";
import { Badge, Button, Panel } from "./ui";

const generatedFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
const terminalErrors = new Set(["AI_NOT_CONFIGURED", "NO_ACTIVE_GOALS"]);

export function AIStartGuidance({ homeSummary, renderUpcomingAction }: { homeSummary: HomeSummary; renderUpcomingAction: (action: GoalAction) => ReactNode }) {
  const { state, mode, aiGoalReview, aiGoalReviewStatus, aiGoalReviewError, aiGoalReviewFreshness, aiGoalReviewCheckedAt, aiGoalReviewReadStatus, aiGoalReviewReadError, refreshLatestGoalReview, requestGoalReview, submitGoalReviewFeedback, createAction } = useStore();
  const { notifySuccess } = useActionFeedback();
  const [searchParams] = useSearchParams();
  const [signalsOpen, setSignalsOpen] = useState(["upcoming", "attention"].includes(searchParams.get("show") ?? ""));
  const [consentOpen, setConsentOpen] = useState(false);
  const [draft, setDraft] = useState<AIGoalReviewDraft>();
  const [draftSaving, setDraftSaving] = useState(false);
  const draftSavingRef = useRef(false);
  const [draftError, setDraftError] = useState("");
  const [ratings, setRatings] = useState<Record<string, "helpful" | "not_helpful">>({});
  const [feedbackError, setFeedbackError] = useState("");
  const requestedSignals = ["upcoming", "attention"].includes(searchParams.get("show") ?? "");
  const showAll = (key: string) => searchParams.get("show") === key;
  const activeGoals = state.goals.filter((goal) => goal.status === "active" && goal.visibility === "active");
  const busy = aiGoalReviewStatus === "loading" || aiGoalReviewStatus === "refreshing";
  const selection = useMemo(() => aiGoalReview
    ? selectAIStartGuidance(aiGoalReview, state.goals, state.actions.filter((action) => isVisibleWorkspaceAction(state, action)))
    : undefined, [aiGoalReview, state]);
  const entityLabels = useMemo<Array<[string, string]>>(() => [
    ...state.goals.map((goal): [string, string] => [goal.id, goal.title]),
    ...state.actions.map((action): [string, string] => [action.id, action.title])
  ].sort(([left], [right]) => right.length - left.length), [state.actions, state.goals]);
  const humanize = (text: string) => humanizeEntityReferences(text, entityLabels);
  const summary = aiGoalReview ? shortenAIStartSummary(humanize(aiGoalReview.review.summary)) : undefined;
  const upcomingItems = showAll("upcoming") ? homeSummary.upcomingActions : homeSummary.upcomingActions.slice(0, 5);
  const attentionItems = showAll("attention") ? homeSummary.attentionSignals : homeSummary.attentionSignals.slice(0, 2);

  useEffect(() => { if (requestedSignals) setSignalsOpen(true); }, [requestedSignals]);

  const begin = () => {
    if (aiGoalReview) void requestGoalReview(false);
    else setConsentOpen(true);
  };
  const confirmConsent = () => {
    setConsentOpen(false);
    void requestGoalReview(false);
  };
  const rate = async (recommendationId: string, rating: "helpful" | "not_helpful") => {
    const previous = ratings[recommendationId];
    setFeedbackError("");
    setRatings((current) => ({ ...current, [recommendationId]: rating }));
    try { await submitGoalReviewFeedback(recommendationId, rating); }
    catch { setRatings((current) => ({ ...current, [recommendationId]: previous })); setFeedbackError(t("Nie udało się zapisać oceny.")); }
  };
  const saveDraft = async () => {
    if (!draft || draftSavingRef.current) return;
    draftSavingRef.current = true;
    setDraftSaving(true);
    setDraftError("");
    try {
      const goal = state.goals.find((candidate) => candidate.id === draft.goalId);
      if (!goal || goal.status !== "active" || goal.visibility !== "active") throw new Error(t("Grupa tej propozycji nie jest już aktywna. Odśwież analizę."));
      await createAction({ goalId: draft.goalId, title: draft.title, detail: draft.detail, pinnedToToday: true });
      notifySuccess(t("Działanie dodane po Twoim zatwierdzeniu."));
      setDraft(undefined);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : t("Nie udało się zapisać Działania."));
    } finally {
      draftSavingRef.current = false;
      setDraftSaving(false);
    }
  };

  const selectedDraft = selection?.cta.kind === "draft" ? selection.cta.draft : undefined;
  const primaryCTA = selectedDraft
    ? <Button className="ai-start-primary-cta" variant="primary" onClick={() => { setDraftError(""); setDraft({ ...selectedDraft }); }}><Plus />{t("Dodaj proponowane Działanie")}</Button>
    : selection?.cta.kind === "action"
      ? <Link className="button button-primary ai-start-primary-cta" to={selection.cta.to}>{t("Otwórz Działanie")}</Link>
      : selection?.cta.kind === "goal"
        ? <Link className="button button-primary ai-start-primary-cta" to={selection.cta.to}>{t("Przejdź do grupy")}</Link>
        : null;

  return <>
    <Panel className="ai-start-guidance" aria-labelledby="ai-start-guidance-title">
      <div className="ai-start-heading">
        <div><span className="eyebrow"><Bot />{t("Kierunek od AI")}{" "}{mode === "demo" ? <Badge tone="neutral">{t("Symulacja")}</Badge> : null}</span><h2 id="ai-start-guidance-title" className="sr-only">{t("Kierunek od AI")}</h2></div>
        {aiGoalReview ? <Button variant="ghost" loading={busy} disabled={busy} onClick={begin}><RefreshCw />{t("Odśwież")}</Button> : null}
      </div>

      {!aiGoalReview && !busy ? <div className="ai-start-empty"><p>{t("AI może podsumować aktywne grupy i wskazać następny krok.")}</p>{activeGoals.length ? <Button variant="primary" onClick={begin}><Sparkles />{t("Przeanalizuj moje grupy działań")}</Button> : <><Button variant="primary" disabled><Sparkles />{t("Przeanalizuj moje grupy działań")}</Button><Link className="section-link" to="/goals?create=true">{t("Utwórz aktywną grupę")}</Link></>}</div> : null}
      {!aiGoalReview && aiGoalReviewReadStatus === "checking" ? <p className="muted-copy" role="status">{t("Sprawdzam zapisaną analizę. Ten odczyt nie uruchamia modelu.")}</p> : null}
      {!aiGoalReview && busy ? <div className="ai-review-loading" role="status"><span className="ai-review-pulse"><Bot /></span><div><strong>{t("Analizuję aktywne grupy…")}</strong><small>{t("Możesz nadal korzystać ze Startu.")}</small></div></div> : null}
      {aiGoalReview && busy ? <div className="ai-start-refreshing" role="status"><RefreshCw className="spin" />{t("Odświeżam analizę…")}</div> : null}
      {aiGoalReviewError ? <div className="ai-review-error" role="alert"><AlertTriangle /><div><strong>{aiGoalReviewErrorCopy(aiGoalReviewError.code)}</strong><small>{aiGoalReviewError.message}</small></div>{aiGoalReviewError.code === "AI_GENERATION_IN_PROGRESS" ? <Button variant="ghost" onClick={() => void refreshLatestGoalReview()}>{t("Sprawdź status")}</Button> : !terminalErrors.has(aiGoalReviewError.code) ? <Button variant="ghost" disabled={busy} onClick={() => void requestGoalReview(false)}>{t("Spróbuj ponownie")}</Button> : null}</div> : null}
      {aiGoalReviewReadError ? <div className="ai-review-error" role="alert"><AlertTriangle /><div><strong>{t("Nie udało się sprawdzić aktualności.")}</strong><small>{aiGoalReviewReadError}</small></div><Button variant="ghost" onClick={() => void refreshLatestGoalReview()}>{t("Ponów odczyt")}</Button></div> : null}

      {aiGoalReview && (aiGoalReview.stale || aiGoalReviewFreshness !== "current") ? <div className="ai-start-stale-summary" role="status"><CalendarClock /><div><strong>{t("Analiza z")}{" "}{new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: state.workspaceTimezone }).format(new Date(aiGoalReview.generatedAt))} {t("jest nieaktualna")}</strong><span>{aiGoalReviewFreshnessCopy(aiGoalReviewFreshness)}</span><Link to="/ai">{t("Zobacz poprzednią analizę")}</Link><details><summary>{t("Szczegóły analizy")}</summary><span>{t("Ostatnie")}{" "}{aiGoalReview.windowDays} {t("dni ·")}{" "}{formatInclusiveDateRange(aiGoalReview.periodStart, aiGoalReview.periodEnd)}{aiGoalReviewCheckedAt ? t(" · sprawdzono {0}", generatedFormatter.format(new Date(aiGoalReviewCheckedAt))) : ""}</span><Link to="/settings">{t("Ustawienia")}</Link></details></div></div> : null}
      {aiGoalReview && !aiGoalReview.stale && aiGoalReviewFreshness === "current" ? <div className="ai-start-result">
        <div className="ai-start-status"><Badge tone={aiGoalReview.review.overallStatus === "on_track" ? "success" : aiGoalReview.review.overallStatus === "stuck" ? "danger" : "warning"}>{aiGoalStatusLabels[aiGoalReview.review.overallStatus]}</Badge><span>{formatCount(aiGoalReview.analyzedGoalIds.length, t("przeanalizowana grupa działań"), t("przeanalizowane grupy działań"), t("przeanalizowanych grup działań"))}</span></div>
        <div className="ai-start-direction"><h3>{humanize(aiGoalReview.review.headline)}</h3>{summary ? <p aria-label={summary.truncated ? summary.full : undefined}>{summary.visible}</p> : null}</div>
        {selection?.recommendation ? <article className="ai-start-recommendation">
          <div className="ai-start-recommendation-heading"><span>{t("Główna rekomendacja")}</span><Badge tone={selection.recommendation.horizon === "now" ? "danger" : "neutral"}>{aiReviewHorizonLabels[selection.recommendation.horizon]}</Badge></div>
          <h3>{humanize(selection.recommendation.title)}</h3>
          <div className="ai-start-next-step"><span><ArrowRight />{t("Następny krok")}</span><strong>{humanize(selection.recommendation.suggestedNextStep)}</strong></div>
          {selection.signalLabels.length ? <div className="ai-start-evidence" aria-label={t("Sygnały z danych")}><Activity />{selection.signalLabels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div> : null}
          <div className="ai-start-actions">{primaryCTA}<Link className="ai-start-full-link" to="/ai">{t("Zobacz pełną analizę")}</Link></div>
          <div className="ai-feedback" role="group" aria-label={t("Oceń zalecenie: {0}", humanize(selection.recommendation.title))}><span>{t("Czy to pomocne?")}</span><button type="button" aria-pressed={ratings[selection.recommendation.id] === "helpful"} aria-label={t("Pomocne")} onClick={() => void rate(selection.recommendation!.id, "helpful")}><ThumbsUp /></button><button type="button" aria-pressed={ratings[selection.recommendation.id] === "not_helpful"} aria-label={t("Niepomocne")} onClick={() => void rate(selection.recommendation!.id, "not_helpful")}><ThumbsDown /></button></div>
          {feedbackError ? <p className="inline-mutation-error" role="alert">{feedbackError}</p> : null}
        </article> : <div className="ai-start-actions"><Link className="ai-start-full-link" to="/ai">{t("Zobacz pełną analizę")}</Link></div>}
        <footer className="muted-copy">{t("Przegląd grup działań · ostatnie")}{" "}{aiGoalReview.windowDays} {t("dni ·")}{" "}{formatInclusiveDateRange(aiGoalReview.periodStart, aiGoalReview.periodEnd)} {t("· wygenerowano")}{" "}{generatedFormatter.format(new Date(aiGoalReview.generatedAt))}{aiGoalReviewCheckedAt ? t(" · sprawdzono {0}", generatedFormatter.format(new Date(aiGoalReviewCheckedAt))) : ""}{aiGoalReview.cached ? t(" · wynik z cache") : ""} · <Link to="/settings">{t("Ustawienia")}</Link></footer>
      </div> : null}

      <section className="start-overview ai-start-signals" aria-label={t("Sygnały i dalszy plan")}>
        <button className="start-overview-toggle" type="button" aria-expanded={signalsOpen} aria-controls="ai-start-signals-content" onClick={() => setSignalsOpen((current) => !current)}>
          <span><strong>{t("Sygnały i dalszy plan")}</strong><small>{formatCount(homeSummary.upcomingActions.length, t("nadchodzące Działanie"), t("nadchodzące Działania"), t("nadchodzących Działań"))} · {formatCount(homeSummary.attentionCount, t("sprawa wymaga uwagi"), t("sprawy wymagają uwagi"), t("spraw wymaga uwagi"))} · {homeSummary.metricsAvailable ? formatCount(homeSummary.activity.completedActions, t("ukończone Działanie w tygodniu"), t("ukończone Działania w tygodniu"), t("ukończonych Działań w tygodniu")) : t("Metryki tygodnia niedostępne")}</small></span>
          <ChevronDown aria-hidden="true" />
        </button>
        <div className="start-overview-content" id="ai-start-signals-content" hidden={!signalsOpen}>
          <Panel aria-labelledby="start-upcoming-title"><div className="start-section-heading"><div><span className="eyebrow"><CalendarClock />{t("Horyzont")}</span><h3 id="start-upcoming-title">{t("Nadchodzące")}</h3></div><span className="count-chip" aria-label={formatCount(homeSummary.upcomingActions.length, t("nadchodzące Działanie"), t("nadchodzące Działania"), t("nadchodzących Działań"))}>{homeSummary.upcomingActions.length}</span></div>{upcomingItems.length ? <ul className="workspace-list" role="list">{upcomingItems.map(renderUpcomingAction)}</ul> : <p className="muted-copy">{t("Brak zaplanowanych Działań w najbliższych 7 dniach.")}</p>}{homeSummary.upcomingActions.length > 5 ? <Link className="section-link" to="/?show=upcoming">{showAll("upcoming") ? t("Zwiń listę") : t("Zobacz wszystkie")}</Link> : null}</Panel>
          <Panel aria-labelledby="start-activity-title"><div className="start-section-heading"><div><span className="eyebrow"><TrendingUp />{t("Rytm pracy")}</span><h3 id="start-activity-title">{t("Bieżący tydzień")}</h3></div></div><p className="activity-period">{formatWorkspaceDateRange(homeSummary.activity.periodStart, homeSummary.activity.periodEnd)}</p><WeeklyMetricsNotice available={homeSummary.metricsAvailable} /><div className="activity-grid"><div><strong>{homeSummary.metricsAvailable ? homeSummary.activity.completedActions : "—"}</strong><span>{pluralForm(homeSummary.activity.completedActions, t("ukończone Działanie"), t("ukończone Działania"), t("ukończonych Działań"))}</span></div><div><strong>{homeSummary.metricsAvailable ? homeSummary.activity.progressUpdates : "—"}</strong><span>{pluralForm(homeSummary.activity.progressUpdates, t("aktualizacja postępu"), t("aktualizacje postępu"), t("aktualizacji postępu"))}</span></div><div><strong>{homeSummary.metricsAvailable ? homeSummary.activity.knowledgeAdded : "—"}</strong><span>{pluralForm(homeSummary.activity.knowledgeAdded, t("dodany element Wiedzy"), t("dodane elementy Wiedzy"), t("dodanych elementów Wiedzy"))}</span></div></div></Panel>
          <Panel className="start-attention" aria-labelledby="start-attention-title"><div className="start-section-heading"><div><span className="eyebrow"><CircleAlert />{t("Do sprawdzenia")}</span><h3 id="start-attention-title">{t("Wymaga uwagi")}</h3></div><span className="count-chip" aria-label={formatCount(homeSummary.attentionCount, t("sprawa wymaga uwagi"), t("sprawy wymagają uwagi"), t("spraw wymaga uwagi"))}>{homeSummary.attentionCount}</span></div>{attentionItems.length ? <div className="attention-list" id="start-attention-list">{attentionItems.map((signal) => <Link key={signal.id} to={signal.to}><span className={`attention-marker attention-${signal.kind}`} aria-hidden="true" /><span><strong>{signal.title}</strong><small>{signal.detail}</small></span></Link>)}</div> : <p className="muted-copy">{t("Brak blokad, zaległości i decyzji czekających na Ciebie.")}</p>}{homeSummary.attentionCount > 2 ? <Link className="section-link" to={showAll("attention") ? "/" : "/?show=attention"} aria-expanded={showAll("attention")} aria-controls="start-attention-list">{showAll("attention") ? t("Zwiń listę") : t("Zobacz wszystkie")}</Link> : null}</Panel>
        </div>
      </section>
    </Panel>
    <AIGoalReviewConsentModal open={consentOpen} onClose={() => setConsentOpen(false)} onConfirm={confirmConsent} windowDays={state.aiReviewSettings?.windowDays} demo={mode === "demo"} provider={import.meta.env.VITE_AI_REVIEW_PROVIDER_LABEL} />
    <AIGoalReviewDraftModal draft={draft} saving={draftSaving} error={draftError} onChange={setDraft} onClose={() => setDraft(undefined)} onSubmit={saveDraft} />
  </>;
}
