import { t } from "../i18n/language";
import { selectWeeklyMetrics } from "./weeklyMetrics";
import { blockerTiming, compareRecommendedActions } from "./actionRecommendation";
import { compareActionPriority } from "./actionPriority";
import type { AppState, Goal, GoalAction, InboxItem } from "./types";
import { isActionInTodayProjection, isVisibleWorkspaceAction, localDateForTimeZone } from "./activity";
import { routeForEntity } from "./routes";
import { activeGoalsWithoutNextAction, blockedActions, isOpenAction, knowledgeQueue, overdueActions } from "./weeklyReview";

export type HomeAttentionKind = "blocked" | "overdue" | "goal_without_next_action" | "knowledge_queue";
export type HomeRecommendationKind = HomeAttentionKind | "today_action" | "next_action" | "calm";

export interface HomeAttentionSignal {
  id: string;
  kind: HomeAttentionKind;
  title: string;
  detail: string;
  to: string;
  actionId?: string;
  goalId?: string;
  inboxItemId?: string;
}

export interface HomeRecommendation {
  kind: HomeRecommendationKind;
  title: string;
  detail: string;
  to: string;
  context?: string;
}

export interface HomeActivitySummary {
  completedActions: number;
  progressUpdates: number;
  knowledgeAdded: number;
  periodStart: string;
  periodEnd: string;
}

export interface HomeSummary {
  today: string;
  isPristineWorkspace: boolean;
  todayActions: GoalAction[];
  overdueActions: GoalAction[];
  upcomingActions: GoalAction[];
  attentionSignals: HomeAttentionSignal[];
  attentionCount: number;
  recommendation: HomeRecommendation;
  activity: HomeActivitySummary;
  metricsAvailable: boolean;
  goalsWithoutNextAction: Goal[];
  knowledgeQueue: InboxItem[];
}

function shiftDate(value: string, amount: number) {
  const result = new Date(`${value}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + amount);
  return result.toISOString().slice(0, 10);
}

function sortByAge(items: GoalAction[]) {
  return [...items].sort((a, b) => {
    const aDate = a.scheduledFor ?? a.createdAt ?? "9999-12-31";
    const bDate = b.scheduledFor ?? b.createdAt ?? "9999-12-31";
    return aDate.localeCompare(bDate) || compareActionPriority(a, b) || a.id.localeCompare(b.id);
  });
}

function sortStartActions(actions: GoalAction[], priorityGoalIds: readonly string[]) {
  const ordered = actions.sort((a, b) => compareRecommendedActions(a, b, priorityGoalIds));
  const groupKey = (action: GoalAction) => `${action.pinnedToToday}:${action.scheduledFor ?? ""}`;
  const buckets = new Map<string, GoalAction[]>();
  for (const action of ordered) {
    const key = groupKey(action);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(action);
    else buckets.set(key, [action]);
  }
  // Keep the existing positions for each date and pin state, including the weekly plan's ordering.
  for (const bucket of buckets.values()) bucket.sort(compareActionPriority).reverse();
  return ordered.map((action) => buckets.get(groupKey(action))!.pop()!);
}

function actionRoute(action: GoalAction) {
  return routeForEntity({ type: "action", id: action.id });
}

function actionQueueRoute(view: "blocked" | "overdue", actionId?: string) {
  const params = new URLSearchParams({ view });
  if (actionId) params.set("highlight", actionId);
  return `/actions?${params.toString()}`;
}

function signalForAction(kind: "blocked" | "overdue", action: GoalAction): HomeAttentionSignal {
  return {
    id: `${kind}-${action.id}`,
    kind,
    title: action.title,
    detail: kind === "blocked" ? action.blocker ?? t("Wymaga decyzji, aby ruszyć dalej.") : t("Zaległe od {0}.", action.scheduledFor),
    to: actionQueueRoute(kind, action.id),
    actionId: action.id,
    goalId: action.goalId
  };
}

function actionContext(action: GoalAction, state: AppState) {
  if (action.goalId) {
    const goal = state.goals.find((candidate) => candidate.id === action.goalId);
    if (goal) return t("Grupa: {0}", goal.title);
  }
  if (action.areaId) {
    const area = state.areas.find((candidate) => candidate.id === action.areaId);
    if (area) return t("Projekt: {0}", area.name);
  }
  return t("Samodzielne Działanie");
}

export function deriveHomeSummary(state: AppState, now = new Date(), source: "demo" | "supabase" = "demo", priorityGoalIds: readonly string[] = []): HomeSummary {
  const today = localDateForTimeZone(now, state.workspaceTimezone);
  const { activity, available: metricsAvailable } = selectWeeklyMetrics(state, now, source);
  const allBlocked = sortByAge(blockedActions(state));
  const blocked = allBlocked.filter((action) => blockerTiming(action, today) === "due").sort((a, b) => a.reviewOn!.localeCompare(b.reviewOn!) || a.id.localeCompare(b.id));
  const undatedBlocked = allBlocked.filter((action) => blockerTiming(action, today) === "undated");
  const overdue = sortByAge(
    overdueActions(state, today).filter((action) => action.status !== "blocked"),
  );
  const goalsWithoutNextAction = [...activeGoalsWithoutNextAction(state)].filter((goal) => !state.actions.some((action) => action.goalId === goal.id && isVisibleWorkspaceAction(state, action) && ((action.status === "blocked" && blockerTiming(action, today) === "future") || (action.isNext && action.scheduledFor && action.scheduledFor > today)))).sort((a, b) => (a.createdAt ?? "9999").localeCompare(b.createdAt ?? "9999") || a.id.localeCompare(b.id));
  const activeGoalIds = new Set(state.goals.filter((goal) => goal.status === "active" && goal.visibility === "active").map((goal) => goal.id));
  const nextActions = sortStartActions(state.actions
    .filter((action) => isOpenAction(action) && isVisibleWorkspaceAction(state, action) && ["ready", "in_progress", "testing"].includes(action.status) && (!action.scheduledFor || action.scheduledFor <= today) && action.isNext && Boolean(action.goalId && activeGoalIds.has(action.goalId))), priorityGoalIds);
  const queue = [...knowledgeQueue(state)].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const todayActions = sortStartActions(state.actions
    .filter((action) => isOpenAction(action) && action.status !== "blocked" && isVisibleWorkspaceAction(state, action) && isActionInTodayProjection(action, today)), priorityGoalIds);
  const upcomingActions = state.actions
    .filter((action) => isOpenAction(action) && isVisibleWorkspaceAction(state, action) && Boolean(action.scheduledFor && action.scheduledFor > today && action.scheduledFor <= shiftDate(today, 7)))
    .sort((a, b) => a.scheduledFor!.localeCompare(b.scheduledFor!) || compareActionPriority(a, b) || a.position - b.position || a.id.localeCompare(b.id));

  const attentionSignals: HomeAttentionSignal[] = [
    ...[...blocked, ...undatedBlocked].map((action) => signalForAction("blocked", action)),
    ...overdue.map((action) => signalForAction("overdue", action)),
    ...goalsWithoutNextAction.map((goal) => ({ id: `goal-${goal.id}`, kind: "goal_without_next_action" as const, title: goal.title, detail: t("Aktywne zadanie nadrzędne nie ma gotowego następnego Działania."), to: `/goals/${encodeURIComponent(goal.id)}`, goalId: goal.id })),
    ...queue.map((item) => ({ id: `knowledge-${item.id}`, kind: "knowledge_queue" as const, title: item.content, detail: t("Element Skrzynki czeka na decyzję."), to: `/knowledge?section=inbox&status=${item.status}&item=${encodeURIComponent(item.id)}`, inboxItemId: item.id }))
  ];

  let recommendation: HomeRecommendation;
  if (blocked[0]) recommendation = { kind: "blocked", title: t("Odblokuj: {0}", blocked[0].title), detail: blocked[0].blocker ?? t("Podejmij decyzję, która pozwoli ruszyć dalej."), to: actionQueueRoute("blocked", blocked[0].id) };
  else if (overdue[0]) recommendation = { kind: "overdue", title: t("Zdecyduj o zaległym Działaniu: {0}", overdue[0].title), detail: t("Ukończ, przełóż albo anuluj — nie przenoś go bez decyzji."), to: actionQueueRoute("overdue", overdue[0].id) };
  else if (todayActions[0]) recommendation = { kind: "today_action", title: t("Zacznij od: {0}", todayActions[0].title), detail: todayActions[0].scheduledFor === today ? t("To najbliższe Działanie zaplanowane na dziś.") : t("To Działanie zostało przez Ciebie przypięte na dziś."), to: actionRoute(todayActions[0]) };
  else if (nextActions[0]) recommendation = { kind: "next_action", title: nextActions[0].title, detail: t("To świadomie wybrane następne Działanie dla aktywnego grupy."), context: actionContext(nextActions[0], state), to: actionRoute(nextActions[0]) };
  else if (undatedBlocked[0]) recommendation = { kind: "blocked", title: t("Ustal, kiedy wrócić do blokady: {0}", undatedBlocked[0].title), detail: undatedBlocked[0].blocker ?? t("Wybierz datę ponownego sprawdzenia."), to: actionQueueRoute("blocked", undatedBlocked[0].id) };
  else if (goalsWithoutNextAction[0]) recommendation = { kind: "goal_without_next_action", title: t("Ustal następny krok: {0}", goalsWithoutNextAction[0].title), detail: t("Aktywne zadanie nadrzędne potrzebuje jednego konkretnego ruchu."), to: `/goals/${encodeURIComponent(goalsWithoutNextAction[0].id)}` };
  else if (queue[0]) recommendation = { kind: "knowledge_queue", title: t("Przejrzyj kolejkę Wiedzy: {0}", queue[0].content), detail: t("Podejmij decyzję, zanim element zacznie obciążać pamięć."), to: `/knowledge?section=inbox&status=${queue[0].status}&item=${encodeURIComponent(queue[0].id)}` };
  else if (allBlocked.length || upcomingActions.length) recommendation = { kind: "calm", title: t("Brak pilnego kroku na dziś"), detail: t("Najbliższy termin: {0}.", [...allBlocked.map((a) => a.reviewOn), ...upcomingActions.map((a) => a.scheduledFor)].filter(Boolean).sort()[0] ?? t("sprawdź listę Działań")), to: "/actions" };
  else recommendation = { kind: "calm", title: t("Wszystko jest pod kontrolą"), detail: t("Nie ma pilnych wyjątków. Wybierz spokojnie kolejny krok."), to: "/?show=today" };

  return {
    today,
    isPristineWorkspace: state.areas.length === 0 && state.goals.length === 0 && state.actions.length === 0 && state.knowledge.length === 0 && state.inbox.length === 0,
    todayActions,
    overdueActions: overdue,
    upcomingActions,
    attentionSignals,
    attentionCount: attentionSignals.length,
    recommendation,
    activity,
    metricsAvailable,
    goalsWithoutNextAction,
    knowledgeQueue: queue
  };
}
