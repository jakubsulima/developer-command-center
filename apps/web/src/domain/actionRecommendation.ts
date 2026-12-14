import { compareActionPriority } from "./actionPriority";
import type { GoalAction } from "./types";

export function blockerTiming(action: GoalAction, today: string): "due" | "future" | "undated" {
  return !action.reviewOn ? "undated" : action.reviewOn <= today ? "due" : "future";
}

// A missing date used to sort by creation time, interleaved with scheduled
// actions. Reorder only equivalent slots so unrelated dates stay in place.
export function prioritizeWithinSlots(ordered: GoalAction[], key: (action: GoalAction) => string) {
  const slots = new Map<string, GoalAction[]>();
  for (const action of ordered) {
    const id = key(action);
    const group = slots.get(id);
    if (group) group.push(action);
    else slots.set(id, [action]);
  }
  for (const group of slots.values()) group.sort(compareActionPriority).reverse();
  return ordered.map(action => slots.get(key(action))!.pop()!);
}

export function sortRecommendedActions(actions: GoalAction[], priorityGoalIds: readonly string[] = []) {
  const planned = (action: GoalAction) => Boolean(action.goalId && priorityGoalIds.includes(action.goalId));
  const ordered = actions.sort((left, right) =>
    Number(right.pinnedToToday) - Number(left.pinnedToToday)
    || Number(planned(right)) - Number(planned(left))
    || (left.scheduledFor ?? left.createdAt ?? "9999").localeCompare(right.scheduledFor ?? right.createdAt ?? "9999")
    || left.position - right.position || left.id.localeCompare(right.id));
  return prioritizeWithinSlots(ordered, action => `${action.pinnedToToday}:${planned(action)}:${action.scheduledFor ?? ""}`);
}
