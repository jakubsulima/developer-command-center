import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import { resolveKnowledgeProjectContexts } from "../domain/knowledge";
import type { AppState, KnowledgeItem } from "../domain/types";

export function useKnowledgeActions(state: AppState, items: KnowledgeItem[]) {
  const { mode, user } = useAuth();
  const ids = new Set(items.map(item => item.id));
  const sources = state.knowledgeLinks.filter(link => link.meaning === "source" && link.targetKnowledgeItemId && ids.has(link.targetKnowledgeItemId));
  for (const link of sources) ids.add(link.knowledgeItemId);
  const known = new Set(state.actions.map(action => action.id));
  const missing = [...new Set(state.knowledgeLinks.flatMap(link =>
    ids.has(link.knowledgeItemId) && link.actionId && !known.has(link.actionId) ? [link.actionId] : []
  ))].sort();
  const query = useQuery({
    queryKey: ["knowledge-actions", mode, user?.id, state.workspaceId, missing],
    enabled: mode === "supabase" && Boolean(user && state.workspaceId && missing.length),
    queryFn: async () => (await import("../data/supabaseWorkspaceRepository")).loadKnowledgeActions(state.workspaceId!, missing)
  });
  const actions = query.data?.length ? [...state.actions, ...query.data] : state.actions;
  const context = { ...state, actions };
  const contextFor = (id: string) => {
    const linked = [id, ...sources.filter(link => link.targetKnowledgeItemId === id).map(link => link.knowledgeItemId)];
    const projects = new Set(linked.flatMap(key => resolveKnowledgeProjectContexts(context, key).map(entry => entry.projectId)));
    const actionLinks = state.knowledgeLinks.filter(link => link.knowledgeItemId === id && link.actionId);
    const resultAction = actionLinks.filter(link => link.meaning === "result")
      .map(link => actions.find(action => action.id === link.actionId && !("trashedAt" in action && action.trashedAt)))
      .find(Boolean);
    const actionId = resultAction?.id ?? actionLinks[0]?.actionId;
    const linkedProjects = state.areas.filter(area => projects.has(area.id));
    const active = linkedProjects.filter(project => project.visibility === "active");
    return {
      projects: linkedProjects,
      resultAction,
      suggestedProjectId: active.length === 1 && !query.isFetching && !query.isError ? active[0].id : undefined,
      actionTitle: actionId && context.actions.find(action => action.id === actionId)?.title
    };
  };
  return { actions, query, contextFor };
}

export function useKnowledgeContexts(state: AppState, items: KnowledgeItem[]) {
  return useKnowledgeActions(state, items).contextFor;
}
