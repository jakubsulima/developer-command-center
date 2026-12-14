import { useQuery } from "@tanstack/react-query";
import { useStore } from "../app/useStore";
import { findKnowledgeSuggestions } from "../data/knowledgeDiscovery";
import { actionProjectId } from "../domain/actionGroups";
import { navigationCardId, type NavigationBreadcrumb } from "../domain/navigation";
import { routeForEntity } from "../domain/routes";
import type { GoalAction } from "../domain/types";
import { t } from "../i18n/language";
import { NavigationLink } from "./ContextNavigation";

export function StartActionSource({ action, navigation, recentPath }: {
  action: GoalAction;
  navigation: { breadcrumbs: NavigationBreadcrumb[]; returnTo: string; returnLabel: string };
  recentPath?: string;
}) {
  const { state, mode } = useStore();
  const projectId = actionProjectId(state, action);
  const ids = state.knowledgeLinks.filter(link => link.actionId === action.id && ["material", "reference"].includes(link.meaning))
    .sort((a, b) => Number(b.meaning === "material") - Number(a.meaning === "material") || a.id.localeCompare(b.id))
    .map(link => link.knowledgeItemId);
  const revision = state.knowledge.map(item => [item.id, item.version, item.archivedAt, item.trashedAt]);
  const source = useQuery({
    queryKey: ["start-source", mode, state.workspaceId, action.id, projectId, ids, revision, state.knowledgeLinks.map(link => link.id)],
    enabled: Boolean((mode === "demo" || state.workspaceId) && (ids.length || projectId)),
    retry: false,
    queryFn: async () => {
      const records = mode === "demo" || !ids.length ? state.knowledge
        : await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(ids);
      const byId = new Map(records.map(item => [item.id, item]));
      const direct = ids.map(id => byId.get(id))
        .find(item => item && !item.archivedAt && !item.trashedAt && (item.type === "resource" || item.type === "note"));
      if (direct) return { item: direct, direct: true };
      if (!projectId || !state.areas.some(area => area.id === projectId && area.visibility === "active")) return null;
      const resources = await findKnowledgeSuggestions(state, mode, { projectId });
      return resources.length === 1 && resources[0] ? { item: resources[0], direct: false } : null;
    }
  });
  if (!source.data || source.isFetching || source.isError) return null;
  const { item, direct } = source.data;
  const to = routeForEntity({ type: "knowledge", id: item.id });
  if (to === recentPath || item.archivedAt || item.trashedAt) return null;
  return <NavigationLink {...navigation} className="start-source" to={to} sourceCardId={navigationCardId("action", action.id)}>
    <small>{t("Do tego Działania")} · {direct ? t("Powiązane bezpośrednio") : t("Jedyny Materiał w Projekcie")}</small>
    <strong>{item.title}</strong>
  </NavigationLink>;
}
