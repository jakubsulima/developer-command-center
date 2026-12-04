import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import { KnowledgeDetailPage } from "./KnowledgeDetailPage";

const mocks = vi.hoisted(() => ({ store: vi.fn(), loadItems: vi.fn(), loadPage: vi.fn(), createKnowledge: vi.fn(), updateKnowledge: vi.fn(), linkKnowledge: vi.fn(), unlinkKnowledge: vi.fn(), setVisibility: vi.fn() }));
vi.mock("../app/useStore", () => ({ useStore: mocks.store }));
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: "user" }, mode: "supabase" }) }));
vi.mock("../components/AppShell", async () => ({
  AppShell: (await import("../test/CreationTestShell")).CreationTestShell,
  PageHeading: ({ action }: { action: import("react").ReactNode }) => action
}));
vi.mock("../components/action-feedback-context", async (importOriginal) => ({ ...await importOriginal<typeof import("../components/action-feedback-context")>(), useActionFeedback: () => ({ notifyUndo: vi.fn(), notifySuccess: vi.fn() }) }));
vi.mock("../data/supabaseWorkspaceRepository", () => ({ createSupabaseWorkspaceRepository: () => ({
  loadKnowledgeItems: mocks.loadItems,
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
  await user.selectOptions(screen.getByLabelText("Rodzaj"), "resource");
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

it.each([undefined, "2026-11-03"])("dodaje notatkę do książki z samej treści i zachowuje źródło (archiwum: %s)", async (archivedAt) => {
  const user = userEvent.setup();
  mocks.store.mockReturnValue({ mode: "supabase", loading: false, state: {
    ...structuredClone(emptyState), workspaceId: "workspace",
    knowledge: [{ id: "book-1", version: 3, type: "resource", title: "Książka testowa", detail: "", resourceFormat: "book", readingStatus: "reading", archivedAt }],
    knowledgeLinks: []
  }, createKnowledge: mocks.createKnowledge, updateKnowledge: mocks.updateKnowledge, linkKnowledge: mocks.linkKnowledge, unlinkKnowledge: mocks.unlinkKnowledge, setVisibility: mocks.setVisibility });
  renderKnowledge("/knowledge/book-1");
  await user.click(await screen.findByRole("button", { name: "Zapisz myśl" }));
  await user.type(await screen.findByLabelText("Treść notatki"), "Ważna myśl\nSzczegół");
  await user.click(screen.getByRole("button", { name: "Zapisz notatkę" }));
  expect(mocks.createKnowledge).toHaveBeenCalledWith(expect.objectContaining({
    kind: "note", title: "Ważna myśl", detail: "Ważna myśl\nSzczegół",
    relations: [expect.objectContaining({ meaning: "source", target: { targetKnowledgeItemId: "book-1" } })],
    idempotencyKey: expect.any(String)
  }));
});
