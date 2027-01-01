import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import { selectLocalContextData } from "../domain/aiContext";
import { MemoryRouter } from "react-router-dom";
import { AIContextExport } from "./AIContextExport";

const { loadContextData } = vi.hoisted(() => ({ loadContextData: vi.fn() }));
const state = structuredClone(emptyState);
state.areas = [{ id: "project", name: "Project", description: "Current context", visibility: "active", createdAt: "2026-10-01", updatedAt: "2026-10-02" }];
state.knowledge = [{ id: "source", type: "resource", title: "Reference", detail: "Source content" }];
state.knowledgeLinks = [{ id: "link", knowledgeItemId: "source", areaId: "project", meaning: "reference", createdAt: "2026-10-01" }];
vi.mock("../auth/useAuth", () => ({useAuth:()=>({user:{id:"u"}})}));
vi.mock("../app/useStore", () => ({ useStore: () => ({ state, mode: "demo" }) }));
vi.mock("../data/aiContextRepository", () => ({ loadContextData }));

beforeEach(() => {
  loadContextData.mockReset().mockImplementation((_state, _mode, request) => Promise.resolve(selectLocalContextData(state, request)));
});
function renderExport() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><AIContextExport target={{ type: "project", id: "project" }} /></MemoryRouter></QueryClientProvider>);
}
it("copies the exact preview without changing its timestamp and allows excluding individual sources", async () => {
  const user = userEvent.setup();
  const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  renderExport();
  await user.click(screen.getByRole("button", { name: "Przekaż kontekst do AI" }));
  await screen.findByText("Kompletny pakiet w wybranym zakresie.");
  await user.type(screen.getByLabelText("Co AI ma pomóc zrobić?"), "Help choose a step");
  const preview = screen.getByLabelText("Podgląd finalnej treści") as HTMLTextAreaElement;
  expect(preview.value).toMatch(/^Help choose a step/);
  expect(preview.value).not.toMatch(/Workspace|Source content|project:project/);
  expect(screen.getByRole("checkbox", { name: "Postęp" })).not.toBeChecked();
  await user.click(screen.getByRole("button", { name: "Kopiuj" }));
  expect(copy).toHaveBeenCalledWith(preview.value);
  await user.click(screen.getByRole("checkbox", { name: "Wiedza" }));
  await waitFor(() => expect(screen.getByLabelText<HTMLTextAreaElement>("Podgląd finalnej treści").value).toContain("Source content"));
  await user.selectOptions(screen.getByLabelText("Format"), "full");
  expect(screen.getByLabelText<HTMLTextAreaElement>("Podgląd finalnej treści").value).toContain("project:project");
  await user.selectOptions(screen.getByLabelText("Format"), "json");
  const jsonPreview = screen.getByLabelText<HTMLTextAreaElement>("Podgląd finalnej treści");
  const before = jsonPreview.value;
  expect(JSON.parse(before).intent).toBe("Help choose a step");
  await user.click(screen.getByRole("button", { name: "Kopiuj" }));
  expect(copy).toHaveBeenCalledWith(before);
  await screen.findByText("Skopiowano pakiet.");
  expect(jsonPreview.value).toBe(before);
  await user.click(screen.getByText("Źródła pakietu (2)"));
  expect(screen.getByRole("checkbox", { name: /^Project$/ })).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: "Reference" }));
  expect(JSON.parse(jsonPreview.value).sources.map((source: { key: string }) => source.key)).toEqual(["project:project"]);
  copy.mockRestore();
});
it("offers retry for a failed fresh read and then builds the current package", async () => {
  loadContextData.mockRejectedValueOnce(new Error("Read unavailable"));
  const user = userEvent.setup();
  renderExport();
  await user.click(screen.getByRole("button", { name: "Przekaż kontekst do AI" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Read unavailable");
  expect(screen.queryByRole("button", { name: "Kopiuj" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  await waitFor(() => expect((screen.getByLabelText("Podgląd finalnej treści") as HTMLTextAreaElement).value).toContain("Current context"));
});

it("łączy ustalenie, rezultat i blokadę ze źródłami, czyści wynik po wykluczeniu", async () => {
  const user = userEvent.setup();
  const data = selectLocalContextData(state,{target:{type:"project",id:"project"},selection:{includeProject:true,includeGoal:true,includeKnowledge:true,includeProgress:true,extraKnowledgeIds:[],excludedSourceIds:[]}});
  loadContextData.mockResolvedValue({
    ...data,knowledge:[{id:"d",type:"decision",title:"Wybór",detail:"Wariant A"},{id:"r",type:"artifact",title:"Wynik",detail:"Raport"}],
    actions:[{id:"a",title:"Publikacja",status:"blocked",detail:"",blocker:"Brak zgody",checklist:[]}]
  });
  renderExport();
  await user.click(screen.getByText("Przekaż kontekst do AI"));
  await user.click(screen.getByRole("checkbox", { name: "Wiedza" }));
  await user.click(await screen.findByText("Podsumuj"));
  expect(await screen.findByText("Wybór · Wariant A")).toBeVisible();
  expect(screen.getByText("Publikacja · Brak zgody")).toBeVisible();
  for (const [label,path] of [["Wybór","knowledge/d"],["Wynik","knowledge/r"],["Publikacja","actions/a"]]) {
    expect(screen.getByRole("link",{name:"Otwórz · "+label})).toHaveAttribute("href","/"+path);
  }
  await user.click(screen.getByText("Źródła pakietu (4)"));
  await user.click(screen.getByRole("checkbox",{name:"Wybór"}));
  expect(screen.queryByText("Publikacja · Brak zgody")).toBeNull();
  await user.click(screen.getByText("Podsumuj"));
  expect(await screen.findByText("Wynik · Raport")).toBeVisible();
  expect(screen.queryByText("Wybór · Wariant A")).toBeNull();
});

it("keeps edited prompts and applies field and action choices across export formats", async () => {
  const user = userEvent.setup();
  loadContextData.mockImplementation((_state, _mode, request) => Promise.resolve(selectLocalContextData({
    ...state,
    actions: [{id:"a",version:1,areaId:"project",title:"Publish",detail:"Release",status:"ready",position:0,isNext:true,pinnedToToday:false,checklist:[{id:"check",title:"Check",completed:false}]}],
    knowledge:[{...state.knowledge[0],sourceUrl:"https://example.com"}],
  },request)));
  renderExport();
  await user.click(screen.getByText("Przekaż kontekst do AI"));
  const preview = () => screen.getByLabelText<HTMLTextAreaElement>("Podgląd finalnej treści").value;
  const preset = screen.getByLabelText("Cel rozmowy");
  await user.type(screen.getByLabelText("Co AI ma pomóc zrobić?"),"My draft");
  await user.selectOptions(preset,"Ułóż plan");
  expect(preview()).toContain("Zaproponuj do pięciu kroków");
  await user.selectOptions(preset,"Własne polecenie");
  expect(preview()).toMatch(/^My draft/);
  await user.click(screen.getByLabelText("Wiedza"));
  await waitFor(()=>expect(preview()).toContain("https://example.com"));
  await user.selectOptions(screen.getByLabelText("Format"),"details");
  expect(preview()).toContain("- [ ] Check");
  expect(preview()).not.toContain("project:project");
  await user.click(screen.getByText("Pola w eksporcie"));
  for (const label of ["Listy kroków i kryteria","Treść materiałów z Wiedzy","Adresy źródeł z Wiedzy"]) {
    await user.click(screen.getByLabelText(label));
  }
  expect(preview()).not.toMatch(/Check|Source content|example.com/);
  expect(screen.queryByText("Podsumuj")).toBeNull();
  expect(preview()).toContain("Reference");
  await user.click(screen.getByLabelText("Działania"));
  await user.selectOptions(screen.getByLabelText("Format"),"json");
  expect(preview()).not.toMatch(/Publish|Source content|example.com/);
  expect(JSON.parse(preview()).sections).toHaveLength(2);
});
