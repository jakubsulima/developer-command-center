import { t } from "../i18n/language";
import type { AppState, GoalAction } from "./types";
import { isActiveAction, isActionInTodayProjection, localDateForTimeZone } from "./activity";
import { actionStatusLabels } from "./labels";
import { isWaitingAction } from "./blockerReview";

export const actionListViews = ["open", "ready", "in_progress", "testing", "blocked", "waiting", "completed", "cancelled", "skipped", "today", "overdue", "unscheduled"] as const;
export type ActionListView = typeof actionListViews[number];

export interface ActionListFilter {
  priority?: "high";
  view: ActionListView;
  schedule?: "today" | "overdue" | "unscheduled";
  projectId?: string;
  goalId?: string;
  today?: string;
}

export const actionListViewLabels: Record<ActionListView, string> = {
  open: t("Otwarte"),
  ...actionStatusLabels,
  today: t("Na dziś"),
  overdue: t("Zaległe"),
  unscheduled: t("Bez terminu"),
  waiting: t("Oczekujące"),
};

export const actionListViewValues = actionListViews;

export function isActionListView(value: string | null | undefined): value is ActionListView {
  return Boolean(value && actionListViews.includes(value as ActionListView));
}

export function actionListFilterFromState(state: AppState, filter: ActionListFilter) {
  return { ...filter, today: filter.today ?? localDateForTimeZone(new Date(), state.workspaceTimezone) };
}

export function isActionVisibleInList(state: AppState, action: GoalAction) {
  return isActiveAction(action) && hasActiveActionContext(state, action);
}

export function hasActiveActionContext(state: AppState, action: GoalAction) {
  const goal = action.goalId ? state.goals.find((candidate) => candidate.id === action.goalId) : undefined;
  const actionProject = action.areaId ? state.areas.find((candidate) => candidate.id === action.areaId) : undefined;
  const goalProject = goal?.areaId ? state.areas.find((candidate) => candidate.id === goal.areaId) : undefined;
  return !action.archivedContext
    && (!action.goalId || Boolean(goal && goal.visibility === "active"))
    && (!action.areaId || Boolean(actionProject && actionProject.visibility === "active"))
    && (!goal?.areaId || Boolean(goalProject && goalProject.visibility === "active"));
}

export function actionBelongsToProject(state: AppState, action: GoalAction, projectId: string) {
  const goal = action.goalId ? state.goals.find((candidate) => candidate.id === action.goalId) : undefined;
  return action.areaId === projectId || goal?.areaId === projectId;
}

export function matchesActionListFilter(state: AppState, action: GoalAction, filter: ActionListFilter) {
  if (!isActionVisibleInList(state, action)) return false;
  if (filter.priority && action.priority !== filter.priority) return false;
  if (filter.goalId && action.goalId !== filter.goalId) return false;
  if (filter.projectId && !actionBelongsToProject(state, action, filter.projectId)) return false;
  const today = filter.today ?? localDateForTimeZone(new Date(), state.workspaceTimezone);
  if (filter.schedule === "today" && !isActionInTodayProjection(action, today)) return false;
  if (filter.schedule === "overdue" && !(action.scheduledFor && action.scheduledFor < today)) return false;
  if (filter.schedule === "unscheduled" && (action.scheduledFor || action.pinnedToToday)) return false;
  const open = ["ready", "in_progress", "testing", "blocked"].includes(action.status);
  if (filter.view === "completed") return action.status === "completed";
  if (filter.view === "cancelled") return action.status === "cancelled";
  if (filter.view === "skipped") return action.status === "skipped";
  if (filter.view === "ready" || filter.view === "in_progress" || filter.view === "testing" || filter.view === "blocked") return action.status === filter.view;
  if (filter.view === "waiting") return isWaitingAction(action, today);
  if (!open) return false;
  if (filter.view === "today") return isActionInTodayProjection(action, today);
  if (filter.view === "overdue") return Boolean(action.scheduledFor && action.scheduledFor < today);
  if (filter.view === "unscheduled") return !action.scheduledFor && !action.pinnedToToday;
  return true;
}

export const actionScheduleSections = ["overdue", "today", "pinned", "upcoming", "unscheduled"] as const;

export function actionScheduleSection(action: GoalAction, today: string): typeof actionScheduleSections[number] {
  if (!action.scheduledFor) return action.pinnedToToday ? "pinned" : "unscheduled";
  if (action.scheduledFor < today) return "overdue";
  return action.scheduledFor === today ? "today" : "upcoming";
}

export function actionListSortValue(action: GoalAction, { view, schedule, today }: ActionListFilter & { today: string }) {
  if (view === "completed") return action.completedAt ?? action.updatedAt ?? "0000-01-01T00:00:00.000Z";
  if (view === "cancelled") return action.cancelledAt ?? action.updatedAt ?? "0000-01-01T00:00:00.000Z";
  if (view === "skipped") return action.skippedAt ?? action.updatedAt ?? "0000-01-01T00:00:00.000Z";
  const section = view === "open" && schedule !== "today" ? actionScheduleSections.indexOf(actionScheduleSection(action, today)) : 0;
  const date = (view === "waiting" ? action.reviewOn : action.scheduledFor) ?? "9999-12-31";
  return `${section}:${date}:${action.priority === "high" ? 0 : 1}`;
}

export function actionListSortDirection(view: ActionListView): "asc" | "desc" {
  return ["completed", "cancelled", "skipped"].includes(view) ? "desc" : "asc";
}
