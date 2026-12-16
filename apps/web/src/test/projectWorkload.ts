import { emptyState } from "../data/empty";
import type { AppState } from "../domain/types";

export function projectWorkload(size: number): AppState {
  const state = structuredClone(emptyState);
  const createdAt = "2026-12-01T10:00:00.000Z";
  const dates = { createdAt, updatedAt: createdAt };
  const color = "#60a5fa";
  if (size) state.projectCategories = ["A", "B"].map(id => ({ id, name: id, color }));
  for (let i = 0; i < size; i++) {
    const areaId = "p" + i;
    const goalId = "g" + i;
    const recurringTemplateId = "r" + i;
    state.areas.push({ id: areaId, name: "Projekt " + i, description: "", color, visibility: "active",
      categoryIds: i ? ["A"] : ["A", "B"], preset: i === 1 ? "reading" : i === 2 ? "study" : "standard", ...dates });
    state.goals.push({ id: goalId, areaId, title: "Grupa " + i, outcome: "", kind: "personal",
      status: "active", visibility: "active", priority: "normal", ...dates });
    state.recurringActionTemplates.push({ id: recurringTemplateId, goalId, title: "Seria " + i, detail: "",
      timezone: "Europe/Warsaw", startsOn: "2026-12-01", rule: { unit: "week", interval: 1, weekdays: [2] },
      missedPolicy: "skip_missed", status: "paused", checklist: [], skippedOccurrenceCount: 0, ...dates });
    for (let j = 0; j < 10; j++) {
      const suffix = i + "-" + j;
      const actionId = "a" + suffix;
      const knowledgeItemId = "k" + suffix;
      state.actions.push({ id: actionId, version: 1, goalId, areaId: j % 2 ? areaId : undefined,
        title: "Krok " + suffix, detail: "", status: "ready", position: j, isNext: !j, pinnedToToday: false, checklist: [], ...dates });
      state.knowledge.push({ id: knowledgeItemId, title: "Replikacja " + suffix, detail: "Systemy rozproszone",
        ...(j < 6 ? { type: "resource", resourceFormat: "book", readingStatus: "to_read" } as const : { type: "note" as const }), ...dates });
      const target = [{ areaId }, { goalId }, { actionId }, { recurringTemplateId }][j % 4];
      if (j) state.knowledgeLinks.push({ id: "l" + suffix, knowledgeItemId, meaning: "reference", createdAt, ...target });
    }
    state.knowledgeLinks.push(
      { id: "source" + i, knowledgeItemId: "k" + i + "-9", targetKnowledgeItemId: "k" + i + "-0", meaning: "source", createdAt },
      { id: "extra" + i, knowledgeItemId: "k" + i + "-1", areaId, meaning: "material", createdAt }
    );
  }
  return state;
}
