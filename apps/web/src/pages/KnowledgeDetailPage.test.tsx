import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import { KnowledgeDetailPage } from "./KnowledgeDetailPage";

const mocks = vi.hoisted(() => ({ store: vi.fn(), loadItem: vi.fn(), loadItems: vi.fn(), loadPage: vi.fn(), createKnowledge: vi.fn(), updateKnowledge: vi.fn(), linkKnowledge: vi.fn(), unlinkKnowledge: vi.fn(), setVisibility: vi.fn() }));
vi.mock("../app/useStore", () => ({ useStore: mocks.store }));
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: "user" }, mode: "supabase" }) }));
vi.mock("../components/AppShell", async () => ({
  AppShell: (await import("../test/CreationTestShell")).CreationTestShell,
  PageHeading: ({ action }: { action: import("react").ReactNode }) => action
}));
vi.mock("../components/action-feedback-context", async (importOriginal) => ({ ...await importOriginal<typeof import("../components/action-feedback-context")>(), useActionFeedback: () => ({ notifyUndo: vi.fn(), notifySuccess: vi.fn() }) }));
vi.mock("../data/supabaseWorkspaceRepository", () => ({ createSupabaseWorkspaceRepository: () => ({
  loadKnowledgeItem: mocks.loadItem, loadKnowledgeItems: mocks.loadItems,
  loadPage: mocks.loadPage
}) }));

beforeEach(() => {
  mocks.loadItems.mockReset();
  mocks.loadPage.mockReset().mockResolvedValue({ items: [] });
  mocks.createKnowledge.mockReset().mockResolvedValue(undefined);
  mocks.updateKnowledge.mockReset().mockResolvedValue(undefined);
  mocks.linkKnowledge.mockReset().mockResolvedValue(undefined);
  mocks.unlinkKnowledge.mockReset().mockResolvedValue(undefined);
  mocks.setVisibility.mockReset().mockResolvedValue(undefined);
  mocks.store.mockReturnValue({ mode: "supabase", loading: false, state: {
    ...structuredClone(emptyState), workspaceId: "workspace",
    knowledge: [{ id: "note", type: "note", title: "Wniosek", detail: "Treść" }],
    knowledgeLinks: [{ id: "source", knowledgeItemId: "note", targetKnowledgeItemId: "book-outside-page", meaning: "source", createdAt: "2026-09-26" }]
  }, createKnowledge: mocks.createKnowledge, updateKnowledge: mocks.updateKnowledge, linkKnowledge: mocks.linkKnowledge, unlinkKnowledge: mocks.unlinkKnowledge, setVisibility: mocks.setVisibility });
});

function renderKnowledge(path = "/knowledge/note") {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><Routes><Route path="/knowledge/:knowledgeId" element={<KnowledgeDetailPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
}

it("pobiera źródłową książkę spoza początkowej strony przy bezpośrednim wejściu", async () => {
  mocks.loadItems.mockResolvedValue([{ id: "book-outside-page", type: "resource", title: "Źródłowa książka", detail: "", resourceFormat: "book" }]);
  renderKnowledge();
  expect(await screen.findByRole("link", { name: "Źródło: Źródłowa książka" })).toHaveAttribute("href", "/knowledge/book-outside-page");
  expect(mocks.loadItems).toHaveBeenCalledWith(["book-outside-page"]);
});

it("po błędzie pozwala ponownie pobrać źródło", async () => {
  mocks.loadItems.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([{ id: "book-outside-page", type: "resource", title: "Źródłowa książka", detail: "" }]);
  renderKnowledge();
  const retry = await screen.findByRole("button", { name: "Spróbuj ponownie" });
  await userEvent.click(retry);
  expect(await screen.findByRole("link", { name: "Źródło: Źródłowa książka" })).toBeInTheDocument();
});

it("odłącza źródło tylko w żądaniu zapisu zmiany rodzaju", async () => {
  mocks.loadItems.mockResolvedValue([{ id: "book-outside-page", type: "resource", title: "Źródłowa książka", detail: "" }]);
  mocks.updateKnowledge.mockRejectedValueOnce(new Error("Zapis odrzucony"));
  renderKnowledge();
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Edytuj" }));
  expect(screen.getByRole("dialog", { name: "Edycja Wiedzy" })).toBeVisible();
  expect(screen.getByText(/Jeśli ta notatka opisuje/)).toBeVisible();
  expect(screen.getByLabelText("Rodzaj")).toHaveValue("note");
  await user.selectOptions(screen.getByLabelText("Rodzaj"), "resource");
  expect(screen.getByLabelText("To książka")).not.toBeChecked();
  const approve = screen.getByRole("checkbox", { name: "Odłącz te powiązania przy zapisie" });
  expect(screen.getByRole("button", { name: "Zapisz zmiany" })).toBeDisabled();
  await user.click(approve);
  await user.click(screen.getByRole("button", { name: "Anuluj" }));
  expect(screen.getByRole("link", { name: "Źródło: Źródłowa książka" })).toBeInTheDocument();
  expect(mocks.unlinkKnowledge).not.toHaveBeenCalled();
  expect(mocks.updateKnowledge).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Edytuj" }));
  expect(screen.getByRole("checkbox", { name: "Odłącz te powiązania przy zapisie" })).not.toBeChecked();
  await user.click(screen.getByRole("checkbox", { name: "Odłącz te powiązania przy zapisie" }));
  await user.click(screen.getByRole("button", { name: "Zapisz zmiany" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Zapis odrzucony");
  expect(mocks.updateKnowledge).toHaveBeenCalledWith("note", expect.objectContaining({ kind: "resource", removeLinkIds: ["source"] }), undefined);
  expect(mocks.unlinkKnowledge).not.toHaveBeenCalled();
});

it("pokazuje potwierdzenie decyzji spoza stanu startowego", async () => {
  const { state, ...store } = mocks.store();
  mocks.store.mockReturnValue({ ...store, state: {
    ...state,
    knowledge: [{ id: "decision", type: "decision", title: "Decyzja", detail: "Uzasadnienie" }],
    knowledgeLinks: [{ id: "evidence", knowledgeItemId: "older-resource", targetKnowledgeItemId: "decision", meaning: "material", createdAt: "2026-09-26" }]
  } });
  mocks.loadItems.mockResolvedValue([{ id: "older-resource", type: "resource", title: "Starszy materiał", detail: "" }]);
  renderKnowledge("/knowledge/decision");
  expect(await screen.findByRole("link", { name: "Starszy materiał" })).toHaveAttribute("href", "/knowledge/older-resource");
  expect(mocks.loadItems).toHaveBeenCalledWith(["older-resource"]);
});

it("pozwala doładować i dołączyć starszy materiał do decyzji", async () => {
  const { state, ...store } = mocks.store();
  mocks.store.mockReturnValue({ ...store, state: {
    ...state,
    knowledge: [{ id: "decision", type: "decision", title: "Decyzja", detail: "Uzasadnienie" }],
    knowledgeLinks: []
  } });
  mocks.loadPage.mockResolvedValueOnce({ items: [], nextCursor: { id: "cursor", sortValue: "2026-10-01" } })
    .mockResolvedValueOnce({ items: [{ id: "older-resource", type: "resource", title: "Starszy materiał", detail: "" }] });
  renderKnowledge("/knowledge/decision");
  const user = userEvent.setup();
  await user.click(screen.getByText("Dodaj potwierdzenie"));
  await user.click(await screen.findByRole("button", { name: "Wczytaj więcej" }));
  await screen.findByRole("option", { name: "Materiał · Starszy materiał" });
  await user.selectOptions(screen.getByRole("combobox", { name: "Materiał potwierdzający decyzję" }), "older-resource");
  await user.click(screen.getByRole("button", { name: "Dołącz" }));
  expect(mocks.linkKnowledge).toHaveBeenCalledWith("older-resource", { targetKnowledgeItemId: "decision" }, "material");
});

it.each([[undefined, true], ["2026-11-03", true], [undefined, false]] as const)("dodaje notatkę do materiału (archiwum: %s, książka: %s)", async (archivedAt, book) => {
  const user = userEvent.setup();
  mocks.store.mockReturnValue({ mode: "supabase", loading: false, state: {
    ...structuredClone(emptyState), workspaceId: "workspace",
    knowledge: [{ id: "book-1", version: 3, type: "resource", title: "Książka testowa", detail: "", resourceFormat: book ? "book" : undefined, readingStatus: book ? "reading" : undefined, archivedAt }],
    knowledgeLinks: []
  }, createKnowledge: mocks.createKnowledge, updateKnowledge: mocks.updateKnowledge, linkKnowledge: mocks.linkKnowledge, unlinkKnowledge: mocks.unlinkKnowledge, setVisibility: mocks.setVisibility });
  renderKnowledge("/knowledge/book-1");
  await user.click(await screen.findByRole("button", { name: book ? "Zapisz myśl" : "Zapisz wniosek" }));
  await user.type(await screen.findByLabelText("Treść notatki"), "Ważna myśl\nSzczegół");
  await user.click(screen.getByRole("button", { name: "Zapisz notatkę" }));
  expect(mocks.createKnowledge).toHaveBeenCalledWith(expect.objectContaining({
    kind: "note", title: "Ważna myśl", detail: "Ważna myśl\nSzczegół",
    relations: [expect.objectContaining({ meaning: "source", target: { targetKnowledgeItemId: "book-1" } })],
    idempotencyKey: expect.any(String)
  }));
});

it("rejestruje ID dopiero po odczycie szczegółów spoza strony", async () => {
  const { recentKnowledgeKey } = await import("../domain/recentKnowledge");
  const key = recentKnowledgeKey("supabase", "user", "workspace")!;
  mocks.loadItems.mockResolvedValue([]);
  mocks.loadItem.mockResolvedValue({ id: "extra", title: "Starszy wpis", type: "note", detail: "Starszy wpis" });
  renderKnowledge("/knowledge/extra");
  expect(localStorage.getItem(key)).toBeNull();
  expect(await screen.findByText("Starszy wpis")).toBeVisible();
  expect(localStorage.getItem(key)).toBe('["extra"]');
});

it.each(["resource", "note"])("otwiera osobny szkic Działania z %s spoza strony", async type => {
  const { state, ...store } = mocks.store();
  mocks.loadItem.mockResolvedValue({ id: "older", type, title: "Starszy wpis", detail: "Treść" });
  mocks.store.mockReturnValue({ ...store, state: { ...state, areas: [{ id: "p", name: "Projekt", visibility: "active" }],
    knowledgeLinks: [{ knowledgeItemId: "older", areaId: "p", meaning: "reference" }] } });
  const capture = vi.fn();
  window.addEventListener("app-shell:quick-add", capture, { once: true });
  renderKnowledge("/knowledge/older");
  await userEvent.click(await screen.findByText("Utwórz Działanie"));
  await userEvent.click(screen.getByText("Nowe Działanie"));
  expect(capture.mock.calls[0][0].detail).toMatchObject({ mode: "action", areaId: "p", materialKnowledgeIds: ["older"] });
});

it.each([0, 2])("nie zgaduje Projektu ani grupy dla %i aktywnych Projektów", async count => {
  const { state } = mocks.store();
  state.areas = Array.from({ length: count }, (_, i) => ({ id: String(i), name: "Projekt " + i, visibility: "active" }));
  state.knowledgeLinks = state.areas.map(({ id }: { id: string }) => ({ knowledgeItemId: "note", areaId: id, meaning: "reference" }));
  const capture = vi.fn();
  window.addEventListener("app-shell:quick-add", capture, { once: true });
  renderKnowledge();
  await userEvent.click(screen.getByText("Utwórz Działanie"));
  expect(screen.getByLabelText(/Projekt opcjonalnie/)).toHaveValue("");
  await userEvent.click(screen.getByText("Nowe Działanie"));
  expect(capture.mock.calls[0][0].detail.areaId).toBeUndefined();
  expect(capture.mock.calls[0][0].detail.goalId).toBeUndefined();
});

it.each(["archivedAt", "trashedAt"])("ukrywa tworzenie dla %s", field => {
  const { state } = mocks.store();
  state.knowledge[0][field] = "2026-01-01";
  renderKnowledge();
  expect(screen.queryByText("Utwórz Działanie")).toBeNull();
  expect(screen.queryByRole("button", { name: "Edytuj" })).toBeNull();
  expect(screen.getByRole("button", { name: "Przywróć" })).toBeVisible();
  expect(screen.queryByText("Połącz wiedzę")).toBeNull();
});

it.each(["A".repeat(601), Array.from({ length: 9 }, (_, i) => "Wiersz " + i).join("\n")])("rozwija tekst bez powtarzania skrótu", async detail => {
  const { state } = mocks.store();
  state.knowledge.push({ id: "book-outside-page", type: "resource", title: "Materiał", detail: "" });
  state.knowledge[0].detail = detail;
  mocks.loadItems.mockResolvedValue([]);
  renderKnowledge("/knowledge/book-outside-page");
  const expand = await screen.findByRole("button", { name: "Pokaż więcej" });
  const card = expand.closest("article")!;
  expect(card.querySelector("p")?.textContent).toMatch(/…$/);
  await userEvent.click(expand);
  expect(card.querySelectorAll("p")).toHaveLength(1);
  expect(card.querySelector("p")?.textContent).toBe(detail);
  await userEvent.click(screen.getByRole("button", { name: "Pokaż mniej" }));
  expect(card.querySelector("p")?.textContent).toMatch(/…$/);
});

it("wyszukuje drugi krok z tym samym tytułem poza projektem i pierwszą stroną", async () => {
  const { state } = mocks.store();
  state.areas = ["A", "B"].map(id => ({ id, name: "Projekt " + id, visibility: "active" }));
  state.knowledgeLinks = [{ knowledgeItemId: "note", areaId: "A", meaning: "reference" }];
  const action = (id: string) => ({ id, areaId: id, title: "Sprawdź", status: "ready" });
  mocks.loadPage.mockResolvedValueOnce({ items: [] })
    .mockResolvedValueOnce({ items: [action("A")], nextCursor: { id: "A", sortValue: "a" } })
    .mockResolvedValueOnce({ items: [action("B"), { ...action("B"), id: "hidden", archivedAt: "now" }] });
  renderKnowledge();
  const user = userEvent.setup();
  await user.click(screen.getByText("Połącz z Działaniem"));
  expect(await screen.findByText("Brak pasujących Działań")).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText("Projekt"), "");
  await user.type(screen.getByLabelText("Szukaj Działania"), "sprawdz");
  await screen.findByText(/Projekt B · Do zrobienia · Sprawdź/);
  await user.selectOptions(screen.getByLabelText("Działanie"), "B");
  await user.click(screen.getByText("Połącz"));
  expect(mocks.linkKnowledge).toHaveBeenCalledWith("note", { actionId: "B" }, "material", true);
});

it("w demo wymaga zgody i otwiera dopiero szkic z propozycją", async () => {
  const user = userEvent.setup();
  const current = mocks.store();
  current.mode = "demo";
  current.state.knowledgeLinks = [];
  const listener = vi.fn();
  window.addEventListener("app-shell:quick-add",listener);
  try {
    renderKnowledge();
    await user.click(await screen.findByText("Utwórz Działanie"));
    await user.click(await screen.findByRole("button",{name:"Zaproponuj Działanie"}));
    expect(listener).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button",{name:"Wyślij do AI"}));
    await user.click(await screen.findByRole("button",{name:"Otwórz szkic"}));
    expect(listener.mock.calls[0][0].detail).toMatchObject({mode:"action",materialKnowledgeIds:["note"],suggestedTitle:"Sprawdź w praktyce „Wniosek”"});
    expect(mocks.updateKnowledge).not.toHaveBeenCalled();
  } finally { window.removeEventListener("app-shell:quick-add",listener); }
});

it("pokazuje działanie źródłowe rezultatu zamiast pierwszego luźnego powiązania", async () => {
  const { state } = mocks.store();
  state.knowledge[0].type = "artifact";
  state.actions = [{ id: "other", title: "Inne" }, { id: "origin", title: "Właściwe" }];
  state.knowledgeLinks = [
    { id: "first", knowledgeItemId: "note", actionId: "other", meaning: "reference" },
    { id: "second", knowledgeItemId: "note", actionId: "origin", meaning: "result" }
  ];
  renderKnowledge();
  expect(await screen.findByRole("link", { name: "Działanie: Właściwe" })).toHaveAttribute("href", "/actions/origin");
});

it.each(["A".repeat(520), "B".repeat(600), Array.from({ length: 8 }, (_, i) => "Wiersz " + i).join("\n")])("pokazuje cały tekst na granicy skrótu", async detail => {
  const { state } = mocks.store();
  state.knowledge.push({ id: "book-outside-page", type: "resource", title: "Materiał", detail: "" });
  state.knowledge[0].detail = detail;
  mocks.loadItems.mockResolvedValue([]);
  renderKnowledge("/knowledge/book-outside-page");
  expect(await screen.findAllByText(detail, { normalizer: value => value })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Pokaż więcej" })).toBeNull();
});
