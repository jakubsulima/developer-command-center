import { describe, expect, it } from "vitest";
import { emptyState } from "../data/empty";
import { deriveHomeSummary } from "./homeSummary";
import { deriveWeeklyReview } from "./weeklyReview";
import type { AppState } from "./types";

const action = (id: string, changes: Partial<typeof emptyState.actions[number]> = {}) => ({
  id, version: 1, title: id, detail: "", status: "ready" as const, position: 0, isNext: false, pinnedToToday: false, checklist: [], ...changes
});

describe("deriveHomeSummary", () => {
  const now = new Date("2026-08-21T09:00:00.000Z");

  it("potwierdza tylko wykonany dzisiaj plan bez pozostałych kroków", () => {
    const state = structuredClone(emptyState);
    state.workspaceTimezone = "Europe/Warsaw";
    const completed = () => deriveHomeSummary(state, now).planCompleted;
    expect(completed()).toBe(false);
    state.actions = [action("step", { status: "completed", completedAt: "2026-08-20T22:30:00Z" })];
    expect(completed()).toBe(false);
    state.actions[0]!.pinnedToToday = true;
    expect(completed()).toBe(true);
    expect(deriveHomeSummary(state, new Date("2026-08-22T09:00:00Z")).planCompleted).toBe(false);
    state.actions.push(action("other", { scheduledFor: "2026-08-21" }));
    expect(completed()).toBe(false);
    state.actions[1]!.status = "blocked";
    expect(completed()).toBe(false);
  });

  it("oddziela decyzje od pracy i przelicza wybór po ukończeniu oraz cofnięciu", () => {
    const state = structuredClone(emptyState);
    state.actions = [
      action("late", { scheduledFor: "2026-08-20" }),
      action("tomorrow", { scheduledFor: "2026-08-22", pinnedToToday: true }),
      action("blocked", { status: "blocked", reviewOn: "2026-08-21", pinnedToToday: true }),
      action("hidden", { archivedAt: "2026-08-21", pinnedToToday: true }),
      action("today", { scheduledFor: "2026-08-21", priority: "high" }),
      action("manual", { pinnedToToday: true })
    ];
    const choose = () => deriveHomeSummary(state, now).recommendation.action?.id;
    const before = structuredClone(state);
    expect(choose()).toBe("manual");
    expect(state).toEqual(before);
    state.actions[5]!.status = "completed";
    expect(choose()).toBe("today");
    state.actions[5]!.status = "ready";
    expect(choose()).toBe("manual");
    expect(deriveHomeSummary(state, now).attentionCount).toBe(2);
  });

  it("przy samych Rutynach proponuje dostępny krok Projektu poza planem", () => {
    const state = structuredClone(emptyState);
    state.areas = [{ id: "p", name: "Projekt", visibility: "active", createdAt: "", updatedAt: "" }];
    state.actions = [action("routine", { recurringTemplateId: "r", scheduledFor: "2026-08-21" }), action("work", { areaId: "p" })];
    expect(deriveHomeSummary(state, now)).toMatchObject({ dayPlan: [], recommendation: { kind: "next_action", action: { id: "work" } } });
  });

  it("dzieli przed limitem i liczy przypięte wystąpienie tylko raz", () => {
    const state = structuredClone(emptyState);
    state.actions = Array.from({ length: 11 }, (_, i) => action(String(i), {
      recurringTemplateId: i < 7 ? "series" + i : undefined, scheduledFor: "2026-08-21"
    }));
    expect(deriveHomeSummary(state, now).dayPlan).toHaveLength(4);
    state.actions[0]!.pinnedToToday = true;
    const { dayPlan, routines } = deriveHomeSummary(state, now);
    expect(dayPlan[0]?.id).toBe("0");
    expect(routines).toHaveLength(6);
    expect(new Set([...dayPlan, ...routines].map(item => item.id)).size).toBe(11);
  });

  it("uwzględnia plan tygodnia przed priorytetem przy tym samym terminie", () => {
    const state = structuredClone(emptyState);
    state.actions = [
      action("planned", { scheduledFor: "2026-08-21", goalId: "selected" }),
      action("high", { scheduledFor: "2026-08-21", priority: "high" })
    ];
    expect(deriveHomeSummary(state, now, "demo", ["selected"]).todayActions[0]?.id).toBe("planned");
    expect(deriveHomeSummary(state, now).todayActions[0]?.id).toBe("high");
  });

  it("zachowuje pozycję daty między przypiętymi krokami bez terminu", () => {
    const state = structuredClone(emptyState);
    state.actions = [
      action("early", { pinnedToToday: true, createdAt: "2026-08-18" }),
      action("dated", { pinnedToToday: true, scheduledFor: "2026-08-19" }),
      action("late", { pinnedToToday: true, createdAt: "2026-08-20" })
    ];
    const order = () => deriveHomeSummary(state, now).todayActions.map(item => item.id);
    expect(order()).toEqual(["early", "dated", "late"]);
    state.actions[2]!.priority = "high";
    expect(order()).toEqual(["late", "dated", "early"]);
  });

  it.each([
    ["blocked", { actions: [action("blocked", { status: "blocked", scheduledFor: "2026-08-20" })] }],
    ["overdue", { actions: [action("overdue", { scheduledFor: "2026-08-20" })] }],
    ["today_action", { actions: [action("today", { scheduledFor: "2026-08-21" })] }],
    ["today_action", { actions: [action("pinned", { pinnedToToday: true })] }],
    ["next_action", { goals: [{ id: "goal-next", title: "Grupa działań z następnym krokiem", outcome: "Wynik", kind: "custom" as const, status: "active" as const, visibility: "active" as const, priority: "normal" as const }], actions: [action("next", { goalId: "goal-next", isNext: true })] }],
    ["goal_without_next_action", { goals: [{ id: "goal-1", title: "Grupa działań", outcome: "", kind: "custom" as const, status: "active" as const, visibility: "active" as const, priority: "normal" as const }] }],
    ["knowledge_queue", { inbox: [{ id: "inbox-1", kind: "text" as const, content: "Decyzja", createdAt: "2026-08-20T10:00:00.000Z", status: "unprocessed" as const }] }]
  ] as const)("selects %s by deterministic priority", (kind, changes) => {
    const state = { ...structuredClone(emptyState), ...changes } as unknown as AppState;
    expect(deriveHomeSummary(state, now).recommendation.kind).toBe(kind);
  });

  it("uses the oldest item for ties within a rule", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("newer", { status: "blocked", createdAt: "2026-08-20T10:00:00.000Z" }), action("older", { status: "blocked", createdAt: "2026-08-19T10:00:00.000Z" })];
    expect(deriveHomeSummary(state, now).recommendation.title).toContain("older");
  });

  it("does not guess an arbitrary open action", () => {
    const state = structuredClone(emptyState);
    state.goals = [{ id: "goal-1", title: "Grupa działań", outcome: "Wynik", kind: "custom", status: "active", visibility: "active", priority: "normal" }];
    state.actions = [action("unmarked", { goalId: "goal-1", title: "Nieoznaczone Działanie" })];
    expect(deriveHomeSummary(state, now).recommendation.kind).toBe("goal_without_next_action");
  });

  it("always points action recommendations to the action detail route", () => {
    const state = structuredClone(emptyState);
    state.goals = [{ id: "goal-1", title: "Grupa działań", outcome: "Wynik", kind: "custom", status: "active", visibility: "active", priority: "normal" }];
    state.actions = [action("next", { goalId: "goal-1", isNext: true })];
    expect(deriveHomeSummary(state, now).recommendation.to).toBe("/actions/next");
  });

  it("kieruje decyzje zaległych i zablokowanych do właściwych kolejek z zaznaczeniem", () => {
    const overdueState = { ...structuredClone(emptyState), actions: [action("late", { scheduledFor: "2026-08-20" })] } as AppState;
    expect(deriveHomeSummary(overdueState, now).recommendation.to).toBe("/actions?view=overdue&highlight=late");
    expect(deriveHomeSummary(overdueState, now).attentionSignals[0]?.to).toBe("/actions?view=overdue&highlight=late");

    const blockedState = { ...structuredClone(emptyState), actions: [action("blocked", { status: "blocked", blocker: "Czekam" })] } as AppState;
    expect(deriveHomeSummary(blockedState, now).recommendation.to).toBe("/actions?view=blocked&highlight=blocked");
  });

  it("prefers a conscious next action across multiple goals", () => {
    const state = structuredClone(emptyState);
    state.goals = [
      { id: "goal-b", title: "Późniejszy Grupa działań", outcome: "", kind: "custom", status: "active", visibility: "active", priority: "normal", createdAt: "2026-08-20T10:00:00.000Z" },
      { id: "goal-a", title: "Wcześniejszy Grupa działań", outcome: "", kind: "custom", status: "active", visibility: "active", priority: "normal", createdAt: "2026-08-19T10:00:00.000Z" }
    ];
    state.actions = [action("next-b", { goalId: "goal-b", isNext: true, createdAt: "2026-08-20T10:00:00.000Z" }), action("next-a", { goalId: "goal-a", isNext: true, createdAt: "2026-08-19T10:00:00.000Z" })];
    expect(deriveHomeSummary(state, now).recommendation).toMatchObject({ kind: "next_action", title: "next-a", context: "Grupa: Wcześniejszy Grupa działań" });
  });

  it("does not duplicate a blocked overdue action in attention", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("blocked-overdue", { status: "blocked", scheduledFor: "2026-08-20" })];
    const summary = deriveHomeSummary(state, now);
    expect(summary.attentionSignals.filter((signal) => signal.kind === "blocked")).toHaveLength(1);
    expect(summary.overdueActions.map(item => item.id)).toEqual(["blocked-overdue"]);
  });

  it("uses the workspace timezone for the current day", () => {
    const state = structuredClone(emptyState);
    state.workspaceTimezone = "America/Los_Angeles";
    state.actions = [action("today-pacific", { scheduledFor: "2026-08-21" })];
    expect(deriveHomeSummary(state, new Date("2026-08-21T06:30:00.000Z")).today).toBe("2026-08-20");
    expect(deriveHomeSummary(state, new Date("2026-08-21T08:00:00.000Z")).today).toBe("2026-08-21");
  });

  it("limits upcoming actions to the next seven calendar days", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("day-1", { scheduledFor: "2026-08-22" }), action("day-7", { scheduledFor: "2026-08-28" }), action("day-8", { scheduledFor: "2026-08-29" })];
    expect(deriveHomeSummary(state, now).upcomingActions.map((item) => item.id)).toEqual(["day-1", "day-7"]);
  });

  it("podnosi wysoki priorytet wśród równych dat i respektuje przypięcie oraz zaległości", () => {
    const state = structuredClone(emptyState);
    state.actions = [
      action("a-normal", { scheduledFor: "2026-08-21" }),
      action("b-high", { scheduledFor: "2026-08-21", priority: "high" }),
      action("a-pinned", { pinnedToToday: true, createdAt: "2026-08-19" }),
      action("b-pinned-high", { pinnedToToday: true, createdAt: "2026-08-20", priority: "high" }),
      action("unscheduled", { priority: "high" }),
      action("overdue", { scheduledFor: "2026-08-20" }),
      action("a-upcoming", { scheduledFor: "2026-08-22" }),
      action("b-upcoming-high", { scheduledFor: "2026-08-22", priority: "high" }),
      action("later-high", { scheduledFor: "2026-08-23", priority: "high" }),
    ];
    const summary = deriveHomeSummary(state, now);
    expect(summary.todayActions.map(({ id }) => id)).toEqual(["b-pinned-high", "a-pinned", "b-high", "a-normal"]);
    expect(summary.overdueActions.map(({ id }) => id)).toEqual(["overdue"]);
    expect(summary.upcomingActions.map(({ id }) => id)).toEqual(["b-upcoming-high", "a-upcoming", "later-high"]);
  });

  it("counts activity in the trailing seven-day window", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("completed", { status: "completed", completedAt: "2026-08-20T12:00:00.000Z" }), action("old", { status: "completed", completedAt: "2026-08-13T12:00:00.000Z" })];
    state.progressEntries = [{ id: "progress", goalId: "goal", kind: "note", content: "Postęp", createdAt: "2026-08-18T12:00:00.000Z" }];
    state.knowledge = [{ id: "knowledge", type: "note", title: "Wiedza", detail: "", createdAt: "2026-08-19T12:00:00.000Z" }];
    expect(deriveHomeSummary(state, now).activity).toEqual({ completedActions: 1, progressUpdates: 1, knowledgeAdded: 1, periodStart: "2026-08-17", periodEnd: "2026-08-24" });
  });

  it("returns a calm recommendation for an empty workspace", () => {
    const state = structuredClone(emptyState);
    expect(deriveHomeSummary(state, now)).toMatchObject({ isPristineWorkspace: true, recommendation: { kind: "calm" }, attentionCount: 0, todayActions: [], upcomingActions: [] });
  });

  it("does not treat a workspace with only a current Project as pristine", () => {
    const state = structuredClone(emptyState);
    state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "2026-08-21", updatedAt: "2026-08-21" }];
    expect(deriveHomeSummary(state, now).isPristineWorkspace).toBe(false);
  });

  it("keeps historical data from looking pristine", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("done", { status: "completed", completedAt: "2026-08-01T10:00:00.000Z" })];
    state.knowledge = [{ id: "archived-knowledge", type: "note", title: "Archiwalna notatka", detail: "", archivedAt: "2026-08-02T10:00:00.000Z" }];
    state.inbox = [{ id: "resolved-capture", kind: "text", content: "Historia", createdAt: "2026-08-03T10:00:00.000Z", status: "resolved" }];
    expect(deriveHomeSummary(state, now).isPristineWorkspace).toBe(false);
  });

  it("shares the weekly activity fixture with the review", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("completed", { status: "completed", completedAt: "2026-08-20T12:00:00.000Z" })];
    state.progressEntries = [{ id: "progress", goalId: "goal", kind: "note", content: "Postęp", createdAt: "2026-08-18T12:00:00.000Z" }];
    state.knowledge = [{ id: "knowledge", type: "note", title: "Wiedza", detail: "", createdAt: "2026-08-19T12:00:00.000Z" }];
    const home = deriveHomeSummary(state, now).activity;
    const review = deriveWeeklyReview(state, now);
    expect(home).toEqual({ completedActions: review.completedActions, progressUpdates: review.progressUpdates, knowledgeAdded: review.knowledgeAdded, periodStart: review.startDate, periodEnd: review.endDate });
  });
});

it("uses the same complete weekly aggregate on Start and Review with partial local data", () => {
  const now = new Date("2026-10-04T10:00:00Z");
  const state = { ...structuredClone(emptyState), weeklySummary: { periodStart: "2026-09-28", periodEnd: "2026-10-05", completedActions: 5, knowledgeAdded: 2, progressUpdates: 1, focusMinutes: 0 } };
  const home = deriveHomeSummary(state, now, "supabase");
  const review = deriveWeeklyReview(state, now, "supabase");
  expect(home.activity.completedActions).toBe(review.completedActions);
  expect(home.activity.completedActions).toBe(5);
});

it("liczy wszystkie zaległości i tylko blokady z osiągniętym terminem kontroli", () => {
  const state = structuredClone(emptyState);
  state.workspaceTimezone = "Europe/Warsaw";
  const late = { scheduledFor: "2026-08-20" };
  state.actions = [
    ...Array.from({ length: 51 }, (_, i) => action(String(i), late)),
    action("blocked", { ...late, status: "blocked", reviewOn: "2026-08-21", pinnedToToday: true }),
    action("later", { ...late, status: "blocked", reviewOn: "2026-08-22" }),
    action("unknown", { status: "blocked" }),
    action("hidden", { ...late, archivedAt: "2026-08-21" }),
    action("today", { scheduledFor: "2026-08-21" })
  ];
  const summary = deriveHomeSummary(state, new Date("2026-08-21T21:59Z"));
  expect(summary.overdueActions).toHaveLength(53);
  expect(summary.waitingCount).toBe(1);
  expect(summary.recommendation.action?.id).toBe("today");
  const tomorrow = deriveHomeSummary(state, new Date("2026-08-21T22:00Z"));
  expect(tomorrow.waitingCount).toBe(2);
  expect(tomorrow.overdueActions).toHaveLength(54);
});
