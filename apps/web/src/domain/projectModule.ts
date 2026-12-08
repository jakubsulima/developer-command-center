import { locale, t } from "../i18n/language";
import { compareRecommendedActions, blockerTiming } from "./actionRecommendation";
import type { AppState, GoalAction, Project } from "./types";
import { isActionInTodayProjection, isVisibleWorkspaceAction, localDateForTimeZone } from "./activity";
import { isActiveAction } from "./activity";
import { isOpenAction } from "./weeklyReview";
import { actionStatusLabels } from "./labels";
import { normalizeProjectPreset, projectPresets } from "./projectPresets";

export type ProjectSignalKind = "blocked" | "overdue" | "today" | "next" | "available" | "testing" | "scheduled" | "empty";

export interface ProjectSignalCounts {
  currentGoals: number;
  openActions: number;
  blockedActions: number;
  overdueActions: number;
  todayActions: number;
}

export interface ProjectSignal {
  kind: ProjectSignalKind;
  actionId?: string;
  title: string;
  description: string;
  label: string;
  statusLabel?: string;
  scheduledFor?: string;
  counts: ProjectSignalCounts;
}

function formatSignalDate(value: string) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${value}T12:00:00.000Z`));
}

function compareActions(left: GoalAction, right: GoalAction) {
  const leftDate = left.scheduledFor ?? "9999-12-31";
  const rightDate = right.scheduledFor ?? "9999-12-31";
  if (leftDate !== rightDate) return leftDate < rightDate ? -1 : 1;
  if (left.position !== right.position) return left.position - right.position;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function statusDescription(action: GoalAction) {
  return action.status === "testing" ? t("Do sprawdzenia") : actionStatusLabels[action.status];
}

/**
 * Projects one stable, current signal for a Project from the shared workspace state.
 * The optional clock keeps selection deterministic in views and tests.
 */
export function projectSignal(state: AppState, projectId: string, now = new Date(), priorityGoalIds: readonly string[] = []): ProjectSignal | undefined {
  const project = state.areas.find((area) => area.id === projectId && area.visibility === "active");
  if (!project) return undefined;

  const today = localDateForTimeZone(now, state.workspaceTimezone);
  const currentGoals = state.goals.filter((goal) =>
    goal.areaId === projectId && goal.visibility === "active" && !["achieved", "abandoned"].includes(goal.status)
  );
  const currentGoalIds = new Set(currentGoals.map((goal) => goal.id));
  const actions = [...new Map(state.actions
    .filter((action) => action.areaId === projectId || Boolean(action.goalId && currentGoalIds.has(action.goalId)))
    .filter((action) => isOpenAction(action) && isVisibleWorkspaceAction(state, action))
    .map((action) => [action.id, action])).values()]
    .sort(compareActions);

  const overdueActions = actions.filter((action) => action.status !== "blocked" && Boolean(action.scheduledFor && action.scheduledFor < today));
  const todayActions = actions.filter((action) => action.status !== "blocked" && isActionInTodayProjection(action, today)).sort((a,b) => compareRecommendedActions(a,b,priorityGoalIds));
  const blockedActions = actions.filter((action) => action.status === "blocked");
  const counts: ProjectSignalCounts = {
    currentGoals: currentGoals.length,
    openActions: actions.length,
    blockedActions: blockedActions.length,
    overdueActions: overdueActions.length,
    todayActions: todayActions.length
  };
  const signal = (kind: ProjectSignalKind, action: GoalAction | undefined, label: string, description: string): ProjectSignal => {
    const goalTitle = action?.goalId ? currentGoals.find((goal) => goal.id === action.goalId)?.title : undefined;
    return {
      kind,
      actionId: action?.id,
      title: action?.title ?? (currentGoals.length ? t("Dodaj następne Działanie") : t("Utwórz pierwszą grupę działań")),
      description: goalTitle ? t("{0} Grupa: {1}.", description, goalTitle) : description,
      label,
      statusLabel: action ? statusDescription(action) : undefined,
      scheduledFor: action?.scheduledFor,
      counts
    };
  };

  const blocked = blockedActions.filter((action) => blockerTiming(action, today) === "due").sort((a, b) => a.reviewOn!.localeCompare(b.reviewOn!))[0];
  if (blocked) {
    const reason = blocked.blocker?.trim() || t("To Działanie czeka na odblokowanie.");
    const review = blocked.reviewOn ? t(" Wróć do niego {0}.", formatSignalDate(blocked.reviewOn)) : "";
    return signal("blocked", blocked, t("Do odblokowania"), `${reason}${review}`);
  }

  const overdue = overdueActions[0];
  if (overdue) return signal("overdue", overdue, t("Wymaga decyzji"), t("{0} · termin minął {1}.", statusDescription(overdue), formatSignalDate(overdue.scheduledFor!)));

  const todayAction = todayActions[0];
  if (todayAction) {
    const stateLabel = todayAction.status === "testing" ? t("Do sprawdzenia") : statusDescription(todayAction);
    return signal("today", todayAction, t("Na dziś"), `${stateLabel}${todayAction.scheduledFor ? t(" · termin: {0}.", formatSignalDate(todayAction.scheduledFor)) : t(" · przypięte na dziś.")}`);
  }

  const next = [...actions].sort((a,b) => compareRecommendedActions(a,b,priorityGoalIds)).find((action) => action.isNext && ["ready", "in_progress"].includes(action.status) && (!action.scheduledFor || action.scheduledFor <= today));
  if (next) {
    const timing = next.scheduledFor && next.scheduledFor > today ? t(" · zaplanowane na {0}.", formatSignalDate(next.scheduledFor)) : ".";
    return signal("next", next, t("Następny krok"), `${statusDescription(next)}${timing}`);
  }

  const available = actions.find((action) => ["ready", "in_progress"].includes(action.status) && !action.scheduledFor);
  if (available) return signal("available", available, t("Możesz zrobić teraz"), t("{0} · bez wyznaczonego terminu.", statusDescription(available)));

  const testing = actions.find((action) => action.status === "testing" && (!action.scheduledFor || action.scheduledFor <= today));
  if (testing) {
    const timing = testing.scheduledFor ? t(" · termin: {0}.", formatSignalDate(testing.scheduledFor)) : ".";
    return signal("testing", testing, t("Do sprawdzenia"), `${statusDescription(testing)}${timing}`);
  }

  const undatedBlocked = blockedActions.find((action) => blockerTiming(action, today) === "undated");
  if (undatedBlocked) return signal("blocked", undatedBlocked, t("Ustal termin powrotu"), undatedBlocked.blocker ?? t("Ustal, kiedy wrócić do blokady."));

  const scheduled = actions.find((action) => action.status !== "blocked" && Boolean(action.scheduledFor && action.scheduledFor > today));
  if (scheduled) return signal("scheduled", scheduled, t("Najbliższy termin {0}", formatSignalDate(scheduled.scheduledFor!)), t("{0} · zaplanowane na {1}.", statusDescription(scheduled), formatSignalDate(scheduled.scheduledFor!)));

  const futureBlocked = blockedActions.filter((action) => blockerTiming(action, today) === "future").sort((a, b) => a.reviewOn!.localeCompare(b.reviewOn!))[0];
  if (futureBlocked) return signal("scheduled", futureBlocked, t("Powrót {0}", formatSignalDate(futureBlocked.reviewOn!)), futureBlocked.blocker ?? t("Blokada została odłożona."));

  if (normalizeProjectPreset(project.preset) === "reading") {
    const emptyState = projectPresets.reading.emptyState;
    return {
      kind: "empty",
      title: emptyState.title,
      description: emptyState.description,
      label: t("Bez zaplanowanej pracy"),
      counts
    };
  }

  const emptyState = projectPresets.standard.emptyState;
  return signal("empty", undefined, currentGoals.length ? t("Brak następnego kroku") : t("Brak pierwszej grupy"), currentGoals.length
    ? t("Masz {0} {1}, ale żadna nie ma otwartego Działania.", currentGoals.length, currentGoals.length === 1 ? t("bieżącą grupę działań") : t("bieżące grupy działań"))
    : emptyState.description);
}

function activeRelatedActions(state: AppState, projectId: string) {
  const goals = state.goals.filter((goal) => goal.areaId === projectId);
  const goalIds = new Set(goals.map((goal) => goal.id));
  return state.actions.filter((action) => isActiveAction(action) && (action.areaId === projectId || (action.goalId !== undefined && goalIds.has(action.goalId))));
}

function activeRelatedRecurringActions(state: AppState, projectId: string) {
  const goals = new Set(state.goals.filter((goal) => goal.areaId === projectId).map((goal) => goal.id));
  return state.recurringActionTemplates.filter((template) => template.areaId === projectId || (template.goalId !== undefined && goals.has(template.goalId)));
}

function relatedKnowledge(state: AppState, projectId: string) {
  const knowledgeIds = projectKnowledgeIds(state, projectId);
  return state.knowledge
    .filter((item) => knowledgeIds.has(item.id))
    .sort((left, right) => (right.updatedAt ?? right.createdAt ?? "").localeCompare(left.updatedAt ?? left.createdAt ?? "") || left.id.localeCompare(right.id));
}

/** Builds the active Project projection from the single current Project source: areas. */
export function projectProjection(state: AppState, projectId: string): Project | undefined {
  const area = state.areas.find((candidate) => candidate.id === projectId);
  if (!area) return undefined;
  const goals = state.goals.filter((goal) => goal.areaId === projectId);
  const actions = activeRelatedActions(state, projectId);
  const recurringActionTemplates = activeRelatedRecurringActions(state, projectId);
  return {
    ...area,
    goals,
    actions,
    recurringActionTemplates,
    knowledge: relatedKnowledge(state, projectId)
  };
}

/** Returns current Project contexts in stable name/id order; historical records are excluded. */
export function projectProjections(state: AppState, visibility?: Project["visibility"]) {
  return state.areas
    .filter((area) => visibility === undefined || area.visibility === visibility)
    .map((area) => projectProjection(state, area.id))
    .filter((project): project is Project => project !== undefined)
    .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
}

export function projectKnowledgeIds(state: AppState, projectId: string) {
  const goals = new Set(state.goals.filter((goal) => goal.areaId === projectId).map((goal) => goal.id));
  const actions = new Set(state.actions.filter((action) => action.areaId === projectId || Boolean(action.goalId && goals.has(action.goalId))).map((action) => action.id));
  const recurring = new Set(state.recurringActionTemplates.filter((template) => template.areaId === projectId || Boolean(template.goalId && goals.has(template.goalId))).map((template) => template.id));
  const contextualKnowledgeIds = new Set(state.knowledgeLinks
    .filter((link) => link.areaId === projectId || Boolean(link.goalId && goals.has(link.goalId)) || Boolean(link.actionId && actions.has(link.actionId)) || Boolean(link.recurringTemplateId && recurring.has(link.recurringTemplateId)))
    .map((link) => link.knowledgeItemId));
  const knowledgeIds = new Set(contextualKnowledgeIds);
  // A source note carries the Project context to its referenced material once;
  // the material itself does not recursively propagate other contexts.
  for (const link of state.knowledgeLinks) {
    if (link.meaning === "source" && link.targetKnowledgeItemId && contextualKnowledgeIds.has(link.knowledgeItemId)) {
      knowledgeIds.add(link.targetKnowledgeItemId);
    }
  }
  return knowledgeIds;
}
