import { t } from "../i18n/language";
import { actionGroupType } from "./actionGroups";
import { selectWeeklyMetrics } from "./weeklyMetrics";
import type { AppState } from "./types";
import { isVisibleWorkspaceAction, workspaceWeekBounds } from "./activity";
import { formatCount } from "./labels";

export interface WeeklyReviewSuggestion {
  id: string;
  title: string;
  detail: string;
  to: string;
  primaryAction?: { title: string; to: string; reason?: string };
  count?: number;
  items?: Array<{ id: string; title: string; to: string; label: string }>;
}

export interface WeeklyReviewSummary {
  start: Date;
  end: Date;
  startDate: string;
  endDate: string;
  metricsAvailable: boolean;
  completedActions: number;
  /** Historical compatibility field. Active UI and new reviews do not present Focus as current work. */
  focusMinutes: number;
  knowledgeAdded: number;
  progressUpdates: number;
  generatedSummary: string;
  suggestions: WeeklyReviewSuggestion[];
}

export const isOpenAction = (action: AppState["actions"][number]) => !["completed", "skipped", "cancelled"].includes(action.status);

export function activeGoalsWithoutNextAction(state: AppState) {
  const activeGoals = state.goals.filter((goal) => actionGroupType(goal) === "task" && goal.status === "active" && goal.visibility === "active");
  return activeGoals.filter((goal) => !state.actions.some((action) => action.goalId === goal.id && isVisibleWorkspaceAction(state, action) && action.isNext && ["ready", "in_progress"].includes(action.status)));
}

export function blockedActions(state: AppState) {
  return state.actions.filter((action) => action.status === "blocked" && isVisibleWorkspaceAction(state, action));
}

export function overdueActions(state: AppState, today: string) {
  return state.actions.filter((action) => isOpenAction(action) && isVisibleWorkspaceAction(state, action) && Boolean(action.scheduledFor && action.scheduledFor < today));
}

export function knowledgeQueue(state: AppState) {
  return state.inbox.filter((item) => item.status === "unprocessed");
}

function actionQueueRoute(view: "blocked" | "overdue", actionId?: string) {
  const params = new URLSearchParams({ view });
  if (actionId) params.set("highlight", actionId);
  return `/actions?${params.toString()}`;
}

export function weekBounds(now = new Date(), timeZone = "Europe/Warsaw") {
  const { start, end } = workspaceWeekBounds(now, timeZone);
  return { start, end };
}

export function deriveWeeklyReview(state: AppState, now = new Date(), source: "demo" | "supabase" = "demo"): WeeklyReviewSummary {
  const { start, end, startDate, endDate } = workspaceWeekBounds(now, state.workspaceTimezone);
  const { available: metricsAvailable, activity } = selectWeeklyMetrics(state, now, source);
  const { completedActions, knowledgeAdded, progressUpdates } = activity;
  const focusMinutes = 0;

  const goalsWithoutNextAction = activeGoalsWithoutNextAction(state);
  const blocked = blockedActions(state);
  const unprocessedInbox = knowledgeQueue(state);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: state.workspaceTimezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const overdue = overdueActions(state, today);
  const singleBlocked = blocked.length === 1 ? blocked[0] : undefined;
  const singleOverdue = overdue.length === 1 ? overdue[0] : undefined;

  const suggestions: WeeklyReviewSuggestion[] = [];
  if (blocked.length) suggestions.push({
    id: "blocked",
    title: t("Odblokuj {0}", blocked.length === 1 ? t("jedno Działanie") : formatCount(blocked.length, t("Działanie"), t("Działania"), t("Działań"))),
    detail: t("Najpierw podejmij decyzję albo nazwij osobę, od której zależy dalszy ruch."),
    to: actionQueueRoute("blocked", singleBlocked?.id),
    primaryAction: singleBlocked ? { title: t("Odblokuj: {0}", singleBlocked.title), to: `/actions/${singleBlocked.id}`, reason: singleBlocked.blocker } : undefined,
    count: blocked.length
  });
  if (goalsWithoutNextAction.length) suggestions.push({
    id: "next-actions",
    title: t("Ustal następny krok dla {0}", goalsWithoutNextAction.length === 1 ? t("jednej grupy") : formatCount(goalsWithoutNextAction.length, "grupy", t("grup działań"), t("grup działań"))),
    detail: t("Wybierz zadanie nadrzędne z pełnej listy i dodaj do niego konkretny następny krok."),
    to: goalsWithoutNextAction.length === 1 ? `/goals/${encodeURIComponent(goalsWithoutNextAction[0]!.id)}` : "/review#weekly-groups",
    count: goalsWithoutNextAction.length,
    items: goalsWithoutNextAction.map((goal) => {
      const open = state.actions.filter(action => action.goalId === goal.id && isOpenAction(action) && isVisibleWorkspaceAction(state, action));
      const label = open.some(action => ["ready", "in_progress"].includes(action.status))
        ? t("Wybierz następne") : open.length ? t("Sprawdź stan") : t("Dodaj pierwszy krok");
      return { id: goal.id, title: goal.title, to: `/goals/${encodeURIComponent(goal.id)}`, label };
    })
  });
  if (overdue.length) suggestions.push({
    id: "overdue",
    title: t("Zdecyduj o {0}", overdue.length === 1 ? t("jednym zaległym Działaniu") : formatCount(overdue.length, t("zaległym Działaniu"), t("zaległych Działaniach"), t("zaległych Działaniach"))),
    detail: t("Przełóż, ukończ lub anuluj je, zamiast przenosić cały ciężar na kolejny tydzień."),
    to: actionQueueRoute("overdue", singleOverdue?.id),
    primaryAction: singleOverdue ? { title: t("Zdecyduj o zaległym działaniu: {0}", singleOverdue.title), to: `/actions/${singleOverdue.id}` } : undefined,
    count: overdue.length
  });
  const someday = state.inbox.filter(item => item.status === "someday")
    .sort((a,b) => (a.reviewedAt ?? a.createdAt).localeCompare(b.reviewedAt ?? b.createdAt));
  if (someday.length) suggestions.push({
    id: "someday", title: t("Kiedyś / Może"), detail: t("Wróć do pomysłów, które najdłużej czekają na przegląd."),
    to: "/inbox?status=someday", items: someday.slice(0, 3).map(item => ({
      id: item.id, title: item.content, label: t("Otwórz"), to: "/inbox?status=someday&item=" + item.id
    }))
  });
  if (unprocessedInbox.length) suggestions.push({
    id: "inbox",
    title: t("Przejrzyj {0}", formatCount(unprocessedInbox.length, t("element w Skrzynce"), t("elementy w Skrzynce"), t("elementów w Skrzynce"))),
    detail: t("Zacznij od tych, które mogą zmienić plan lub blokują następny krok."),
    to: "/inbox",
    count: unprocessedInbox.length
  });
  if (!suggestions.length) suggestions.push({
    id: "continue",
    title: t("Utrzymaj obecny kierunek"),
    detail: t("Nie widać pilnych wyjątków. Wybierz jedno najważniejsze Działanie na początek tygodnia."),
    to: "/"
  });

  const delivery = completedActions
    ? t("Ukończono {0}", formatCount(completedActions, t("Działanie"), t("Działania"), t("Działań")))
    : t("Nie odnotowano ukończonych Działań");
  const context = knowledgeAdded || progressUpdates
    ? t("Dodano {0} i {1}.", formatCount(knowledgeAdded, t("element Wiedzy"), t("elementy Wiedzy"), t("elementów Wiedzy")), formatCount(progressUpdates, t("aktualizację postępu"), t("aktualizacje postępu"), t("aktualizacji postępu")))
    : t("Nie dodano nowej Wiedzy ani aktualizacji postępu.");
  const attentionCount = blocked.length + overdue.length + goalsWithoutNextAction.length + unprocessedInbox.length;
  const attentionCategories = suggestions.filter(s => s.id !== "someday").length;
  const attention = attentionCount
    ? t("Wymaga uwagi: {0} w {1}. Kategorie mogą dotyczyć tego samego Działania.", formatCount(attentionCount, t("sygnał"), t("sygnały"), t("sygnałów")), attentionCategories === 1 ? t("jednej kategorii") : t("{0} kategoriach", attentionCategories))
    : t("Nie ma pilnych sygnałów wymagających decyzji.");

  return {
    start,
    end,
    startDate,
    endDate,
    metricsAvailable,
    completedActions,
    focusMinutes,
    knowledgeAdded,
    progressUpdates,
    generatedSummary: `${delivery}. ${context} ${attention}`,
    suggestions
  };
}
