import { expect, it, vi } from "vitest";
import { recentKnowledgeIds, recentKnowledgeKey, rememberKnowledge } from "./recentKnowledge";

it("izoluje po koncie, trybie i przestrzeni oraz przechowuje tylko pięć ID", () => {
  const key = recentKnowledgeKey("demo", "a", "w")!;
  for (const id of ["1","2","3","4","5","6","5"]) rememberKnowledge(key, id);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(["5","6","4","3","2"]);
  for (const other of [["demo","b","w"],["demo","a","v"],["supabase","a","w"]]) {
    expect(recentKnowledgeIds(recentKnowledgeKey(other[0]!, other[1], other[2])!)).toEqual([]);
  }
});

it("toleruje blokadę pamięci", () => {
  const storage = vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw Error(); });
  try {
    rememberKnowledge("key", "n");
    expect(recentKnowledgeIds("key")).toEqual([]);
  } finally { storage.mockRestore(); }
});
