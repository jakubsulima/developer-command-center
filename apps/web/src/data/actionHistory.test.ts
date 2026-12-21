import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { loadActionHistory } from "./actionHistory";

const mocks = vi.hoisted(() => ({ getSupabase: vi.fn() }));
vi.mock("../lib/supabase", () => mocks);

it("ogranicza historię do działania i pomija zapisy bez zmiany terminu lub statusu", async () => {
  const at = "2026-12-19T13:00:00Z";
  const client = createClient("https://example.test", "publishable-test-key", {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: async input => {
      const url = new URL(String(input));
      expect(url.searchParams.get("workspace_id")).toBe("eq.workspace");
      expect(url.searchParams.get("entity_ids")).toBe("cs.{step}");
      return Response.json([
        { command_name: "update_action_checked", summary_diff: { detail: "Notatka" } },
        { command_name: "update_action_checked", summary_diff: { scheduledFor: null } },
        { command_name: "set_action_status_checked", summary_diff: { from: "testing", to: "completed" } },
        { command_name: "undo_action_completion_checked", summary_diff: { to: "testing" } },
        { command_name: "update_action_checked", summary_diff: { scheduledFor: "2026-12-22" } }
      ].map(row => ({ ...row, occurred_at: at })));
    } }
  });
  mocks.getSupabase.mockReturnValue(client);
  expect(await loadActionHistory("workspace", "step")).toEqual([
    { kind: "schedule", date: null, at },
    { kind: "status", from: "testing", to: "completed", at },
    { kind: "status", from: "completed", to: "testing", at },
    { kind: "schedule", date: "2026-12-22", at }
  ]);
});
