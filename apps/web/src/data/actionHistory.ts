import { getSupabase } from "../lib/supabase";
import type { ActionChangeEvent, ActionStatus } from "../domain/types";
import { actionStatusLabels } from "../domain/labels";

function isStatus(value: unknown): value is ActionStatus {
  return typeof value === "string" && Object.hasOwn(actionStatusLabels, value);
}

export async function loadActionHistory(workspaceId: string, actionId: string) {
  const events: ActionChangeEvent[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getSupabase().from("activity_events")
      .select("command_name,occurred_at,summary_diff")
      .eq("workspace_id", workspaceId).contains("entity_ids", [actionId])
      .in("command_name", ["set_action_status_checked", "set_action_status_review_checked", "undo_action_completion_checked", "update_action_checked"])
      .order("occurred_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + pageSize - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      const diff = row.summary_diff;
      if (!diff || typeof diff !== "object" || Array.isArray(diff)) continue;
      const at = row.occurred_at;
      if (row.command_name === "update_action_checked") {
        const date = diff.scheduledFor;
        if (date === null || (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date))) {
          events.push({ kind: "schedule", date, at });
        }
      } else {
        const from = row.command_name === "undo_action_completion_checked" ? "completed" : diff.from;
        if (isStatus(from) && isStatus(diff.to) && from !== diff.to) events.push({ kind: "status", from, to: diff.to, at });
      }
    }
    if (!data || data.length < pageSize) return events;
  }
}
