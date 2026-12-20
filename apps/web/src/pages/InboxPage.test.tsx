import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import { draftStorageKey } from "../hooks/usePersistentDraft";
import { KnowledgeInbox } from "./InboxPage";

const mocks = vi.hoisted(() => ({ store: vi.fn(), triage: vi.fn(), proposal: vi.fn() }));
vi.mock("../app/useStore", () => ({ useStore: mocks.store }));
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: "user" }, mode: "demo" }) }));
vi.mock("../hooks/useWorkspaceInfinitePage", () => ({ useWorkspaceInfinitePage: () => ({ data: { items: [] } }), mergePagedItems: (items: unknown[]) => items }));
vi.mock("../components/action-feedback-context", async (original) => ({ ...await original<typeof import("../components/action-feedback-context")>(), useActionFeedback: () => ({ notifyUndo: vi.fn(), notifySuccess: vi.fn() }) }));

beforeEach(() => {
  mocks.triage.mockReset().mockResolvedValue(undefined);
  mocks.proposal.mockReset().mockResolvedValue({ proposalId: "proposal", proposal: { decision: "knowledge", knowledgeKind: "note", title: "Tytuł AI", detail: "Treść AI", linkedType: "project", linkedId: "project", confidence: "high", reason: "Powód" } });
  mocks.store.mockReturnValue({ loading: false, state: { ...structuredClone(emptyState), workspaceId: "workspace", inbox: [{ id: "capture", content: "Surowa treść", kind: "text", status: "unprocessed", createdAt: "2026-09-27" }], areas: [{ id: "project", name: "Projekt", visibility: "active" }] }, setInboxStatus: vi.fn().mockResolvedValue(undefined), triageInboxIntent: mocks.triage, releaseDueInbox: vi.fn(), requestInboxTriageProposal: mocks.proposal });
});
async function openProposal() {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByRole("link", { name: "Surowa treść" }));
  await user.click(screen.getByText("Więcej możliwości"));
  await user.click(screen.getByRole("button", { name: "Zaproponuj przez AI" }));
  await user.click(await screen.findByRole("button", { name: "Edytuj" }));
  return user;
}
it("przenosi treść i Projekt propozycji AI do edytowanej notatki oraz zapisu", async () => {
  const user = await openProposal();
  expect(screen.getByLabelText("Treść notatki")).toHaveValue("Treść AI");
  await user.click(screen.getByRole("button", { name: "Zapisz notatkę" }));
  expect(mocks.triage).toHaveBeenCalledWith("capture", expect.objectContaining({ title: "Tytuł AI", detail: "Treść AI", projectId: "project" }));
});
it.each([false, true])("chroni istniejący szkic przed nadpisaniem (zamiana: %s)", async (replace) => {
  localStorage.setItem(draftStorageKey("user", "workspace", "inbox-knowledge-note", "capture"), JSON.stringify({ version: 2, value: { title: "Mój tytuł", detail: "Moja treść", goalId: "", projectId: "", idempotencyKey: "draft" } }));
  const user = await openProposal();
  const alert = screen.getByRole("alert");
  await user.click(within(alert).getByRole("button", { name: replace ? "Zastąp szkic propozycją AI" : "Otwórz zapisany szkic" }));
  expect(screen.getByLabelText("Treść notatki")).toHaveValue(replace ? "Treść AI" : "Moja treść");
});

it("podpowiada krok, pozwala anulować ręcznie wybraną notatkę bez AI i zapisu", async () => {
  const user = userEvent.setup();
  mocks.store().state.inbox[0].content = "Sprawdzić raport";
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByRole("link", { name: "Sprawdzić raport" }));
  expect(screen.getByRole("button", { name: /^Dodaj Działanie/ })).toHaveAccessibleDescription(/konkretny krok/);
  await user.click(screen.getByText("Zapisz notatkę"));
  expect(screen.getByLabelText("Treść notatki")).toHaveValue("Sprawdzić raport");
  await user.click(screen.getByText("Anuluj"));
  expect(screen.getByRole("link", { name: "Sprawdzić raport" })).toBeVisible();
  expect(mocks.triage).not.toHaveBeenCalled();
  expect(mocks.proposal).not.toHaveBeenCalled();
});

it.each(["Limit AI", "AI wyłączone"])("pozostawia zapis ręczny po błędzie %s", async message => {
  mocks.proposal.mockRejectedValueOnce(new Error(message));
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByRole("link", { name: "Surowa treść" }));
  await user.click(screen.getByText("Więcej możliwości"));
  await user.click(screen.getByRole("button", { name: "Zaproponuj przez AI" }));
  expect(await screen.findByText(message)).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Zapisz notatkę/ }));
  await user.click(screen.getByRole("button", { name: "Zapisz notatkę" }));
  expect(mocks.triage).toHaveBeenCalledOnce();
});

it("zatwierdza raz po dwukliku i pokazuje Projekt", async () => {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByRole("link", { name: "Surowa treść" }));
  await user.click(screen.getByText("Więcej możliwości"));
  await user.dblClick(screen.getByRole("button", { name: "Zaproponuj przez AI" }));
  expect(mocks.proposal).toHaveBeenCalledOnce();
  expect(await screen.findByText("Projekt: Projekt")).toBeVisible();
  expect(mocks.triage).not.toHaveBeenCalled();
  await user.dblClick(screen.getByRole("button", { name: "Zatwierdź" }));
  expect(mocks.triage).toHaveBeenCalledOnce();
});

it("pozostawia niejasny pomysł w Skrzynce i zamyka podgląd",async () => {
  mocks.proposal.mockResolvedValueOnce({proposal:{decision:"keep_inbox",confidence:"low",linkedType:"none",reason:"Za mało danych."}});
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByRole("link",{name:"Surowa treść"}));
  await user.click(screen.getByText("Więcej możliwości"));
  await user.click(screen.getByRole("button",{name:"Zaproponuj przez AI"}));
  await user.click(await screen.findByRole("button",{name:"Pozostaw w Skrzynce"}));
  await waitFor(() => expect(screen.queryByText("Za mało danych.")).toBeNull());
  expect(mocks.triage).not.toHaveBeenCalled();
});

it("otwiera pełny adres z metadanych i pokazuje krótki adres bez parametrów", async () => {
  const user = userEvent.setup();
  const address = "https://www.example.org/docs/page?q=" + "a".repeat(300);
  mocks.store().state.inbox[0].content = address;
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  const link = screen.getByRole("link", {name: address});
  expect(link).toHaveTextContent("example.org › page");
  await user.click(link.querySelector("small")!);
  expect(within(screen.getByRole("dialog")).getByText(address)).toBeVisible();
  expect(mocks.proposal).not.toHaveBeenCalled();
});

function dragEntry(dx: number, dy = 0) {
  const link = screen.getByRole("link", { name: "Surowa treść" });
  const point = { clientX: 160 + dx, clientY: 200 + dy };
  fireEvent.touchStart(link, { touches: [{ clientX: 160, clientY: 200 }] });
  fireEvent.touchMove(link, { touches: [point] });
  return { link, row: link.closest("li")!, release: () => fireEvent.touchEnd(link, { changedTouches: [point] }) };
}

it("po przytrzymaniu linku przesuwa wpis bez otwierania menu przeglądarki", () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  const link = screen.getByRole("link", { name: "Surowa treść" });
  expect(link).toHaveAttribute("draggable", "false");
  fireEvent.touchStart(link, { touches: [{ clientX: 160, clientY: 200 }] });
  expect(fireEvent.contextMenu(link)).toBe(false);
  fireEvent.touchMove(link, { touches: [{ clientX: 128, clientY: 200 }] });
  expect(link.closest("li")!.style.getPropertyValue("--slide")).toBe("-32px");
  fireEvent.touchCancel(link);
  expect(fireEvent.contextMenu(link)).toBe(true);
});

it.each([112, -112])("wykonuje jedną akcję po puszczeniu wpisu przesuniętego o %i px", async dx => {
  const store = mocks.store();
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  const { row, release } = dragEntry(dx, 24);
  expect(row).toHaveAttribute("data-ready", "true");
  expect(mocks.triage).not.toHaveBeenCalled();
  expect(store.setInboxStatus).not.toHaveBeenCalled();
  release();
  if (dx > 0) {
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("button", { name: /^Dodaj Działanie/ })).toBeVisible();
    await userEvent.setup().click(dialog.getByText("Zapisz notatkę"));
    expect(screen.getByLabelText("Treść notatki")).toHaveValue("Surowa treść");
    expect(mocks.triage).not.toHaveBeenCalled();
    expect(store.setInboxStatus).not.toHaveBeenCalled();
  } else {
    await waitFor(() => expect(store.setInboxStatus).toHaveBeenCalledWith("capture", "discarded", undefined));
    expect(store.setInboxStatus).toHaveBeenCalledTimes(1);
    expect(mocks.triage).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  }
});

it("pomija przewijanie, krótki gest, anulowanie i cofnięcie palca przed puszczeniem", () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  dragEntry(8, 96).release();
  const short = dragEntry(-56);
  expect(short.row.style.getPropertyValue("--slide")).toBe("-56px");
  short.release();
  expect(short.row.style.getPropertyValue("--slide")).toBe("0px");
  fireEvent.touchCancel(dragEntry(112).link);
  const { link } = dragEntry(96);
  fireEvent.touchMove(link, { touches: [{ clientX: 176, clientY: 200 }] });
  fireEvent.touchEnd(link, { changedTouches: [{ clientX: 176, clientY: 200 }] });
  expect(mocks.triage).not.toHaveBeenCalled();
  expect(mocks.store().setInboxStatus).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("przeciągnięcie myszą w prawo otwiera przyporządkowanie bez zapisu", async () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  const link = screen.getByRole("link", { name: "Surowa treść" });
  const point = { pointerType: "mouse", clientY: 200, button: 0 };
  fireEvent.pointerDown(link, { ...point, clientX: 80 });
  fireEvent.pointerMove(link, { ...point, clientX: 176 });
  fireEvent.pointerUp(link, { ...point, clientX: 176 });
  fireEvent.click(link, { detail: 1 });
  expect(await screen.findByRole("dialog")).toBeVisible();
  expect(mocks.triage).not.toHaveBeenCalled();
});

it("przesunięcie odrzuconego wpisu w prawo przywraca go bez klikania", async () => {
  const store = mocks.store();
  store.state.inbox[0].status = "discarded";
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/inbox?status=discarded"]}><KnowledgeInbox /></MemoryRouter></QueryClientProvider>);
  dragEntry(-96).release();
  expect(store.setInboxStatus).not.toHaveBeenCalled();
  dragEntry(96).release();
  await waitFor(() => expect(store.setInboxStatus).toHaveBeenCalledWith("capture", "unprocessed"));
});
