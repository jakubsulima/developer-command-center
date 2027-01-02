import { localDateForTimeZone } from "./activity";
import { projectWorkload } from "../test/projectWorkload";
import { demoState } from "../data/demo";
import { executeDomainCommand } from "./commands";
import { describe, expect, it } from "vitest";
import { emptyState } from "../data/empty";
import { resolveKnowledgeProjectContexts } from "./knowledge";
import { projectListRows, projectKnowledgeIds, projectProjection, projectProjections, projectSignal } from "./projectModule";
import type { AppState, Goal, GoalAction } from "./types";

const signalNow = new Date("2026-09-24T10:00:00.000Z");

function signalState(): AppState {
  const state = structuredClone(emptyState);
  state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "2026-08-01", updatedAt: "2026-08-01" }];
  return state;
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "goal", title: "Bieżąca grupa", outcome: "Rezultat", kind: "custom", status: "active", visibility: "active", priority: "normal", areaId: "project", ...overrides
  };
}

function action(overrides: Partial<GoalAction> = {}): GoalAction {
  return {
    id: "action", version: 1, title: "Wykonać krok", detail: "", areaId: "project", status: "ready", position: 0, isNext: false, pinnedToToday: false, checklist: [], ...overrides
  };
}

describe("Project Module", () => {
  it.each([undefined, "2026-09-23", "2026-09-24", "2026-09-25"])("rozstrzyga remis według priorytetu wystąpienia (%s)", (scheduledFor) => {
    const state = signalState();
    state.recurringActionTemplates = structuredClone(demoState.recurringActionTemplates);
    const recurringTemplateId = state.recurringActionTemplates[0]!.id;
    state.actions = [
      action({ id: "legacy", scheduledFor, recurringTemplateId }),
      action({ id: "second", position: 1, scheduledFor, recurringTemplateId })
    ];
    const command = { type: "update_action", actionId: "second", changedAt: signalNow.toISOString() } as const;
    const promoted = executeDomainCommand(state, { ...command, expectedVersion: 1, priority: "high" });
    expect(projectSignal(structuredClone(promoted), "project", signalNow)?.actionId).toBe("second");
    expect(promoted.recurringActionTemplates).toEqual(demoState.recurringActionTemplates);
    expect(promoted.actions[0]?.priority).not.toBe("high");
    const restored = executeDomainCommand(promoted, { ...command, expectedVersion: 2, priority: "normal" });
    expect(projectSignal(restored, "project", signalNow)?.actionId).toBe("legacy");
  });

  it("zachowuje wskazany krok, plan i pierwszeństwo blokady przed zaległością", () => {
    const state = signalState();
    state.goals = [goal(), goal({ id: "other" })];
    state.actions = [
      action({ id: "manual", goalId: "goal", isNext: true, createdAt: "2026-09-01" }),
      action({ id: "high", goalId: "other", priority: "high", createdAt: "2026-09-02" })
    ];
    const chosen = (plan: string[] = []) => projectSignal(state, "project", signalNow, plan)?.actionId;
    expect(chosen()).toBe("manual");
    state.actions[1]!.isNext = true;
    expect(chosen(["goal"])).toBe("manual");
    expect(chosen()).toBe("high");
    state.actions.push(action({ id: "late", scheduledFor: "2026-09-22" }));
    expect(chosen()).toBe("late");
    state.actions.push(action({ id: "blocked", status: "blocked", reviewOn: "2026-09-24" }));
    expect(chosen()).toBe("blocked");
  });

  it("uses current areas as Project truth and excludes historical Project records", () => {
    const state = {
      ...structuredClone(emptyState),
      areas: [{ id: "current", name: "Bieżący Projekt", description: "Kontekst", visibility: "active" as const, createdAt: "2026-08-01", updatedAt: "2026-08-01" }],
      projects: [{ id: "legacy", name: "Historyczny Projekt", initials: "HP", color: "violet" as const, technology: "Legacy", outcome: "Nie używaj aktywnie", status: "W trakcie" as const, nextStep: "Historia", primary: false, usedMinutes: 0, requirements: [], workItems: [] }]
    };

    expect(projectProjections(state)).toEqual([expect.objectContaining({ id: "current", name: "Bieżący Projekt" })]);
    expect(projectProjection(state, "legacy")).toBeUndefined();
  });

  it("collects direct and derived contents with deterministic ordering", () => {
    const state = {
      ...structuredClone(emptyState),
      areas: [{ id: "project", name: "Projekt", visibility: "active" as const, createdAt: "2026-08-01", updatedAt: "2026-08-01" }],
      goals: [{ id: "goal", title: "Grupa działań", outcome: "Rezultat", kind: "custom" as const, status: "active" as const, visibility: "active" as const, priority: "normal" as const, areaId: "project" }],
      actions: [{ id: "action", version: 1, title: "Krok", detail: "", goalId: "goal", status: "ready" as const, position: 0, isNext: true, pinnedToToday: false, checklist: [] }],
      knowledge: [
        { id: "late", type: "note" as const, title: "Późniejsza", detail: "", createdAt: "2026-08-02", updatedAt: "2026-08-03" },
        { id: "early", type: "note" as const, title: "Wcześniejsza", detail: "", createdAt: "2026-08-01", updatedAt: "2026-08-02" }
      ],
      knowledgeLinks: [
        { id: "direct", knowledgeItemId: "late", areaId: "project", meaning: "reference" as const, createdAt: "2026-08-01" },
        { id: "derived", knowledgeItemId: "early", actionId: "action", meaning: "material" as const, createdAt: "2026-08-01" }
      ]
    };

    expect(projectProjection(state, "project")?.goals).toHaveLength(1);
    expect(projectProjection(state, "project")?.actions).toHaveLength(1);
    expect(projectProjection(state, "project")?.knowledge.map((item) => item.id)).toEqual(["late", "early"]);
  });

  it("counts an action linked directly and through its Goal only once", () => {
    const state = signalState();
    state.goals = [goal()];
    state.actions = [action({ id: "shared", goalId: "goal", areaId: "project", isNext: true })];

    expect(projectSignal(state, "project", signalNow)).toMatchObject({
      actionId: "shared",
      counts: { openActions: 1 }
    });
  });

  it("chooses a blocked action first and includes its reason and review date", () => {
    const state = signalState();
    state.goals = [goal()];
    state.actions = [
      action({ id: "overdue", title: "Zaległy krok", scheduledFor: "2026-09-20" }),
      action({ id: "blocked", title: "Czeka na decyzję", status: "blocked", blocker: "Czekam na akceptację", reviewOn: "2026-09-24", scheduledFor: "2026-09-24", isNext: true }),
      action({ id: "today", title: "Na dziś", scheduledFor: "2026-09-24" })
    ];

    expect(projectSignal(state, "project", signalNow)).toMatchObject({
      kind: "blocked", actionId: "blocked", title: "Czeka na decyzję", label: "Do odblokowania",
      description: "Czekam na akceptację Wróć do niego 24 wrz.",
      counts: { openActions: 3, blockedActions: 1, overdueActions: 1, todayActions: 1 }
    });
  });

  it("reports an overdue open action without counting blocked work as overdue again", () => {
    const state = signalState();
    state.actions = [
      action({ id: "blocked", status: "blocked", scheduledFor: "2026-09-20", blocker: "Czekam" }),
      action({ id: "overdue", title: "Zaległy krok", scheduledFor: "2026-09-21" }),
      action({ id: "done", status: "completed", scheduledFor: "2026-09-19" })
    ];

    expect(projectSignal(state, "project", signalNow)).toMatchObject({
      kind: "overdue", actionId: "overdue", counts: { overdueActions: 1, blockedActions: 1 }
    });
    state.actions = state.actions.filter((candidate) => candidate.id !== "blocked");
    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "overdue", actionId: "overdue", label: "Wymaga decyzji", description: "Do zrobienia · termin minął 21 wrz." });
  });

  it("uses the Workspace date for today's scheduled and pinned actions", () => {
    const state = signalState();
    state.workspaceTimezone = "Europe/Warsaw";
    state.actions = [action({ id: "today", scheduledFor: "2026-09-25" })];

    expect(projectSignal(state, "project", new Date("2026-09-24T22:30:00.000Z"))).toMatchObject({ kind: "today", actionId: "today", label: "Na dziś" });
    state.actions = [action({ id: "pinned", scheduledFor: undefined, pinnedToToday: true })];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "today", actionId: "pinned", description: "Do zrobienia · przypięte na dziś." });
  });

  it("selects an explicitly chosen next action before other available work", () => {
    const state = signalState();
    state.goals = [goal()];
    state.actions = [
      action({ id: "available", title: "Inny krok", position: 0 }),
      action({ id: "next", title: "Wybrany krok", goalId: "goal", areaId: undefined, isNext: true, status: "in_progress", position: 1 })
    ];

    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "next", actionId: "next", label: "Następny krok", description: "W toku." });
  });

  it("keeps future work dated and labels testing actions as Do sprawdzenia", () => {
    const state = signalState();
    state.actions = [action({ id: "future", scheduledFor: "2026-09-28" })];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({
      kind: "scheduled", actionId: "future", label: "Najbliższy termin 28 wrz", description: "Do zrobienia · zaplanowane na 28 wrz."
    });

    state.actions = [action({ id: "testing", status: "testing", title: "Sprawdzić wynik" })];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "testing", actionId: "testing", label: "Do sprawdzenia", statusLabel: "Do sprawdzenia", description: "Do sprawdzenia." });
  });

  it("chooses same-kind candidates by date, position, and ID instead of array order", () => {
    const state = signalState();
    state.actions = [
      action({ id: "c", title: "Trzeci", scheduledFor: "2026-09-22", position: 0 }),
      action({ id: "b", title: "Drugi", scheduledFor: "2026-09-21", position: 2 }),
      action({ id: "z", title: "Pozycja niżej", scheduledFor: "2026-09-21", position: 1 }),
      action({ id: "a", title: "Pierwszy", scheduledFor: "2026-09-21", position: 1 })
    ];
    expect(projectSignal(state, "project", signalNow)?.actionId).toBe("a");
    state.actions.reverse();
    expect(projectSignal(state, "project", signalNow)?.actionId).toBe("a");
  });

  it("ignores hidden goals, closed actions, and non-active Projects", () => {
    const state = signalState();
    state.goals = [goal({ id: "hidden-goal", visibility: "archived" })];
    state.actions = [
      action({ id: "hidden-action", areaId: undefined, goalId: "hidden-goal", isNext: true }),
      action({ id: "completed", status: "completed" }),
      action({ id: "skipped", status: "skipped" }),
      action({ id: "cancelled", status: "cancelled" })
    ];

    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "empty", counts: { openActions: 0, currentGoals: 0 } });
    state.areas[0]!.visibility = "archived";
    expect(projectSignal(state, "project", signalNow)).toBeUndefined();
  });

  it("shows the empty path based on whether the Project has a current Goal", () => {
    const state = signalState();
    state.goals = [goal({ status: "paused" })];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "empty", label: "Brak następnego kroku", counts: { currentGoals: 1 } });
    state.goals = [];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "empty", label: "Zacznij pracę", title: "Dodaj Działanie" });
  });

  it("treats an empty Reading Library as neutral while keeping real Action signals", () => {
    const state = signalState();
    state.areas[0]!.preset = "reading";
    state.knowledge = [{ id: "book", type: "resource", title: "Książka", detail: "", resourceFormat: "book", readingStatus: "to_read" }];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({
      kind: "empty", title: "Czytelnia jest gotowa", label: "Bez zaplanowanej pracy", counts: { currentGoals: 0, openActions: 0 }
    });
    state.actions = [action({ id: "late", title: "Przeczytać rozdział", scheduledFor: "2026-09-20" })];
    expect(projectSignal(state, "project", signalNow)).toMatchObject({ kind: "overdue", actionId: "late" });
  });

  it("carries a source note's Project context to its book exactly one hop", () => {
    const state = signalState();
    state.knowledge = [
      { id: "book", type: "resource", title: "Książka", detail: "", resourceFormat: "book" },
      { id: "note", type: "note", title: "Notatka", detail: "Wniosek." },
      { id: "other-note", type: "note", title: "Inna notatka", detail: "Bez kontekstu." }
    ];
    state.knowledgeLinks = [
      { id: "note-project", knowledgeItemId: "note", areaId: "project", meaning: "reference", createdAt: "now" },
      { id: "note-book", knowledgeItemId: "note", targetKnowledgeItemId: "book", meaning: "source", createdAt: "now" },
      { id: "book-other-note", knowledgeItemId: "book", targetKnowledgeItemId: "other-note", meaning: "source", createdAt: "now" }
    ];

    expect(resolveKnowledgeProjectContexts(state, "book")).toEqual([{ projectId: "project", source: "note", sourceId: "note" }]);
    expect(resolveKnowledgeProjectContexts(state, "other-note")).toEqual([]);
    expect([...projectKnowledgeIds(state, "project")].sort()).toEqual(["book", "note"]);
    expect(projectProjections(state)[0]?.knowledge.map(item => item.id)).toEqual(["book", "note"]);
  });
});

it.each([10, 100])("preserves project order, counts and signals for %i projects", size => {
  const state = projectWorkload(size);
  const expected = state.areas.map(area => projectProjection(state, area.id)!)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  expect(projectProjections(state)).toEqual(expected);
  const rows = projectListRows(state, "active", localDateForTimeZone(signalNow, state.workspaceTimezone));
  expect(rows.map(row => row.id)).toEqual(expected.map(project => project.id));
  expect(rows[0]?.categoryIds).toEqual(["A", "B"]);
  for (const [index, project] of expected.entries()) {
    expect(rows[index]?.counts).toEqual({ goals: 1, actions: 10, knowledge: 10 });
    expect(rows[index]?.signal).toEqual(projectSignal(state, project.id, signalNow));
    expect(rows[index]?.signal?.actionId).toBe("a" + project.id.slice(1) + "-0");
  }
});

it("updates project rows after changes to priority, status, local date and visibility", () => {
  const state = projectWorkload(1);
  const now = new Date("2026-12-01T23:30:00Z");
  const row = () => projectListRows(state, "active", localDateForTimeZone(now, state.workspaceTimezone))[0];
  state.actions[0]!.isNext = false;
  expect(row()?.signal?.actionId).toBe("a0-0");
  state.actions[1]!.priority = "high";
  expect(row()?.signal?.actionId).toBe("a0-1");
  state.actions[1]!.status = "completed";
  state.actions[0]!.scheduledFor = "2026-12-01";
  expect(row()?.signal?.kind).toBe("overdue");
  state.workspaceTimezone = "UTC";
  expect(row()?.signal?.kind).toBe("today");
  expect(projectListRows(state, "active", "2026-12-02")[0]?.signal?.kind).toBe("overdue");
  state.knowledge[0]!.archivedAt = now.toISOString();
  expect(row()?.counts).toEqual({ goals: 1, actions: 9, knowledge: 9 });
  state.areas[0]!.visibility = "archived";
  expect(row()).toBeUndefined();
  expect(projectListRows(state, "archived", "2026-12-01")[0]?.signal).toBeUndefined();
});

it("keeps historical links and both contexts of legacy records without duplicating actions", () => {
  const state = projectWorkload(2);
  state.areas[1]!.visibility = "archived";
  state.actions[2]!.areaId = "p1";
  state.actions[2]!.archivedAt = "2026-12-03";
  state.recurringActionTemplates[0]!.areaId = "p1";
  for (const view of ["active", "archived"] as const) {
    const expected = state.areas.filter(area => area.visibility === view).map(area => projectProjection(state, area.id));
    expect(projectProjections(state, view)).toEqual(expected);
  }
});

it("rozróżnia główne akcje szablonów i respektuje ustawienia projektu", () => {
  const state = signalState();
  const base = state.areas[0]!;
  state.areas = [base, ...(["reading", "study", "knowledge"] as const).map(preset => ({ ...base, id: preset, preset }))];
  const rows = () => projectListRows(state, "active", "2026-12-01");
  expect(Object.fromEntries(rows().map(row => [row.preset, row.primary]))).toEqual({
    standard: "action", reading: "book", study: "resource", knowledge: "note"
  });
  state.areas[1]!.layout = { books: false };
  state.areas[2]!.layout = { primary: "action" };
  expect(rows().find(row => row.preset === "reading")?.primary).toBe("resource");
  expect(rows().find(row => row.preset === "study")?.primary).toBe("action");
});
