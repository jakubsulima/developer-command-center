import { t } from "../i18n/language";
import type { ActionGroupType, AppState, Goal, GoalAction } from "./types";

export const actionGroupTypeLabels: Record<ActionGroupType, string> = {
  category: t("Kategoria"), task: t("Zadanie nadrzędne")
};

export function actionGroupType(group: Pick<Goal, "groupType">): ActionGroupType {
  return group.groupType ?? "task";
}

export function categoryConversionBlocker(state: AppState, group: Goal): string | undefined {
  if (group.status !== "active" || group.visibility !== "active") return t("Kategorią może zostać tylko aktywne zadanie.");
  if (group.targetDate) return t("Najpierw usuń datę docelową zadania.");
  if (state.goalCriteria.some((item) => item.goalId === group.id)) return t("Zadanie ma kryteria sukcesu. Zachowaj je jako zadanie nadrzędne.");
  if (state.progressEntries.some((item) => item.goalId === group.id && ["result", "evidence"].includes(item.kind))
    || state.knowledgeLinks.some((link) => link.meaning === "result" && (link.goalId === group.id || state.actions.some((action) => action.id === link.actionId && action.goalId === group.id)))) {
    return t("Zadanie ma historię rezultatów. Zachowaj je jako zadanie nadrzędne.");
  }
  return undefined;
}

export function actionProjectId(state: Pick<AppState, "goals">, action: GoalAction) {
  return action.areaId ?? state.goals.find((group) => group.id === action.goalId)?.areaId;
}

export function actionGroupAssignment(state: Pick<AppState, "goals">, action: GoalAction, areaId: string, goalId: string) {
  if (areaId === (actionProjectId(state, action) ?? "") && goalId === (action.goalId ?? "")) return {};
  return { areaId: areaId || null, goalId: goalId || null };
}
