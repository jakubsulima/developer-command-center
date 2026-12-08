import { t } from "../i18n/language";
import type { AIGoalReview, AIGoalReviewRecommendation, AIGoalStatus, AIReviewHorizon } from "./aiGoalReview";
import type { Goal, GoalAction } from "./types";

export const aiReviewHorizonLabels: Record<AIReviewHorizon, string> = {
  now: "teraz",
  this_week: t("w tym tygodniu"),
  later: t("później")
};

export const aiGoalStatusLabels: Record<AIGoalStatus, string> = {
  on_track: t("na dobrej drodze"),
  attention: t("wymaga uwagi"),
  stuck: t("zablokowany"),
  insufficient_data: t("ocena niepewna")
};

export function aiGoalReviewErrorCopy(code?: string) {
  if (code === "AI_NOT_CONFIGURED") return t("Przegląd AI nie jest jeszcze skonfigurowany. Podsumowanie systemowe pozostaje dostępne.");
  if (code === "AI_RATE_LIMITED") return t("Limit analiz został osiągnięty. Spróbuj ponownie później.");
  if (code === "AI_GENERATION_IN_PROGRESS") return t("Analiza jest już przygotowywana. Za chwilę sprawdź jej status ponownie.");
  if (code === "AI_BUDGET_EXCEEDED") return t("Wyczerpano budżet AI dla tej przestrzeni pracy. Poprzedni wynik pozostaje dostępny.");
  if (code === "NO_ACTIVE_GOALS") return t("Dodaj aktywną grupę, aby uruchomić analizę.");
  if (code === "CONTEXT_TOO_LARGE") return t("Zakres jest zbyt duży do pojedynczej analizy. Żadna grupa nie została pominięty po cichu.");
  return t("Nie udało się odświeżyć analizy. Poprzedni wynik i podsumowanie systemowe nadal są dostępne.");
}

export function aiGoalReviewFreshnessCopy(freshness: import("./aiGoalReview").AIGoalReviewFreshness) {
  switch (freshness) {
    case "none": return t("Brak zapisanej analizy.");
    case "current": return t("Dane odpowiadają tej analizie.");
    case "source_changed": return t("Dane grup działań zmieniły się od tej analizy.");
    case "expired": return t("Minął maksymalny czas ponownego użycia wyniku.");
    case "configuration_changed": return t("Zakres lub konfiguracja analizy zmieniły się od jej utworzenia.");
    case "unknown": return t("Nie udało się potwierdzić aktualności tej analizy.");
  }
}

export function aiSignalLabel(key: string) {
  if (key.includes(":missing-next-action")) return t("brak następnego Działania");
  if (key.includes(":missing-criteria")) return t("brak kryteriów sukcesu");
  if (key.includes(":blocked:")) return t("{0} blokady", key.split(":").at(-1));
  if (key.includes(":overdue-actions:")) return t("{0} zaległe Działania", key.split(":").at(-1));
  if (key.endsWith(":overdue-goal")) return t("przekroczony termin grupy");
  if (key.endsWith(":due-soon")) return t("bliski termin");
  if (key.includes(":inactive:")) return t("brak aktywności od {0} dni", key.split(":").at(-1));
  if (key.includes(":too-many-open-actions:")) return t("{0} otwartych Działań", key.split(":").at(-1));
  return t("sygnał z danych przestrzeni pracy");
}

export function selectPrimaryAIRecommendation(recommendations: AIGoalReviewRecommendation[]) {
  return recommendations.find((item) => item.horizon === "now")
    ?? recommendations.find((item) => item.horizon === "this_week")
    ?? recommendations[0];
}

export type AIStartGuidanceCTA =
  | { kind: "draft"; draft: NonNullable<AIGoalReviewRecommendation["draftAction"]> }
  | { kind: "action"; action: GoalAction; to: string }
  | { kind: "goal"; goal: Goal; to: string }
  | { kind: "none" };

export interface AIStartGuidanceSelection {
  recommendation?: AIGoalReviewRecommendation;
  cta: AIStartGuidanceCTA;
  signalLabels: string[];
}

const actionIsAvailable = (action: GoalAction) => !action.archivedAt && !action.trashedAt && !action.archivedContext && !["completed", "cancelled", "skipped"].includes(action.status);
const goalIsAvailable = (goal: Goal) => goal.status === "active" && goal.visibility === "active";

export function selectAIStartGuidance(review: AIGoalReview, goals: Goal[], actions: GoalAction[]): AIStartGuidanceSelection {
  const recommendation = selectPrimaryAIRecommendation(review.review.recommendations);
  if (!recommendation) return { cta: { kind: "none" }, signalLabels: [] };

  const activeDraftGoal = recommendation.draftAction
    ? goals.find((goal) => goal.id === recommendation.draftAction?.goalId && goalIsAvailable(goal))
    : undefined;
  const action = recommendation.actionIds
    .map((id) => actions.find((candidate) => candidate.id === id))
    .find((candidate): candidate is GoalAction => Boolean(candidate && actionIsAvailable(candidate)));
  const goal = recommendation.goalIds
    .map((id) => goals.find((candidate) => candidate.id === id))
    .find((candidate): candidate is Goal => Boolean(candidate && goalIsAvailable(candidate)));

  const cta: AIStartGuidanceCTA = recommendation.draftAction && activeDraftGoal
    ? { kind: "draft", draft: recommendation.draftAction }
    : action
      ? { kind: "action", action, to: `/actions/${encodeURIComponent(action.id)}` }
      : goal
        ? { kind: "goal", goal, to: `/goals/${encodeURIComponent(goal.id)}` }
        : { kind: "none" };

  return {
    recommendation,
    cta,
    signalLabels: recommendation.signalKeys.slice(0, 3).map(aiSignalLabel)
  };
}

export function shortenAIStartSummary(summary: string, maxLength = 280) {
  if (summary.length <= maxLength) return { visible: summary, full: summary, truncated: false };
  const candidate = summary.slice(0, Math.max(0, maxLength - 1));
  const boundary = candidate.lastIndexOf(" ");
  const visible = `${candidate.slice(0, boundary > maxLength * 0.65 ? boundary : candidate.length).trimEnd()}…`;
  return { visible, full: summary, truncated: true };
}
