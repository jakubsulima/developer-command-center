import { describe, expect, it } from "vitest";
import { emptyState } from "../data/empty";
import { resolveKnowledgeProjectContexts, resolveKnowledgeRelations, validateKnowledgeTarget } from "./knowledge";

describe("Knowledge Module", () => {
  it("validates exact targets, self-links, duplicates, and target existence", () => {
    const state = {
      ...structuredClone(emptyState),
      areas: [{ id: "project", name: "Projekt", visibility: "active" as const, createdAt: "now", updatedAt: "now" }],
      knowledge: [{ id: "note", type: "note" as const, title: "Notatka", detail: "" }]
    };
    expect(validateKnowledgeTarget(state, "note", "note", { kind: "project", id: "project" }, "reference")).toBe(true);
    expect(() => validateKnowledgeTarget(state, "note", "note", { kind: "knowledge", id: "note" }, "reference")).toThrow("knowledge_self_link_not_allowed");
    expect(() => validateKnowledgeTarget(state, "note", "note", { kind: "goal", id: "missing" }, "reference")).toThrow("goal_not_found");
  });

  it("resolves incoming and outgoing links and derives Project contexts without recursive knowledge propagation", () => {
    const state = {
      ...structuredClone(emptyState),
      areas: [{ id: "project", name: "Projekt", visibility: "active" as const, createdAt: "now", updatedAt: "now" }],
      goals: [{ id: "goal", title: "Grupa działań", outcome: "", kind: "custom" as const, status: "active" as const, visibility: "active" as const, priority: "normal" as const, areaId: "project" }],
      knowledge: [{ id: "note", type: "note" as const, title: "Notatka", detail: "" }, { id: "source", type: "resource" as const, title: "Źródło", detail: "" }],
      knowledgeLinks: [
        { id: "goal-link", knowledgeItemId: "note", goalId: "goal", meaning: "reference" as const, createdAt: "2026-08-02" },
        { id: "incoming", knowledgeItemId: "source", targetKnowledgeItemId: "note", meaning: "material" as const, createdAt: "2026-08-01" }
      ]
    };
    expect(resolveKnowledgeRelations(state, "note").incoming.map((relation) => relation.label)).toEqual(["Źródło"]);
    expect(resolveKnowledgeProjectContexts(state, "note")).toEqual([{ projectId: "project", source: "goal", sourceId: "goal" }]);
  });
});

it("przyjmuje zwykły Materiał, odrzuca Notatkę, Kosz i drugie źródło", () => {
  const state = structuredClone(emptyState);
  state.knowledge = [
    { id: "n", type: "note", title: "Notatka", detail: "" },
    { id: "a", type: "resource", title: "Artykuł", detail: "" },
    { id: "b", type: "resource", title: "Film", detail: "", trashedAt: "now" }
  ];
  const validate = (id: string) => validateKnowledgeTarget(state, "note", "note", { kind: "knowledge", id }, "source");
  expect(validate("a")).toBe(true);
  expect(() => validate("n")).toThrow("knowledge_source_requires_note_and_material");
  expect(() => validate("b")).toThrow("knowledge_target_trashed");
  state.knowledgeLinks.push({ id: "link", knowledgeItemId: "note", meaning: "source", targetKnowledgeItemId: "b", createdAt: "now" });
  expect(() => validate("a")).toThrow("knowledge_source_already_linked");
});

import { relatedKnowledge } from "../data/knowledgeDiscovery";
it("szuka w całym Projekcie po słowach i daje pierwszeństwo URL", async () => {
  const state = structuredClone(emptyState);
  state.areas.push({ id:"p", name:"P", visibility:"active", createdAt:"", updatedAt:"" });
  for (let i=0;i<80;i++) {
    state.knowledge.push({ id:String(i), type:"resource", title:i===79 ? "Inny" : "Łącza", detail:"", sourceUrl:i===79 ? "HTTPS://EXAMPLE.COM:443" : i===0 ? "https://example.com/" : undefined, archivedAt:i===1 ? "now" : undefined });
    state.knowledgeLinks.push({id:String(i), knowledgeItemId:String(i), meaning:"reference", areaId:"p", createdAt:""});
  }
  state.knowledgeLinks.push({id:"link",knowledgeItemId:"0",targetKnowledgeItemId:"10",meaning:"reference",createdAt:""});
  expect((await relatedKnowledge(state,"demo",state.knowledge[0])).map(k=>k.id)).toEqual(["79","11","12"]);
});
