import { localDateForTimeZone } from "./activity";
import type { AppState, GoalAction, SetActionVisibilityInput } from "./types";

export function actionContextVisibility(state: AppState, action: GoalAction) {
  const group = state.goals.find((item) => item.id === action.goalId);
  const project = state.areas.find((item) => item.id === action.areaId);
  const groupProject = state.areas.find((item) => item.id === group?.areaId);
  const visibility = [group?.visibility, project?.visibility, groupProject?.visibility];
  if (visibility.includes("trashed")) return "trashed";
  if (action.archivedContext || visibility.includes("archived")) return "archived";
  return "active";
}

export function setActionVisibility(state: AppState, input: SetActionVisibilityInput, changedAt: string): AppState {
  const action = state.actions.find((item) => item.id === input.actionId);
  if (!action || action.trashedAt || actionContextVisibility(state, action) === "trashed") throw new Error("action_not_found");
  const events = state.actionVisibilityEvents ?? [];
  const applied = events.find((event) => event.commandId === input.commandId);
  if (applied) {
    if (applied.actionId !== input.actionId || applied.visibility !== input.visibility || applied.expectedVersion !== input.expectedVersion) {
      throw new Error("action_visibility_command_conflict");
    }
    return state;
  }
  if (action.version !== input.expectedVersion) throw new Error("action_version_conflict");
  if (Boolean(action.archivedAt) === (input.visibility === "archived")) throw new Error("action_visibility_unchanged");
  const clearDate = input.visibility === "active" && Boolean(action.scheduledFor
    && action.scheduledFor < localDateForTimeZone(new Date(changedAt), state.workspaceTimezone));
  const updated: GoalAction = {
    ...action,
    archivedAt: input.visibility === "archived" ? changedAt : undefined,
    scheduledFor: clearDate ? undefined : action.scheduledFor,
    previousScheduledFor: clearDate ? action.scheduledFor : action.previousScheduledFor,
    isNext: false,
    pinnedToToday: false,
    updatedAt: changedAt,
    version: action.version + 1
  };
  return {
    ...state,
    actions: state.actions.map((item) => item.id === action.id ? updated : item),
    actionVisibilityEvents: [...events, {
      actionId: action.id, commandId: input.commandId, expectedVersion: input.expectedVersion,
      visibility: input.visibility, changedAt, scheduledFor: action.scheduledFor
    }]
  };
}
