import { describe, expect, it } from "vitest";
import { emptyState } from "../data/empty";
import { executeDomainCommand } from "./commands";
import { actionListSortDirection, actionListSortValue, matchesActionListFilter } from "./actionsList";
import type { GoalAction } from "./types";

const action = (id: string, changes: Partial<GoalAction> = {}): GoalAction => ({
  id, version: 1, title: id, detail: "", status: "ready", position: 0, isNext: false, pinnedToToday: false, checklist: [], ...changes
});

describe("lista Działań", () => {
  it("współdzieli regułę Startu dla Na dziś i nie traktuje przypiętego terminu jako zaległego", () => {
    const state = structuredClone(emptyState);
    state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "", updatedAt: "" }];
    state.goals = [{ id: "goal", title: "Grupa działań", outcome: "", kind: "custom", status: "paused", visibility: "active", priority: "normal", areaId: "project" }];
    state.actions = [
      action("pinned", { goalId: "goal", areaId: "project", pinnedToToday: true }),
      action("overdue", { goalId: "goal", areaId: "project", scheduledFor: "2026-09-07" }),
      action("completed", { goalId: "goal", areaId: "project", status: "completed", completedAt: "2026-09-08T10:00:00Z" })
    ];
    expect(state.actions.filter((item) => matchesActionListFilter(state, item, { view: "today", today: "2026-09-08" })).map((item) => item.id)).toEqual(["pinned"]);
    expect(matchesActionListFilter(state, state.actions[0]!, { view: "open", projectId: "project", goalId: "goal", today: "2026-09-08" })).toBe(true);
    expect(matchesActionListFilter(state, state.actions[0]!, { view: "open", projectId: "other", today: "2026-09-08" })).toBe(false);
  });

  it("ukrywa Działania z archiwalnego rodzica, ale pozwala na wstrzymany Grupa działań", () => {
    const state = structuredClone(emptyState);
    state.goals = [{ id: "goal", title: "Grupa działań", outcome: "", kind: "custom", status: "paused", visibility: "archived", priority: "normal" }];
    const archived = action("archived-parent", { goalId: "goal" });
    expect(matchesActionListFilter(state, archived, { view: "open", today: "2026-09-08" })).toBe(false);
    state.goals[0]!.visibility = "active";
    expect(matchesActionListFilter(state, archived, { view: "open", today: "2026-09-08" })).toBe(true);
  });

  it("sortuje otwarte od najbliższego terminu, a Ukończone od najnowszego", () => {
    const today = "2026-09-08";
    expect(actionListSortValue(action("none"), { view: "open", today })).toBe("4:9999-12-31:1");
    expect(actionListSortDirection("open")).toBe("asc");
    expect(actionListSortDirection("completed")).toBe("desc");
    expect(actionListSortDirection("cancelled")).toBe("desc");
    expect(actionListSortDirection("skipped")).toBe("desc");
    expect(actionListSortValue(action("done", { completedAt: "2026-09-08T12:00:00Z" }), { view: "completed", today })).toContain("2026-09-08");
  });

  it("rozróżnia każdy widok po statusie i terminie", () => {
    const state = structuredClone(emptyState);
    state.actions = [
      action("today", { scheduledFor: "2026-09-08" }),
      action("overdue", { scheduledFor: "2026-09-07" }),
      action("pinned", { pinnedToToday: true }),
      action("unscheduled"),
      action("ready", { status: "ready" }),
      action("in-progress", { status: "in_progress" }),
      action("testing", { status: "testing" }),
      action("blocked", { status: "blocked" }),
      action("completed", { status: "completed", completedAt: "2026-09-08T12:00:00Z" }),
      action("cancelled", { status: "cancelled" }),
      action("skipped", { status: "skipped" })
    ];
    const ids = (view: Parameters<typeof matchesActionListFilter>[2]["view"]) => state.actions.filter((item) => matchesActionListFilter(state, item, { view, today: "2026-09-08" })).map((item) => item.id);
    expect(ids("open")).toEqual(["today", "overdue", "pinned", "unscheduled", "ready", "in-progress", "testing", "blocked"]);
    expect(ids("today")).toEqual(["today", "pinned"]);
    expect(ids("overdue")).toEqual(["overdue"]);
    expect(ids("unscheduled")).toEqual(["unscheduled", "ready", "in-progress", "testing", "blocked"]);
    expect(ids("blocked")).toEqual(["blocked"]);
    expect(ids("completed")).toEqual(["completed"]);
    expect(ids("ready")).toEqual(["today", "overdue", "pinned", "unscheduled", "ready"]);
    expect(ids("in_progress")).toEqual(["in-progress"]);
    expect(ids("testing")).toEqual(["testing"]);
    expect(ids("cancelled")).toEqual(["cancelled"]);
    expect(ids("skipped")).toEqual(["skipped"]);
  });

  it("odrzuca cofnięcie statusu na nieaktualnej wersji", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("versioned")];
    expect(() => executeDomainCommand(state, { type: "set_action_status", actionId: "versioned", status: "completed", expectedVersion: 2, changedAt: "2026-09-08T10:00:00.000Z" })).toThrow("action_version_conflict");
  });

  it("pokazuje blokadę w Oczekujących dopiero w dniu sprawdzenia i czyści datę po odblokowaniu", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("waiting", { status: "blocked", blocker: "Czekam na odpowiedź", reviewOn: "2026-09-09", scheduledFor: "2026-09-01" })];
    const blocked = state.actions[0]!;
    expect(matchesActionListFilter(state, blocked, { view: "waiting", today: "2026-09-08" })).toBe(false);
    expect(matchesActionListFilter(state, blocked, { view: "waiting", today: "2026-09-09" })).toBe(true);
    expect(actionListSortValue(blocked, { view: "waiting", today: "2026-09-09" })).toBe("0:2026-09-09:1");
    const unblocked = executeDomainCommand(state, { type: "set_action_status", actionId: blocked.id, status: "ready", expectedVersion: 1, changedAt: "2026-09-09T10:00:00.000Z" });
    expect(unblocked.actions[0]).toMatchObject({ status: "ready", scheduledFor: "2026-09-01", version: 2 });
    expect(unblocked.actions[0]?.reviewOn).toBeUndefined();
    expect(matchesActionListFilter(unblocked, unblocked.actions[0]!, { view: "waiting", today: "2026-09-10" })).toBe(false);
  });

  it("pozwala przesunąć datę sprawdzenia bez wpisu o nowej blokadzie", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("blocked", { status: "blocked", blocker: "Czekam", reviewOn: "2026-09-09" })];
    const updated = executeDomainCommand(state, { type: "set_action_status", actionId: "blocked", status: "blocked", blocker: "Czekam", reviewOn: "2026-09-12", expectedVersion: 1, changedAt: "2026-09-09T10:00:00.000Z" });
    expect(updated.actions[0]).toMatchObject({ reviewOn: "2026-09-12", version: 2 });
    expect(updated.progressEntries).toEqual([]);
    expect(() => executeDomainCommand(state, { type: "set_action_status", actionId: "blocked", status: "blocked", blocker: "Czekam", reviewOn: "2026-02-30", changedAt: "2026-09-09T10:00:00.000Z" })).toThrow("invalid_action_review_date");
  });

  it("wersjonuje priorytet i zachowuje go podczas edycji innych pól", () => {
    const state = structuredClone(emptyState);
    state.actions = [action("step", { status: "blocked", blocker: "Czekam", scheduledFor: "2026-09-08", pinnedToToday: true })];
    const command = { type: "update_action", actionId: "step", expectedVersion: 1, changedAt: "2026-09-08T10:00:00Z" } as const;
    const updated = executeDomainCommand(state, { ...command, priority: "high" });
    expect(updated.actions[0]).toMatchObject({ ...state.actions[0], priority: "high", version: 2 });
    expect(() => executeDomainCommand(updated, { ...command, title: "Starsza edycja" })).toThrow("action_version_conflict");
    expect(() => executeDomainCommand(state, { ...command, priority: "low" as never })).toThrow("invalid_action_priority");
    const edited = executeDomainCommand(updated, { ...command, expectedVersion: 2, title: "Nowsza edycja" });
    expect(edited.actions[0]).toMatchObject({ title: "Nowsza edycja", priority: "high", version: 3 });
  });
});
