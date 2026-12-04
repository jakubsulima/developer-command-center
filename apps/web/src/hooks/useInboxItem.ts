import { useQuery } from "@tanstack/react-query";
import { useStore } from "../app/useStore";
import type { InboxItem } from "../domain/types";

export function useInboxItem(id?: string, visibleItem?: InboxItem) {
  const { state, mode } = useStore();
  const knownItem = visibleItem ?? state.inbox.find((item) => item.id === id);
  const workspaceId = state.workspaceId;
  const query = useQuery({
    queryKey: ["inbox-item", workspaceId, id],
    enabled: mode === "supabase" && Boolean(id && workspaceId && !knownItem),
    queryFn: async () => id && workspaceId
      ? (await import("../data/supabaseWorkspaceRepository")).loadSupabaseInboxItem(workspaceId, id)
      : null
  });
  return { item: knownItem ?? query.data, query };
}
