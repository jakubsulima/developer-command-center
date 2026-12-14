import { describe, expect, it } from "vitest";
import { emptyState } from "./empty";
import { demoState } from "./demo";
import { ensureGoalModel, migrateLegacyWorkspaceState } from "../domain/goals";
import { createLocalWorkspaceRepository } from "./localWorkspaceRepository";
import { selectWorkspaceActivity } from "../domain/activity";
import { weeklyPlanActions } from "../domain/weeklyPlan";
import { deriveHomeSummary } from "../domain/homeSummary";
import type { GoalAction } from "../domain/types";

describe("lokalne repozytorium Workspace", () => {
  it("odtwarza zapis Archiwum po ponowieniu, a projekcje tygodnia i historia rozchodzą się po archiwizacji", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.workspaceId = "archive-demo";
    state.workspaceTimezone = "Europe/Warsaw";
    const action: GoalAction = { id: "archive-local", title: "Planowany krok", version: 1, status: "ready", priority: "high",
      detail: "Opis", scheduledFor: "2026-10-25", isNext: false, pinnedToToday: true, position: 0, checklist: [] };
    const done: GoalAction = { ...action, id: "archive-local-done", title: "Wykonana praca", status: "completed", completedAt: "2026-10-26T14:00:00Z" };
    state.actions = [action, done,
      { ...action, id: "today", scheduledFor: "2026-10-26" },
      { ...action, id: "future", scheduledFor: "2026-10-27" },
      { ...action, id: "undated", scheduledFor: undefined }];
    await repository.save(state);
    const changedAt = "2026-10-25T23:30:00Z";
    const command = { type: "set_action_visibility" as const, actionId: action.id, expectedVersion: 1,
      visibility: "archived" as const, changedAt, commandId: "archive-command" };
    await repository.execute({ type: "update_action", actionId: action.id, expectedVersion: 1, title: "Poprawiony planowany krok", changedAt });
    await expect(repository.execute(command)).rejects.toThrow("action_version_conflict");
    const archive = { ...command, expectedVersion: 2 };
    await repository.execute(archive);
    expect(await repository.search("Poprawiony planowany")).toEqual([]);
    const archived = (await repository.load())!;
    expect(weeklyPlanActions(archived, [], true, ["2026-10-25"], { plannedActionIds: [action.id] }).map((item) => item.id)).not.toContain(action.id);
    expect(deriveHomeSummary(archived, new Date(changedAt)).todayActions.map((item) => item.id)).not.toContain(action.id);
    expect(await repository.loadAction(action.id, "foreign")).toBeUndefined();
    expect((await repository.loadPage({ workspaceId: "foreign", collection: "archived-actions", pageSize: 1 })).items).toEqual([]);

    const restore = { ...archive, expectedVersion: 3, visibility: "active" as const, commandId: "restore-command" };
    await repository.execute(restore);
    const replay = await repository.execute(archive);
    const restored = replay.actions.find((item) => item.id === action.id);
    expect(restored).toMatchObject({
      version: 4, title: "Poprawiony planowany krok", priority: "high",
      previousScheduledFor: "2026-10-25", pinnedToToday: false
    });
    expect(restored?.archivedAt).toBeUndefined();
    expect(restored?.scheduledFor).toBeUndefined();
    expect(replay.actionVisibilityEvents).toHaveLength(2);
    expect(replay.actionVisibilityEvents?.[1]).toMatchObject({ scheduledFor: "2026-10-25", changedAt, visibility: "active" });
    for (const id of ["today", "future", "undated"]) {
      await repository.execute({ ...command, actionId: id, commandId: `${id}-archive` });
      await repository.execute({ ...restore, actionId: id, expectedVersion: 2, commandId: `${id}-restore` });
      expect((await repository.loadAction(id))?.scheduledFor).toBe(state.actions.find((item) => item.id === id)?.scheduledFor);
    }

    const week = new Date("2026-10-27T12:00:00Z");
    expect(selectWorkspaceActivity(replay, week).completedActions).toBe(1);
    const recorded = await repository.execute({ ...command, actionId: done.id, commandId: "archive-completion" });
    expect(selectWorkspaceActivity(recorded, week).completedActions).toBe(1);
    const weekPage = await repository.loadPage({ workspaceId: state.workspaceId, collection: "weekly-activity", pageSize: 5,
      activityKind: "actions", periodStart: "2026-10-26", periodEndExclusive: "2026-11-02", periodTimeZone: state.workspaceTimezone });
    expect(weekPage.items.map((item) => item.id)).toEqual([done.id]);
  });

  it("zachowuje oryginalne przykłady demo przy ponownym odczycie i w wyszukiwaniu", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const oldDemo = migrateLegacyWorkspaceState(ensureGoalModel(structuredClone(demoState)));
    await repository.save(oldDemo);

    const restored = await repository.load();
    expect(restored?.areas).toHaveLength(5);
    expect(restored?.goals).toHaveLength(5);
    expect(restored?.actions).toHaveLength(8);
    await expect(repository.search("FinTrack")).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "fintrack-api", type: "project" }),
      expect.objectContaining({ id: "fintrack-api", type: "goal" }),
    ]));
  });

  it("utrwala wersjonowany stan i wykonuje przez ten sam interfejs komendy domenowe", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    await repository.save(structuredClone(emptyState));

    await repository.execute({
      type: "create_project",
      id: "local-project",
      title: "Projekt lokalny",
      outcome: "Działa bez połączenia",
      technology: "IndexedDB",
      firstWorkItem: { id: "local-work", title: "Sprawdź zapis", detail: "Odśwież aplikację" }
    });

    const restored = await repository.load();
    expect(restored?.projects[0]).toMatchObject({ id: "local-project", domainStatus: "shaped" });
    expect(JSON.parse(localStorage.getItem("command-center-local-workspace-v2") ?? "{}")).toMatchObject({ version: 6 });
  });

  it("wyszukuje bieżący Projekt i nie przeszukuje historycznego agregatu Project", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    await repository.save({
      ...structuredClone(emptyState),
      areas: [{ id: "current", name: "Bieżący kontekst", description: "Aktywny", visibility: "active", createdAt: "now", updatedAt: "now" }],
      projects: [{ id: "legacy", name: "Historyczny kontekst", initials: "HK", color: "violet", technology: "Legacy", outcome: "Tylko historia", status: "W trakcie", nextStep: "Historia", primary: false, usedMinutes: 0, requirements: [], workItems: [] }]
    });

    await expect(repository.search("bieżący")).resolves.toEqual([expect.objectContaining({ id: "current", type: "project" })]);
    await expect(repository.search("historyczny")).resolves.toEqual([]);
  });

  it("ukrywa przechwycenia dopasowane razem z ich wpisem Wiedzy i zachowuje niezależne wyniki", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    const title = "Władza i postęp";
    state.knowledge = [
      { id: "book", type: "resource", title, detail: "", sourceInboxItemId: "source" },
      { id: "same-title", type: "note", title, detail: "Osobny wpis" },
      { id: "renamed", type: "resource", title: "Nowa nazwa", detail: "", sourceInboxItemId: "only-source" }
    ];
    state.inbox = [
      { id: "source", kind: "text", content: title, status: "resolved", createdAt: "" },
      { id: "linked", kind: "text", content: title, status: "resolved", resolvedToIds: ["book"], createdAt: "" },
      { id: "only-source", kind: "text", content: title, status: "resolved", createdAt: "" },
      { id: "unprocessed", kind: "text", content: title, status: "unprocessed", createdAt: "" }
    ];
    await repository.save(state);

    expect((await repository.search("wła", 4)).map(({ type, id }) => [type, id])).toEqual([
      ["knowledge", "book"], ["knowledge", "same-title"], ["inbox", "only-source"], ["inbox", "unprocessed"]
    ]);
  });

  it("filtruje i stronicuje całą kolekcję Działań przed utworzeniem strony", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "", updatedAt: "" }];
    state.goals = [{ id: "goal", title: "Grupa działań", outcome: "", kind: "custom", status: "active", visibility: "active", priority: "normal", areaId: "project" }];
    state.actions = Array.from({ length: 65 }, (_, index): GoalAction => ({ id: `action-${String(index).padStart(3, "0")}`, version: 1, goalId: "goal", areaId: "project", title: `Krok ${index}`, detail: "", status: "ready", position: index, isNext: false, pinnedToToday: false, scheduledFor: "2026-09-08", checklist: [] }));
    await repository.save(state);
    const first = await repository.loadPage({ workspaceId: "demo", collection: "actions", pageSize: 30, actionFilter: { view: "today", today: "2026-09-08" }});
    const second = await repository.loadPage({ workspaceId: "demo", collection: "actions", pageSize: 30, actionFilter: { view: "today", today: "2026-09-08" }, cursor: first.nextCursor });
    const third = await repository.loadPage({ workspaceId: "demo", collection: "actions", pageSize: 30, actionFilter: { view: "today", today: "2026-09-08" }, cursor: second.nextCursor });
    const ids = [...first.items, ...second.items, ...third.items].map((item) => item.id);
    expect(ids).toHaveLength(65);
    expect(new Set(ids).size).toBe(65);
    expect(third.nextCursor).toBeUndefined();
    expect(await repository.loadAction("action-064")).toMatchObject({ priority: "normal" });

    state.actions[64]!.priority = "high";
    await repository.save(state);
    const query = { workspaceId: "demo", collection: "actions", pageSize: 30, actionFilter: { view: "open", schedule: "today", today: "2026-09-08" } } as const;
    const promoted = await repository.loadPage(query);
    const next = await repository.loadPage({ ...query, cursor: promoted.nextCursor });
    const last = await repository.loadPage({ ...query, cursor: next.nextCursor });
    expect([...promoted.items, ...next.items, ...last.items].map((item) => item.id)).toEqual(["action-064", ...ids.slice(0, -1)]);
  });

  it("stronicuje szczegóły tygodnia w strefie Workspace z dokładnym pełnym licznikiem", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.workspaceTimezone = "Europe/Warsaw";
    state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "", updatedAt: "" }];
    state.goals = [{ id: "goal", title: "Grupa działań", outcome: "Rezultat", kind: "custom", status: "active", visibility: "active", priority: "normal", areaId: "project" }];
    state.actions = [
      { id: "action-1", version: 1, goalId: "goal", areaId: "project", title: "Krok 1", detail: "", status: "completed", position: 0, isNext: false, pinnedToToday: false, checklist: [], completedAt: "2026-09-27T22:30:00.000Z" },
      { id: "action-2", version: 1, goalId: "goal", areaId: "project", title: "Krok 2", detail: "", status: "completed", position: 1, isNext: false, pinnedToToday: false, checklist: [], completedAt: "2026-10-04T21:59:00.000Z" },
      { id: "action-outside", version: 1, goalId: "goal", areaId: "project", title: "Poza tygodniem", detail: "", status: "completed", position: 2, isNext: false, pinnedToToday: false, checklist: [], completedAt: "2026-10-04T22:30:00.000Z" }
    ];
    state.knowledge = [{ id: "knowledge-1", type: "note", title: "Notatka", detail: "Treść", createdAt: "2026-09-27T22:30:00.000Z" }];
    state.progressEntries = [
      { id: "progress-1", goalId: "goal", kind: "note", content: "Wniosek 1", createdAt: "2026-09-27T22:30:00.000Z" },
      { id: "progress-2", goalId: "goal", kind: "result", content: "Wniosek 2", createdAt: "2026-10-04T21:59:00.000Z" }
    ];
    await repository.save(state);
    const common = { periodStart: "2026-09-28", periodEndExclusive: "2026-10-05", periodTimeZone: "Europe/Warsaw" };
    const first = await repository.loadPage({ workspaceId: "demo", collection: "weekly-activity", pageSize: 1, activityKind: "actions", activityProjectId: "project", activityGoalId: "goal", ...common });
    const second = await repository.loadPage({ workspaceId: "demo", collection: "weekly-activity", pageSize: 1, activityKind: "actions", activityProjectId: "project", activityGoalId: "goal", ...common, cursor: first.nextCursor });
    const knowledge = await repository.loadPage({ workspaceId: "demo", collection: "weekly-activity", pageSize: 10, activityKind: "knowledge", ...common });
    const progress = await repository.loadPage({ workspaceId: "demo", collection: "weekly-activity", pageSize: 10, activityKind: "progress", ...common });

    expect(first.totalCount).toBe(2);
    expect([first.items[0]?.id, second.items[0]?.id]).toEqual(["action-1", "action-2"]);
    expect(knowledge.items.map((item) => item.id)).toEqual(["knowledge-1"]);
    expect(progress.items.map((item) => item.id)).toEqual(["progress-1", "progress-2"]);
  });

  it("filtruje książki po statusie i autorze przed paginacją", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.knowledge = [
      { id: "book-1", type: "resource", title: "Książka 1", detail: "Opis", resourceFormat: "book", resourceAuthor: "Ada Autor", readingStatus: "reading", updatedAt: "2026-09-01" },
      { id: "book-2", type: "resource", title: "Książka 2", detail: "Opis", resourceFormat: "book", resourceAuthor: "Ada Autor", readingStatus: "read", updatedAt: "2026-09-02" },
      { id: "book-3", type: "resource", title: "Książka 3", detail: "Opis", resourceFormat: "book", resourceAuthor: "Inny Autor", readingStatus: "reading", updatedAt: "2026-09-03" }
    ];
    await repository.save(state);
    const page = await repository.loadPage({ workspaceId: "demo", collection: "knowledge", pageSize: 1, resourceFormat: "book", readingStatus: "reading", searchText: "Ada Autor" });

    expect(page.items).toMatchObject([{ id: "book-1", readingStatus: "reading" }]);
    expect(page.nextCursor).toBeUndefined();
  });

  it("filtruje po Projekcie, grupy i widoczności przed kursorem oraz liczy pełny wynik", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "", updatedAt: "" }];
    state.goals = [{ id: "goal", title: "Grupa działań", outcome: "Rezultat", kind: "custom", status: "active", visibility: "active", priority: "normal", areaId: "project" }];
    state.actions = [{ id: "action", version: 1, goalId: "goal", title: "Działanie", detail: "", status: "ready", position: 0, isNext: false, pinnedToToday: false, checklist: [] }];
    state.knowledge = Array.from({ length: 120 }, (_, index) => ({ id: `item-${String(index).padStart(3, "0")}`, type: "note" as const, title: `Wpis ${index}`, detail: "", updatedAt: `2026-09-${String(Math.floor(index / 28) + 1).padStart(2, "0")}T00:00:00.000Z` }));
    state.knowledge.push({ id: "project-note", type: "note", title: "Poza pierwszą stroną", detail: "", updatedAt: "2026-12-01T00:00:00.000Z" });
    state.knowledge.push({ id: "goal-note", type: "note", title: "Grupa działań", detail: "", updatedAt: "2026-12-02T00:00:00.000Z" });
    state.knowledge.push({ id: "archived-note", type: "note", title: "Archiwum", detail: "", archivedAt: "2026-12-03T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z" });
    state.knowledgeLinks = [
      { id: "project-link", knowledgeItemId: "project-note", areaId: "project", meaning: "reference", createdAt: "" },
      { id: "goal-link", knowledgeItemId: "goal-note", actionId: "action", meaning: "reference", createdAt: "" }
    ];
    await repository.save(state);

    const projectPage = await repository.loadPage({ workspaceId: "demo", collection: "knowledge", pageSize: 1, projectId: "project", knowledgeVisibility: "active" });
    const nextProjectPage = await repository.loadPage({ workspaceId: "demo", collection: "knowledge", pageSize: 1, projectId: "project", knowledgeVisibility: "active", cursor: projectPage.nextCursor });
    const goalPage = await repository.loadPage({ workspaceId: "demo", collection: "knowledge", pageSize: 50, knowledgeGoalId: "goal", knowledgeVisibility: "active" });
    const archivedPage = await repository.loadPage({ workspaceId: "demo", collection: "knowledge", pageSize: 50, knowledgeVisibility: "archived" });

    const firstFifty = await repository.loadPage({ workspaceId: "demo", collection: "knowledge", pageSize: 50 });
    expect(firstFifty.items).toHaveLength(50);
    expect(firstFifty.kindCounts).toEqual({ note: 122 });
    expect(firstFifty.items[0].id).toBe("goal-note");
    expect(projectPage.totalCount).toBe(2);
    expect([...projectPage.items, ...nextProjectPage.items].map((item) => item.id).sort()).toEqual(["goal-note", "project-note"]);
    expect(goalPage.items.map((item) => item.id)).toEqual(["goal-note"]);
    expect(archivedPage.items.map((item) => item.id)).toEqual(["archived-note"]);
  });

  it("grupuje pełny wynik przed kursorem i używa daty dodania oraz ID", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.knowledge = [
      ...Array.from({ length: 60 }, (_, index) => ({ id: `note-${index}`, type: "note" as const, title: `Notatka ${index}`, detail: "", createdAt: new Date(Date.UTC(2026, 8, index + 1)).toISOString(), updatedAt: "2026-10-31" })),
      { id: "legacy", type: "note", title: "Starsza notatka bez daty", detail: "", updatedAt: "2026-12-01" },
      ...["a", "b", "c", "d"].map((id) => ({ id, type: "investigation" as const, title: `Poszukiwanie ${id}`, detail: "", createdAt: "2026-08-01" })),
      { id: "outside", type: "decision", title: "Poza Projektem", detail: "" },
      { id: "archived", type: "note", title: "Zarchiwizowane", detail: "", archivedAt: "2026-09-01" }
    ];
    state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "", updatedAt: "" }];
    state.goals = [{ id: "goal", title: "Grupa", outcome: "", kind: "custom", status: "active", visibility: "active", priority: "normal", areaId: "project" }];
    state.actions = [{ id: "action", version: 1, goalId: "goal", title: "Działanie", detail: "", status: "completed", position: 0, isNext: false, pinnedToToday: false, checklist: [] }];
    state.knowledgeLinks = state.knowledge.filter(({ id }) => id !== "outside").map(({ id }) => ({ id: `link-${id}`, knowledgeItemId: id, actionId: "action", meaning: "reference", createdAt: "" }));
    await repository.save(state);

    const query = { workspaceId: "demo", collection: "knowledge", pageSize: 50, projectId: "project", knowledgeGoalId: "goal" } as const;
    const first = await repository.loadPage(query);
    expect(first.items).toHaveLength(50);
    expect(first.items[0]?.id).toBe("legacy");
    const second = await repository.loadPage({ ...query, cursor: first.nextCursor });
    expect(second.items).toHaveLength(15);
    expect(new Set([...first.items, ...second.items].map(item => item.id)).size).toBe(65);
    expect(first.items.every((item) => item.id.startsWith("note-") || item.id === "legacy")).toBe(true);
    const expected = { items: ["note-59", "note-58", "note-57", "d", "c", "b"], counts: { note: 61, investigation: 4 } };
    const grouped = { ...query, knowledgeGrouped: true };
    const page = await repository.loadPage(grouped);
    expect(page.items.map(({ id }) => id)).toEqual(expected.items);
    expect(page.kindCounts).toEqual(expected.counts);
    expect(page.totalCount).toBe(65);
    expect(page.nextCursor).toBeUndefined();

    state.knowledge[0] = { ...state.knowledge[0], detail: "Zmieniona treść", updatedAt: "2026-12-02" };
    await repository.save(state);
    expect(await repository.loadPage(grouped)).toEqual(page);
  });

  it("odczytuje starszy snapshot i zachowuje rozszerzenia Wiedzy podczas migracji", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const state = structuredClone(emptyState);
    state.areas = [{ id: "library", name: "Czytelnia", preset: "reading", visibility: "active", createdAt: "now", updatedAt: "now" }];
    state.knowledge = [{ id: "book", type: "resource", title: "Książka", detail: "Opis", resourceFormat: "book", resourceAuthor: "Autor", readingStatus: "reading" }];
    localStorage.setItem("command-center-local-workspace-v2", JSON.stringify({ version: 5, savedAt: "now", state }));

    await expect(repository.load()).resolves.toMatchObject({ areas: [{ id: "library", preset: "reading" }], knowledge: [{ id: "book", resourceFormat: "book", resourceAuthor: "Autor", readingStatus: "reading" }] });
    await repository.save((await repository.load())!);
    expect(JSON.parse(localStorage.getItem("command-center-local-workspace-v2") ?? "{}")).toMatchObject({ version: 6 });
  });

  it("zapisuje ustawienia Przeglądu AI lokalnie i uzupełnia starszy stan wartościami domyślnymi", async () => {
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    await repository.save(structuredClone(emptyState));
    await repository.saveAIReviewSettings("demo", { windowDays: 7, cacheHours: 24 });
    await expect(repository.load()).resolves.toMatchObject({ aiReviewSettings: { windowDays: 7, cacheHours: 24 } });
    await expect(repository.loadCore("demo")).resolves.toMatchObject({ aiReviewSettings: { windowDays: 7, cacheHours: 24 } });
    await expect(repository.export()).resolves.toMatchObject({ state: { aiReviewSettings: { windowDays: 7, cacheHours: 24 } } });

    const stored = JSON.parse(localStorage.getItem("command-center-local-workspace-v2") ?? "{}") as { state: Record<string, unknown> };
    delete stored.state.aiReviewSettings;
    localStorage.setItem("command-center-local-workspace-v2", JSON.stringify(stored));
    await expect(repository.load()).resolves.toMatchObject({ aiReviewSettings: { windowDays: 28, cacheHours: 72 } });
  });
});
