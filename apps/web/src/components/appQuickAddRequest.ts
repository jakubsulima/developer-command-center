import type { GoalAction } from "../domain/types";

export type AppQuickAddRequest = import("./QuickAdd").QuickAddRequest;

export function requestAppQuickAdd(request?: AppQuickAddRequest) {
  // Children can request creation on mount (e.g. /capture redirects). Dispatch
  // after the current effects so the shell has installed its listener.
  queueMicrotask(() => window.dispatchEvent(new CustomEvent("app-shell:quick-add", { detail: request })));
}

export function requestKnowledgeWork(id: string, projectId?: string, mode: "action" | "goal" = "action", suggestedTitle?: string) {
  requestAppQuickAdd({
    mode, suggestedTitle, areaId: projectId || undefined, materialKnowledgeIds: [id], pinnedToToday: false,
    draftKey: `book-${id}-${mode}-${projectId || "global"}`
  });
}

export function requestActionMaterial(action: GoalAction) {
  requestAppQuickAdd({
    mode: "library", libraryKind: "resource", actionId: action.id,
    areaId: action.areaId, goalId: action.goalId, draftKey: `action-${action.id}-knowledge`
  });
}
