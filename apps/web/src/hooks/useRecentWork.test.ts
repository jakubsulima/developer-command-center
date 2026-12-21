import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import { useRecentWork } from "./useRecentWork";

const { loadKnowledgeItem } = vi.hoisted(() => ({ loadKnowledgeItem: vi.fn() }));
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: "reader" } }) }));
vi.mock("../data/supabaseWorkspaceRepository", () => ({
  createSupabaseWorkspaceRepository: () => ({ loadKnowledgeItem }),
}));
const state = { ...emptyState, workspaceId: "workspace" };
vi.mock("../app/useStore", () => ({ useStore: () => ({ mode: "supabase", state }) }));

it("pokazuje skrót od razu i usuwa go po potwierdzeniu braku materiału", async () => {
  const recent = { path: "/knowledge/note", title: "Notatka" };
  localStorage.setItem("command-recent:reader:workspace", JSON.stringify(recent));
  loadKnowledgeItem.mockResolvedValueOnce(undefined);
  const { result } = renderHook(useRecentWork);
  expect(result.current).toEqual(recent);
  await waitFor(() => expect(result.current).toBeUndefined());
});
