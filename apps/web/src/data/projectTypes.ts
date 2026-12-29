import { getSupabase } from "../lib/supabase";
import { validProjectType } from "../domain/projectPresets";
import type { ProjectType } from "../domain/types";

export async function loadProjectFields(workspaceId: string) {
  const result = await getSupabase().from("areas").select("id,preset,project_type_id").eq("workspace_id", workspaceId);
  if (result.error?.code !== "42703") return result;
  // Older databases still have valid Reading and Study presets.
  const legacy = await getSupabase().from("areas").select("id,preset").eq("workspace_id", workspaceId);
  return { ...legacy, data: legacy.data?.map(row => ({ ...row, project_type_id: null })) };
}

export async function loadProjectTypes(workspaceId: string): Promise<ProjectType[]> {
  const { data, error } = await getSupabase().from("project_types")
    .select("id,name,description,preset,sectionOrder:section_order,defaultView:default_view,primary:primary_action,archived")
    .eq("workspace_id", workspaceId);
  if (error) return [];
  return (data ?? []).filter(validProjectType);
}

export async function saveProjectTypeRemote(workspaceId: string, value: ProjectType) {
  const { error } = await getSupabase().from("project_types").upsert({
    workspace_id: workspaceId, id: value.id, name: value.name.trim(), description: value.description,
    preset: value.preset, section_order: value.sectionOrder, default_view: value.defaultView,
    primary_action: value.primary, archived: value.archived
  }).select("id").single();
  if (error) throw new Error(error.message);
}
