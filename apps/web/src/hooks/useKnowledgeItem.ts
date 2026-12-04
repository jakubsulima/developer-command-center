import { useQuery } from "@tanstack/react-query";
import { useStore } from "../app/useStore";
import { useAuth } from "../auth/useAuth";
import { createLocalWorkspaceRepository } from "../data/localWorkspaceRepository";
import type { KnowledgeItem } from "../domain/types";

export function useKnowledgeItem(id?: string, visibleItem?: KnowledgeItem) {
  const { state, loading } = useStore();
  const { mode, user } = useAuth();
  const knownItem = visibleItem ?? state.knowledge.find((item) => item.id === id);
  const query = useQuery({
    queryKey: ["knowledge-item", id, mode, state.workspaceId, user?.id],
    enabled: Boolean(id && !knownItem && !loading),
    queryFn: async () => {
      if (!id) return null;
      const repository = mode === "demo" ? createLocalWorkspaceRepository()
        : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository();
      return await repository.loadKnowledgeItem(id) ?? null;
    }
  });
  return { item: knownItem ?? query.data, query };
}
