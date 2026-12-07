import type { ActionPriority, GoalAction } from "./types";

export function isActionPriority(value: unknown): value is ActionPriority {
  return value === "normal" || value === "high";
}

export function withActionPriority(action: GoalAction): GoalAction {
  return isActionPriority(action.priority) ? action : { ...action, priority: "normal" };
}

export function compareActionPriority(left: GoalAction, right: GoalAction) {
  return Number(right.priority === "high") - Number(left.priority === "high");
}
