import { getSupabase } from "../lib/supabase";
import { validProjectType } from "../domain/projectPresets";
import type { ProjectType } from "../domain/types";

export async function loadProjectFields(workspaceId: string) {
  const current = await getSupabase().from("areas").select("id,preset,project_type_id,project_layout").eq("workspace_id", workspaceId);
  if (current.error?.code !== "42703") return { ...current, layoutUnavailable: false };
  const result = await getSupabase().from("areas").select("id,preset,project_type_id").eq("workspace_id", workspaceId);
  if (result.error?.code !== "42703") return { ...result, layoutUnavailable: true, data: result.data?.map(row => ({ ...row, project_layout: null })) };
  // Older databases still have valid Reading and Study presets.
  const legacy = await getSupabase().from("areas").select("id,preset").eq("workspace_id", workspaceId);
  return { ...legacy, layoutUnavailable: true, data: legacy.data?.map(row => ({ ...row, project_type_id: null, project_layout: null })) };
}

export async function loadProjectTypes(workspaceId: string): Promise<ProjectType[]> {
  const fields = "id,name,description,preset,sectionOrder:section_order,defaultView:default_view,primary:primary_action,archived";
  const current = await getSupabase().from("project_types").select(`${fields},layout:project_layout`).eq("workspace_id", workspaceId);
  const { data, error } = current.error?.code === "42703"
    ? await getSupabase().from("project_types").select(fields).eq("workspace_id", workspaceId) : current;
  if (error) return [];
  return (data ?? []).map(row => ({ ...row, layout: "layout" in row ? row.layout ?? undefined : undefined })).filter(validProjectType);
}

export async function saveProjectTypeRemote(workspaceId: string, value: ProjectType) {
  const { error } = await getSupabase().from("project_types").upsert({
    workspace_id: workspaceId, id: value.id, name: value.name.trim(), description: value.description,
    preset: value.preset, section_order: value.sectionOrder, default_view: value.defaultView,
    primary_action: value.primary, project_layout: value.layout, archived: value.archived
  }).select("id").single();
  if (error) throw new Error(error.message);
}
