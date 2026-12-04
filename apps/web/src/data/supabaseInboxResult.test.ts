import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import type { InboxItem } from "../domain/types";
import type { Database } from "../lib/database.types";
import { loadSupabaseInboxResult } from "./supabaseWorkspaceRepository";

const mocks = vi.hoisted(() => ({ getSupabase: vi.fn() }));
vi.mock("../lib/supabase", () => mocks);

const workspaceId = "00000000-0000-4000-8000-000000000001";
const inboxId = "00000000-0000-4000-8000-000000000002";
const olderResult = "00000000-0000-4000-8000-000000000003";
const newerResult = "00000000-0000-4000-8000-000000000004";
const source: InboxItem = { id: inboxId, kind: "text", content: "", status: "resolved", createdAt: "2026-10-01" };
const mockFetch = (fetch: typeof globalThis.fetch) => {
  mocks.getSupabase.mockReturnValue(createClient<Database>("https://example.test", "publishable-test-key", {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch }
  }));
};

it.each([
  { createdAt: "2026-11-02T10:00:00Z", reusedAt: "2026-11-01T10:00:00Z", expected: { type: "action", id: newerResult } },
  { createdAt: "2026-11-01T10:00:00Z", reusedAt: "2026-11-02T10:00:00Z", expected: { type: "knowledge", id: olderResult } }
])("resolves the most recent historical Inbox result from its stored event", async ({ createdAt, reusedAt, expected }) => {
  mockFetch(async (input, init) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").at(-1);
    if (table === "get_action_item") {
      expect(JSON.parse(String(init?.body))).toEqual({ target_action_id: newerResult });
      return Response.json({ id: newerResult });
    }
    expect(url.searchParams.get("workspace_id")).toBe(`eq.${workspaceId}`);
    if (table === "activity_events") {
      if (url.searchParams.get("command_name") === "eq.triage_inbox_intent") {
        expect(url.searchParams.get("summary_diff->>inboxItemId")).toBe(`eq.${inboxId}`);
        return Response.json([{ entity_ids: [newerResult], occurred_at: createdAt }]);
      }
      expect(url.searchParams.get("entity_ids")).toBe(`cs.{${inboxId}}`);
      return Response.json([{ entity_ids: [inboxId, olderResult], occurred_at: reusedAt }]);
    }
    const id = url.searchParams.get("id");
    if (table === "actions" && id === `eq.${newerResult}`) return Response.json([{ id: newerResult }]);
    if (table === "entities" && id === `eq.${olderResult}`) return Response.json([{ type: "resource" }]);
    return Response.json([]);
  });
  await expect(loadSupabaseInboxResult(workspaceId, { ...source, resolvedToIds: [olderResult] })).resolves.toEqual(expected);
});

it.each(["actions", "goals"] as const)("omits unavailable Inbox results in %s", async (destinationTable) => {
  mockFetch(async (input) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").at(-1);
    if (table === "get_action_item") return Response.json(null);
    if (table === "activity_events" && url.searchParams.get("command_name") === "eq.triage_inbox_intent") {
      return Response.json([{ entity_ids: [newerResult], occurred_at: "2026-11-02T10:00:00Z" }]);
    }
    if (table === destinationTable) {
      if (table === "goals" && url.searchParams.get("trashed_at") === "is.null") return Response.json([]);
      return Response.json([{ id: newerResult }]);
    }
    return Response.json([]);
  });
  await expect(loadSupabaseInboxResult(workspaceId, source)).resolves.toBeNull();
});
