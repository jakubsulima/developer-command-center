import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadProjectFields } from "./projectTypes";
import { isOperationRejected, OperationResponseError } from "../lib/operationFailure";
import {
  createAreaRemote, updateAreaRemote, captureRemote, completeReviewRemote, createGoalRemote, createActionRemote, createLearningGoalRemote, createProjectRemote, createRecurringTemplateRemote,
  decideAIProposalRemote, endFocusRemote, exportWorkspaceRemote, loadSupabaseState,
  recordLearningEvidenceRemote, resolveInboxRemote, setActionStatusRemote, undoActionCompletionRemote, setCommitmentStatusRemote, setEntityVisibilityRemote,
  setGoalVisibilityRemote, setInboxStatusRemote, setLearningGoalStatusRemote, setNextActionRemote, setRecurringStatusRemote,
  startFocusRemote, updateActionRemote, updateRecurringTemplateRemote, updateScratchpadRemote
} from "./supabaseRepository";

const { getClient } = vi.hoisted(() => ({ getClient: vi.fn() }));
vi.mock("../lib/supabase", () => ({ getSupabase: getClient }));

type Result = { data: unknown; error: { code?: string; message: string } | null };

function fakeClient(
  tableData: Record<string, unknown> = {},
  rpcData: Record<string, unknown> = {},
  selectResults: Record<string, Record<string, Result>> = {}
) {
  const calls: Array<{ kind: string; name: string; args?: unknown }> = [];
  const result = (data: unknown): Result => ({ data, error: null });
  const from = vi.fn((table: string) => {
    let response = result(Object.hasOwn(tableData, table) ? tableData[table] : []);
    const builder: Record<string, unknown> = {};
    builder.select = vi.fn((...args: unknown[]) => {
      calls.push({ kind: "select", name: table, args });
      const selected = selectResults[table]?.[String(args[0])];
      if (selected) response = selected;
      return builder;
    });
    for (const method of ["is", "in", "order", "limit", "eq"]) builder[method] = vi.fn((...args: unknown[]) => { calls.push({ kind: method, name: table, args }); return builder; });
    builder.update = vi.fn((args: unknown) => { calls.push({ kind: "update", name: table, args }); return builder; });
    builder.insert = vi.fn((args: unknown) => { calls.push({ kind: "insert", name: table, args }); return builder; });
    builder.maybeSingle = vi.fn(async () => response);
    builder.single = vi.fn(async () => response);
    builder.then = (resolve: (value: Result) => unknown) => Promise.resolve(response).then(resolve);
    builder.setResult = (next: Result) => { response = next; };
    return builder;
  });
  const rpc = vi.fn(async (name: string, args: unknown) => { calls.push({ kind: "rpc", name, args }); return result(rpcData[name] ?? {}); });
  return { from, rpc, calls };
}

const workspaceId = "10000000-0000-0000-0000-000000000001";
const projectId = "10000000-0000-0000-0000-000000000010";
const workItemId = "10000000-0000-0000-0000-000000000011";

describe("repozytorium Supabase", () => {
  beforeEach(() => { getClient.mockReset(); });

  it("przed migracją odrzuca zapis priorytetu bez wywołania starego polecenia edycji", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing function" } });
    getClient.mockReturnValue({ rpc });

    await expect(updateActionRemote(workItemId, 2, { priority: "high" })).rejects.toMatchObject({
      code: "PGRST202", message: "Priorytet Działania wymaga aktualizacji bazy danych."
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("update_action_with_priority_checked", {
      target_action_id: workItemId, expected_version: 2,
      action_changes: { priority: "high" }, command_idempotency_key: expect.any(String)
    });
  });

  it("zachowuje poprzednie polecenie dla edycji bez zmiany priorytetu", async () => {
    const client = fakeClient();
    getClient.mockReturnValue(client);

    await updateActionRemote(workItemId, 2, { title: "Nowy tytuł" });
    expect(client.rpc).toHaveBeenCalledExactlyOnceWith("update_action_checked", expect.objectContaining({
      target_action_id: workItemId, expected_version: 2, action_changes: { title: "Nowy tytuł" }
    }));
  });

  it.each([
    ["P0001", "goal_not_found", true],
    ["23503", "foreign key violation", true],
    ["42501", "permission denied", true],
    ["40003", "goal_not_found", false],
    ["08006", "connection failure", false],
    ["", "TypeError: Failed to fetch", false],
    [undefined, "goal_not_found", false]
  ] as const)("zachowuje rodzaj wyniku RPC %s (%s)", async (code, message, rejected) => {
    const client = fakeClient();
    client.rpc.mockResolvedValueOnce({ data: null, error: { code, message } });
    getClient.mockReturnValue(client);
    const error = await createActionRemote(workspaceId, workItemId, { title: "Krok" }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(OperationResponseError);
    expect(error).toMatchObject({ code, message: `Utworzenie Działania: ${message}` });
    expect(isOperationRejected(error)).toBe(rejected);
  });

  it("przesyła identyfikatory relacji używane przez optymistyczny stan klienta", async () => {
    const client = fakeClient();
    getClient.mockReturnValue(client);
    const links = [{ id: "client-link", knowledgeItemId: "book" }];
    await createActionRemote(workspaceId, workItemId, { title: "Czytaj", materialKnowledgeIds: ["book"] }, links);
    expect(client.rpc).toHaveBeenCalledWith("create_action_item", expect.objectContaining({ action_material_links: links }));
    await createGoalRemote(workspaceId, projectId, undefined, { title: "Zastosuj", outcome: "Rezultat", materialKnowledgeIds: ["book"] }, [], projectId, links);
    expect(client.rpc).toHaveBeenCalledWith("create_action_group", expect.objectContaining({ goal_material_links: links }));
  });

  it("buduje spójną projekcję Workspace z rekordów chronionych przez RLS", async () => {
    const client = fakeClient({
      workspace_members: { workspace_id: workspaceId },
      entities: [
        { id: projectId, type: "project", title: "Command" },
        { id: workItemId, type: "work_item", title: "Zbuduj przepływ" },
        { id: "goal", type: "learning_goal", title: "Testowanie" },
        { id: "skill", type: "skill", title: "Vitest" },
        { id: "note", type: "note", title: "Notatka" }
      ],
      projects: [{ entity_id: projectId, outcome: "Działający produkt", constraints_md: "Technologie: React", status: "shaped" }],
      requirements: [{ entity_id: "req", project_id: projectId, description: "RLS", status: "accepted" }],
      commitments: [{ id: "commitment", target_entity_id: projectId, status: "active", is_primary: true, effort_budget_minutes: 120 }],
      work_items: [{ entity_id: workItemId, primary_context_entity_id: projectId, description: "Opis", status: "in_progress", blocker: null }],
      inbox_items: [{ id: "inbox", kind: "text", raw_content: "Pomysł", status: "unprocessed", created_at: "2026-08-01T08:00:00Z" }],
      focus_sessions: [{ id: "session", work_item_id: workItemId, started_at: "2026-08-01T08:00:00Z", ended_at: null, scratchpad: "kontekst" }],
      context_checkpoints: [],
      learning_evidence: [],
      learning_goals: [{ entity_id: "goal", demonstration_criterion: "Napisz test", status: "shaped" }],
      skills: [{ entity_id: "skill" }],
      learning_goal_skills: [{ learning_goal_id: "goal", skill_id: "skill" }],
      ai_proposals: [{ id: "proposal", status: "pending", created_at: "2026-08-01T08:00:00Z" }],
      reviews: []
    });
    getClient.mockReturnValue(client);

    const state = await loadSupabaseState("user-1");
    expect(state.workspaceId).toBe(workspaceId);
    expect(state.projects[0]).toMatchObject({ name: "Command", technology: "React", primary: true, nextStep: "Zbuduj przepływ" });
    expect(state.focus).toMatchObject({ running: true, sessionId: "session", workItemId, scratchpad: "kontekst" });
    expect(state.learningGoals[0]).toMatchObject({ title: "Testowanie", skills: ["Vitest"] });
    expect(state.knowledge[0]).toMatchObject({ type: "note", title: "Notatka" });
  });

  it("zwraca czytelny błąd, gdy użytkownik nie ma Workspace", async () => {
    const client = fakeClient({ workspace_members: null });
    getClient.mockReturnValue(client);
    await expect(loadSupabaseState("user-without-workspace")).rejects.toThrow("brak danych");
  });

  it("odczytuje Workspace ze starszego schematu Inbox, zanim migracja zostanie wdrożona", async () => {
    const legacyInbox = [{ id: "legacy-inbox", kind: "text", raw_content: "Pomysł", status: "unprocessed", created_at: "2026-08-01T08:00:00Z" }];
    const client = fakeClient(
      { workspace_members: { workspace_id: workspaceId } },
      {},
      {
        inbox_items: {
          "id,kind,raw_content,status,created_at,snoozed_until,discarded_at,resolved_to_ids,reviewed_at,capture_source": { data: null, error: { code: "42703", message: "column inbox_items.snoozed_until does not exist" } },
          "id,kind,raw_content,status,created_at": { data: legacyInbox, error: null }
        }
      }
    );
    getClient.mockReturnValue(client);

    const state = await loadSupabaseState("user-1");

    expect(state.inbox).toEqual([expect.objectContaining({ id: "legacy-inbox", status: "unprocessed" })]);
    expect(client.calls.filter((call) => call.kind === "select" && call.name === "inbox_items")).toHaveLength(2);
  });

  it("realizuje wszystkie publiczne komendy zdalne i zachowuje ich wyniki", async () => {
    const client = fakeClient({ workspaces: { id: workspaceId, name: "Osobiste" } }, {
      capture_item: { id: "captured", kind: "link", raw_content: "https://example.com", created_at: "2026-08-01T08:00:00Z" },
      start_focus_session: { id: "session", started_at: "2026-08-01T08:00:00Z" },
      create_shaped_project: projectId,
      create_learning_goal: "goal"
    });
    getClient.mockReturnValue(client);

    expect(await captureRemote(workspaceId, "https://example.com", "link", "key")).toMatchObject({ id: "captured", kind: "link" });
    expect(await startFocusRemote(workspaceId, workItemId, "key")).toMatchObject({ id: "session", startedAt: expect.any(Number) });
    await endFocusRemote("session", "stopped", "stan", "akcja");
    await recordLearningEvidenceRemote(workspaceId, "session", { learningGoalId: "goal", title: "Próba", result: "supports", feedback: "OK" });
    await updateScratchpadRemote("session", "scratchpad");
    await resolveInboxRemote("captured");
    await decideAIProposalRemote("proposal", "approved");
    await decideAIProposalRemote("proposal", "rejected");
    await completeReviewRemote(workspaceId, "Decyzja");
    const reviewKey = "10000000-0000-0000-0000-000000000090";
    const reviewSnapshot = {
      version: 1 as const,
      period: { startDate: "2026-09-21", endDateExclusive: "2026-09-28", timeZone: "Europe/Warsaw" },
      metrics: { completedActions: 1, knowledgeAdded: 0, progressUpdates: 0 },
      summary: "Decyzja tygodnia",
      note: "Najpierw testy.",
      plan: { startDate: "2026-09-28", endDateExclusive: "2026-10-05", selectedGoals: [], includeStandalone: false, actions: [] }
    };
    await completeReviewRemote(workspaceId, "Decyzja tygodnia", { selectedGoalIds: [] }, 3, reviewKey, {
      periodStart: "2026-09-21", periodEndExclusive: "2026-09-28", workspaceTimezone: "Europe/Warsaw", snapshot: reviewSnapshot
    });
    await setEntityVisibilityRemote(projectId, "archived");
    await setInboxStatusRemote("captured", "snoozed", "2026-08-02T08:00:00Z");
    await setCommitmentStatusRemote(projectId, "released");
    await setLearningGoalStatusRemote("goal", "abandoned", "Zmiana kierunku");
    await createActionRemote(workspaceId, "action", { title: "Krok", goalId: "goal" });
    await setActionStatusRemote("action", 1, "completed");
    await undoActionCompletionRemote({ actionId: "action", goalId: "goal", expectedVersion: 2, restoreStatus: "ready", restoreIsNext: true, commandId: "undo-command" });
    await setNextActionRemote("goal", "action");
    await setGoalVisibilityRemote("goal", "archived");
    await createRecurringTemplateRemote(workspaceId, { id: "series", title: "Przegląd", detail: "", timezone: "Europe/Warsaw", startsOn: "2026-08-05", rule: { unit: "week", interval: 1 }, missedPolicy: "skip_missed", status: "active", checklist: [], skippedOccurrenceCount: 0, createdAt: "2026-08-05T00:00:00Z", updatedAt: "2026-08-05T00:00:00Z" });
    await updateRecurringTemplateRemote("series", { title: "Nowy przegląd" }, true, "2026-08-05");
    await setRecurringStatusRemote("series", "paused");
    expect(await createProjectRemote(workspaceId, { title: "P", outcome: "O", technology: "T", firstWorkItemTitle: "W", firstWorkItemDescription: "D" }, "key")).toBe(projectId);
    expect(await createLearningGoalRemote(workspaceId, { title: "G", criterion: "C", skill: "S" }, "key")).toBe("goal");

    expect(client.calls.filter((call) => call.kind === "rpc").map((call) => call.name)).toEqual(expect.arrayContaining([
      "capture_item", "start_focus_session", "end_focus_session", "record_learning_evidence", "resolve_inbox_item",
      "approve_ai_proposal", "reject_ai_proposal", "complete_weekly_review", "complete_weekly_review_v3", "create_shaped_project", "create_learning_goal",
      "set_entity_visibility", "set_inbox_item_status", "set_commitment_status", "set_learning_goal_status",
      "create_action_item", "set_next_action_checked", "set_goal_visibility_checked", "create_recurring_action_template",
      "update_recurring_action_template", "set_recurring_action_template_status", "set_action_status_checked", "undo_action_completion_checked"
    ]));
    expect(client.rpc).toHaveBeenCalledWith("set_inbox_item_status", expect.objectContaining({
      target_inbox_item_id: "captured", target_status: "snoozed", target_snoozed_until: "2026-08-02T08:00:00Z"
    }));
    expect(client.rpc).toHaveBeenCalledWith("undo_action_completion_checked", expect.objectContaining({
      target_action_id: "action", target_goal_id: "goal", expected_version: 2, restore_status: "ready",
      restore_is_next: true, command_idempotency_key: "undo-command"
    }));
    expect(client.rpc).toHaveBeenCalledWith("complete_weekly_review_v3", expect.objectContaining({
      target_workspace_id: workspaceId,
      target_review_id: reviewKey,
      command_idempotency_key: reviewKey,
      period_start: "2026-09-21",
      period_end_exclusive: "2026-09-28",
      review_timezone: "Europe/Warsaw",
      review_snapshot: reviewSnapshot
    }));
  });

  it("eksportuje wszystkie tabele Workspace w wersjonowanej kopercie", async () => {
    const client = fakeClient({ workspaces: { id: workspaceId, name: "Osobiste" }, entities: [{ id: projectId }] });
    getClient.mockReturnValue(client);
    const exported = await exportWorkspaceRemote(workspaceId);
    expect(exported).toMatchObject({ format: "developer-command-center/export", version: 1, workspace: { id: workspaceId } });
    expect(exported.tables).toHaveProperty("entities");
    expect(exported.tables).toHaveProperty("activity_events");
  });
});

it("zachowuje szablon i wyłącza edycję układu przed migracją", async () => {
  const client = fakeClient({ areas: [{ id: "p", preset: "study", project_type_id: "template" }] }, {}, {
    areas: { "id,preset,project_type_id,project_layout": { data: null, error: { code: "42703", message: "missing column" } } }
  });
  getClient.mockReturnValue(client);
  expect(await loadProjectFields("workspace")).toMatchObject({
    layoutUnavailable: true, data: [{ id: "p", preset: "study", project_type_id: "template", project_layout: null }]
  });
});

it("zapisuje układ razem z Projektem i rozróżnia pominięcie od resetu", async () => {
  const client = fakeClient({ areas: { id: "p" } });
  getClient.mockReturnValue(client);
  await createAreaRemote("workspace", "p", "Badania", undefined, undefined, [], "study", undefined, { books: true });
  await updateAreaRemote("p", { name: "Kursy" });
  await updateAreaRemote("p", { layout: null });
  const writes = client.calls.filter(item => item.kind === "insert" || item.kind === "update");
  expect(writes[0]?.args).toMatchObject({ name: "Badania", project_layout: { books: true } });
  expect(writes[1]?.args).not.toHaveProperty("project_layout");
  expect(writes[2]?.args).toHaveProperty("project_layout", null);
});
