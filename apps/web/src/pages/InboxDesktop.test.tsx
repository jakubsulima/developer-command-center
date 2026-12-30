import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, configure, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import type { AppState, InboxItem } from "../domain/types";
import { draftStorageKey } from "../hooks/usePersistentDraft";
import { KnowledgeInbox } from "./InboxPage";

const mocks = vi.hoisted(() => ({ store: vi.fn(), page: vi.fn(), triage: vi.fn(), status: vi.fn(), release: vi.fn(), proposal: vi.fn(), notifyUndo: vi.fn(), inboxItem: vi.fn(), inboxResult: vi.fn() }));
vi.mock("../app/useStore", () => ({ useStore: mocks.store }));
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: "user" }, mode: "demo" }) }));
vi.mock("../hooks/useWorkspaceInfinitePage", async (original) => ({
  ...await original<typeof import("../hooks/useWorkspaceInfinitePage")>(),
  useWorkspaceInfinitePage: mocks.page
}));
vi.mock("../components/action-feedback-context", async (original) => ({ ...await original<typeof import("../components/action-feedback-context")>(), useActionFeedback: () => ({ notifyUndo: mocks.notifyUndo }) }));
vi.mock("../data/supabaseWorkspaceRepository", async (original) => ({
  ...await original<typeof import("../data/supabaseWorkspaceRepository")>(),
  loadSupabaseInboxItem: mocks.inboxItem,
  loadSupabaseInboxResult: mocks.inboxResult
}));

configure({ asyncUtilTimeout: 5000 });
let fixture: AppState;
let desktop: boolean;
let mode: "demo" | "supabase";
const mediaListeners = new Set<() => void>();
beforeEach(() => {
  desktop = true;
  mode = "demo";
  mediaListeners.clear();
  vi.stubGlobal("matchMedia", vi.fn((media: string) => ({
    matches: media === "(min-width: 1200px)" && desktop, media, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    addEventListener: (_event: string, listener: () => void) => { if (media === "(min-width: 1200px)") mediaListeners.add(listener); },
    removeEventListener: (_event: string, listener: () => void) => { mediaListeners.delete(listener); }
  })));
  mocks.triage.mockReset().mockResolvedValue(undefined);
  mocks.status.mockReset().mockResolvedValue(undefined);
  mocks.release.mockReset();
  mocks.notifyUndo.mockReset();
  mocks.inboxItem.mockReset();
  mocks.inboxResult.mockReset();
  mocks.page.mockReset().mockReturnValue({ data: { items: [] }, isPending: false, isError: false, hasNextPage: false });
  fixture = { ...structuredClone(emptyState), workspaceId: "workspace", inbox: [
    { id: "a", content: "Pierwsza myśl", kind: "text", status: "unprocessed", createdAt: "2026-11-13T10:00:00Z" },
    { id: "b", content: "Druga myśl", kind: "text", status: "unprocessed", createdAt: "2026-11-13T09:00:00Z" },
    { id: "old", content: "Historyczny wpis", kind: "text", status: "resolved", createdAt: "2026-11-12T09:00:00Z" }
  ] };
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function Harness() {
  const [state, setState] = useState(fixture);
  const location = useLocation();
  mocks.store.mockReturnValue({ state, mode, loading: false, releaseDueInbox: mocks.release, requestInboxTriageProposal: mocks.proposal,
    triageInboxIntent: async (id: string, input: unknown) => {
      await mocks.triage(id, input);
      setState((current) => ({ ...current, inbox: current.inbox.map((item) => item.id === id ? { ...item, status: "resolved" } : item) }));
    },
    setInboxStatus: async (id: string, status: InboxItem["status"]) => {
      await mocks.status(id, status);
      setState((current) => ({ ...current, inbox: current.inbox.map((item) => item.id === id ? { ...item, status } : item) }));
    }
  });
  return <><KnowledgeInbox /><Link to="/knowledge?section=inbox&item=b">Bezpośredni odnośnik do drugiego wpisu</Link><output data-testid="address">{location.pathname}{location.search}</output></>;
}
function start(path = "/knowledge?section=inbox&other=keep") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Harness /></MemoryRouter></QueryClientProvider>;
  const { rerender } = render(tree());
  return () => rerender(tree());
}
const panel = () => screen.getByRole("complementary", { name: "Przetwarzanie wpisu" });
const row = (id: string) => document.querySelector<HTMLElement>(`[data-inbox-id="${id}"]`)!;
async function openNote(user: ReturnType<typeof userEvent.setup>, id = "a") {
  await user.click(within(row(id)).getByRole("link"));
  await user.click(within(panel()).getByRole("button", { name: "Zapisz notatkę" }));
  return within(panel()).getByLabelText("Treść notatki");
}

it("otwiera wynik starszego wpisu Skrzynki, gdy żaden rekord nie jest w stanie startowym", async () => {
  mode = "supabase";
  const source = fixture.inbox[2]!;
  fixture.inbox = [];
  mocks.inboxItem.mockResolvedValue(source);
  mocks.inboxResult.mockResolvedValue({ id: "older-note", type: "knowledge" });
  start("/knowledge?section=inbox&status=resolved&item=old");
  expect(await screen.findByText("Historyczny wpis")).toBeInTheDocument();
  expect(await screen.findByRole("link", { name: "Otwórz wynik" })).toHaveAttribute("href", "/knowledge/older-note");
  expect(mocks.inboxItem).toHaveBeenCalledWith("workspace", "old");
  expect(mocks.inboxResult).toHaveBeenCalledWith("workspace", source);
});

it("w historii Skrzynki czeka na potwierdzenie dostępności zapisanego wyniku", async () => {
  mode = "supabase";
  const goal: AppState["goals"][number] = {
    id: "removed-goal", title: "Grupa działań", outcome: "", kind: "custom", status: "active", visibility: "active", priority: "normal"
  };
  fixture.goals = [goal];
  fixture.inbox[2] = { ...fixture.inbox[2]!, resolvedToIds: [goal.id] };
  let resolveResult!: (result: null) => void;
  mocks.inboxResult.mockReturnValue(new Promise((resolve) => { resolveResult = resolve; }));
  start("/knowledge?section=inbox&status=resolved&item=old");
  expect(await screen.findByText("Ładowanie wyniku…")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Otwórz wynik" })).not.toBeInTheDocument();
  resolveResult(null);
  expect(await screen.findByText("Wynik jest niedostępny.")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Otwórz wynik" })).not.toBeInTheDocument();
});

it("pokazuje zastępniki do pierwszego wyniku, a przy odświeżaniu zachowuje pierwszą pozycję", () => {
  const items = fixture.inbox;
  fixture = { ...fixture, inbox: [] };
  mocks.page.mockReturnValue({ isPending: true, isFetching: true });
  const refresh = start();
  expect(screen.getByRole("status", { name: "Ładowanie Skrzynki" })).toBeInTheDocument();
  expect(screen.queryByRole("list", { name: "Wpisy Skrzynki" })).not.toBeInTheDocument();

  mocks.page.mockReturnValue({ data: { items }, isPending: false, isFetching: false });
  refresh();
  const first = row("a");
  expect(first).toBeInTheDocument();
  expect(first.parentElement?.querySelector("[data-inbox-id]")).toBe(first);
  expect(screen.queryByRole("status", { name: "Ładowanie Skrzynki" })).not.toBeInTheDocument();

  mocks.page.mockReturnValue({ data: { items }, isPending: false, isFetching: true });
  refresh();
  expect(screen.getByText("Odświeżanie Skrzynki…")).toBeInTheDocument();
  expect(screen.queryByRole("status", { name: "Ładowanie Skrzynki" })).not.toBeInTheDocument();
  expect(row("a")).toBe(first);
  expect(first.parentElement?.querySelector("[data-inbox-id]")).toBe(first);
});

it("pokazuje wpisy z pamięci podczas pierwszego pobierania strony", () => {
  mocks.page.mockReturnValue({ isPending: true, isFetching: true });
  start();
  expect(screen.getByRole("link", { name: "Pierwsza myśl" })).toBeInTheDocument();
  expect(screen.getByText("Odświeżanie Skrzynki…")).toBeInTheDocument();
  expect(screen.queryByRole("status", { name: "Ładowanie Skrzynki" })).not.toBeInTheDocument();
});

it("pozostawia listę obok edytora i zachowuje parametry widoku", async () => {
  const user = userEvent.setup();
  start();
  expect(within(panel()).getByText("Pierwsza myśl")).toBeInTheDocument();
  const more = within(panel()).getByText("Więcej możliwości");
  expect(more.closest("details")).not.toHaveAttribute("open");
  await user.click(more);
  expect(within(panel()).getByRole("button", { name: "Utwórz grupę" })).toBeVisible();
  expect(within(panel()).getByRole("button", { name: "Zaproponuj przez AI" })).toHaveAccessibleDescription(/AI otrzyma ten wpis/);
  expect(mocks.status).not.toHaveBeenCalled();
  expect(screen.getByTestId("address")).toHaveTextContent(/^\/knowledge\?section=inbox&other=keep$/);
  const otherEntry = within(row("b")).getByRole("link");
  otherEntry.focus();
  await user.keyboard("{Enter}");
  expect(within(panel()).getByRole("heading", { name: "Co chcesz z tym zrobić?" })).toHaveFocus();
  expect(screen.getByRole("link", { name: "Druga myśl" })).toBeInTheDocument();
  expect(otherEntry).toHaveAttribute("aria-current", "true");
  expect(row("b")).toHaveAttribute("data-selected", "true");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge?section=inbox&other=keep&item=b&organize=true");
});

it("rozdziela szkice wpisów i przywraca treść oraz intencję po przełączeniu", async () => {
  const user = userEvent.setup();
  start();
  const first = await openNote(user);
  await user.clear(first); await user.type(first, "Moje opracowanie A");
  await user.click(screen.getByRole("link", { name: "Druga myśl" }));
  expect(within(panel()).queryByLabelText("Treść notatki")).not.toBeInTheDocument();
  const second = await openNote(user, "b");
  expect(second).toHaveValue("Druga myśl");
  await user.clear(second); await user.type(second, "Moje opracowanie B");
  await user.click(screen.getByRole("link", { name: "Pierwsza myśl" }));
  expect(await within(panel()).findByLabelText("Treść notatki")).toHaveValue("Moje opracowanie A");
  const savedB = JSON.parse(localStorage.getItem(draftStorageKey("user", "workspace", "inbox-knowledge-note", "b"))!);
  expect(savedB.value.detail).toBe("Moje opracowanie B");
});

it("zastępuje automatyczny wybór wpisem z bezpośredniego odnośnika", async () => {
  const user = userEvent.setup();
  start();
  expect(within(panel()).getByText("Pierwsza myśl")).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Bezpośredni odnośnik do drugiego wpisu" }));
  expect(within(panel()).getByRole("heading", { name: "Zapis ze Skrzynki" })).toHaveFocus();
  expect(within(panel()).getByText("Druga myśl")).toBeInTheDocument();
  expect(within(row("b")).getByRole("link")).toHaveAttribute("aria-current", "true");
});

it("zapisuje szkic przy Escape i oddaje fokus do wybranego wpisu", async () => {
  const user = userEvent.setup();
  start();
  await user.click(screen.getByRole("link", { name: "Pierwsza myśl" }));
  const title = screen.getByRole("link", { name: "Pierwsza myśl" });
  await user.click(within(panel()).getByRole("button", { name: "Zapisz notatkę" }));
  const content = within(panel()).getByLabelText("Treść notatki");
  await user.clear(content); await user.type(content, "Szkic do wznowienia");
  await user.keyboard("{Escape}");
  expect(within(panel()).getByText("Wybierz wpis ze Skrzynki")).toBeInTheDocument();
  expect(title).toHaveFocus();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge?section=inbox&other=keep");
  await user.click(title);
  expect(await within(panel()).findByLabelText("Treść notatki")).toHaveValue("Szkic do wznowienia");
});

it("blokuje przełączenie, gdy zapis szkicu na urządzeniu nie działa", async () => {
  const user = userEvent.setup();
  start();
  const content = await openNote(user);
  await user.clear(content); await user.type(content, "Niezapisana treść");
  const original = Storage.prototype.setItem;
  const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key.includes("inbox-knowledge-note")) throw new DOMException("Quota", "QuotaExceededError");
    return original.call(this, key, value);
  });
  await user.click(screen.getByRole("link", { name: "Druga myśl" }));
  expect(within(panel()).getByLabelText("Treść notatki")).toHaveValue("Niezapisana treść");
  expect((await within(panel()).findAllByRole("alert")).some((alert) => alert.textContent?.includes("Nie udało się zapisać szkicu"))).toBe(true);
  expect(screen.getByTestId("address")).toHaveTextContent("item=a");
  storage.mockRestore();
  await user.click(screen.getByRole("link", { name: "Druga myśl" }));
  expect(screen.getByTestId("address")).toHaveTextContent("item=b");
});

it("blokuje zmianę wpisu podczas zapisu, a po sukcesie proponuje następny wpis", async () => {
  let finishSave!: () => void;
  mocks.triage.mockImplementation(() => new Promise<void>((resolve) => { finishSave = resolve; }));
  const user = userEvent.setup();
  start();
  await openNote(user);
  await user.click(within(panel()).getByRole("button", { name: "Zapisz notatkę" }));
  expect(mocks.triage).toHaveBeenCalledTimes(1);
  expect(within(row("b")).getByRole("link")).toHaveAttribute("aria-disabled", "true");
  expect(within(panel()).getByRole("button", { name: "Zamknij przetwarzanie wpisu" })).toBeDisabled();
  await user.click(screen.getByRole("link", { name: "Druga myśl" }));
  expect(screen.getByTestId("address")).toHaveTextContent("item=a");
  await act(async () => finishSave());
  expect(await within(panel()).findByRole("status")).toHaveTextContent("Zapisano.");
  expect(document.querySelector('[data-inbox-id="a"]')).not.toBeInTheDocument();
  await user.click(within(panel()).getByRole("button", { name: "Następny wpis" }));
  expect(screen.getByTestId("address")).toHaveTextContent("item=b");
  expect(within(panel()).getByRole("heading", { name: "Co chcesz z tym zrobić?" })).toBeInTheDocument();
});

it("po błędzie zachowuje edytowaną treść i ponawia zapis właściwego wpisu", async () => {
  mocks.triage.mockRejectedValueOnce(new Error("Błąd połączenia"));
  const user = userEvent.setup();
  start();
  const content = await openNote(user);
  await user.clear(content); await user.type(content, "Treść do ponowienia");
  await user.click(within(panel()).getByRole("button", { name: "Zapisz notatkę" }));
  expect(await within(panel()).findByRole("alert")).toHaveTextContent("Błąd połączenia");
  expect(within(panel()).getByLabelText("Treść notatki")).toHaveValue("Treść do ponowienia");
  await user.click(within(panel()).getByRole("button", { name: "Zapisz notatkę" }));
  expect(await within(panel()).findByRole("status")).toHaveTextContent("Zapisano.");
  expect(mocks.triage).toHaveBeenCalledTimes(2);
  expect(mocks.triage.mock.calls.every(([id, input]) => id === "a" && input.detail === "Treść do ponowienia")).toBe(true);
});

it("bezpiecznie zmienia widoki, pokazuje historię i przywraca jej wpis", async () => {
  const user = userEvent.setup();
  start();
  const content = await openNote(user);
  await user.clear(content); await user.type(content, "Szkic przed filtrowaniem");
  await user.click(screen.getByRole("tab", { name: "Historia" }));
  await user.click(screen.getByRole("link", { name: "Historyczny wpis" }));
  expect(within(panel()).getByText("Status: Historia")).toBeInTheDocument();
  expect(within(panel()).queryByRole("button", { name: "Zapisz notatkę" })).not.toBeInTheDocument();
  await user.click(within(row("old")).getByRole("button", { name: "Przywróć teraz" }));
  await user.click(screen.getByRole("tab", { name: "Do uporządkowania" }));
  expect(screen.getByRole("link", { name: "Historyczny wpis" })).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Pierwsza myśl" }));
  expect(await within(panel()).findByLabelText("Treść notatki")).toHaveValue("Szkic przed filtrowaniem");
});

it("pozwala odrzucić wpis klawiaturą z menu w widoku mobilnym", async () => {
  desktop = false;
  const user = userEvent.setup();
  start();
  const trigger = within(row("a")).getByRole("button", { name: "Więcej opcji wpisu · Pierwsza myśl" });
  trigger.focus();
  await user.keyboard("{ArrowDown}");
  const menu = screen.getByRole("menu", { name: "Więcej opcji wpisu · Pierwsza myśl" });
  expect(within(menu).getByRole("menuitem", { name: "Oznacz jako wykonane" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(menu).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();

  await user.keyboard("{ArrowUp}{Enter}");
  expect(mocks.status).toHaveBeenCalledWith("a", "discarded");
  expect(row("a")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /Widoki Skrzynki/ }));
  await user.click(screen.getByRole("menuitemradio", { name: "Historia" }));
  await user.click(screen.getByRole("button", { name: "Odrzucone" }));
  expect(within(row("a")).getByRole("link", { name: "Pierwsza myśl" })).toBeVisible();
});

it("ponawia odłożenie wpisu bez zamykania szkicu innego wpisu", async () => {
  let finishStatus!: () => void;
  mocks.status.mockRejectedValueOnce(new Error("Brak połączenia"))
    .mockImplementationOnce(() => new Promise<void>((resolve) => { finishStatus = resolve; }));
  const user = userEvent.setup();
  start();
  await user.click(within(row("a")).getByRole("button", { name: "Więcej opcji wpisu · Pierwsza myśl" }));
  await user.click(screen.getByRole("menuitem", { name: "Odłóż do jutra" }));
  await within(row("a")).findByRole("alert");
  const content = await openNote(user, "b");
  await user.clear(content); await user.type(content, "Opracowanie drugiego wpisu");
  await user.click(within(row("a")).getByRole("button", { name: "Spróbuj ponownie" }));
  expect(within(panel()).getByRole("button", { name: "Zapisz notatkę" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: "Historia" })).toBeDisabled();
  await act(async () => finishStatus());
  expect(within(panel()).getByLabelText("Treść notatki")).toHaveValue("Opracowanie drugiego wpisu");
  expect(screen.getByTestId("address")).toHaveTextContent("item=b");
  expect(document.querySelector('[data-inbox-id="a"]')).not.toBeInTheDocument();
  const savedB = JSON.parse(localStorage.getItem(draftStorageKey("user", "workspace", "inbox-knowledge-note", "b"))!);
  expect(savedB.value.detail).toBe("Opracowanie drugiego wpisu");
});

it("zachowuje formularz po zmianie szerokości z desktopu na mobile i z powrotem", async () => {
  const user = userEvent.setup();
  start();
  const content = await openNote(user);
  await user.clear(content); await user.type(content, "Treść na obu ekranach");
  await act(async () => { desktop = false; mediaListeners.forEach((listener) => listener()); });
  const dialog = screen.getByRole("dialog", { name: "Zapisz notatkę" });
  expect(within(dialog).getByLabelText("Treść notatki")).toHaveValue("Treść na obu ekranach");
  expect(screen.queryByRole("complementary", { name: "Przetwarzanie wpisu" })).not.toBeInTheDocument();
  await act(async () => { desktop = true; mediaListeners.forEach((listener) => listener()); });
  expect(within(panel()).getByLabelText("Treść notatki")).toHaveValue("Treść na obu ekranach");
});

it("po zwężeniu okna otwiera automatycznie wybrany wpis na żądanie użytkownika", async () => {
  const user = userEvent.setup();
  start();
  expect(within(row("a")).getByRole("link")).toHaveAccessibleName("Pierwsza myśl");
  expect(within(panel()).getByText("Pierwsza myśl")).not.toBeVisible();
  await user.click(within(panel()).getByText("Oryginalny wpis"));
  expect(within(panel()).getByText("Pierwsza myśl")).toBeVisible();
  await act(async () => { desktop = false; mediaListeners.forEach((listener) => listener()); });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(within(row("a")).getByRole("link"));
  const dialog = screen.getByRole("dialog", { name: "Co chcesz z tym zrobić?" });
  expect(within(dialog).getByText("Pierwsza myśl")).toBeVisible();
  expect(mocks.status).not.toHaveBeenCalled();
});

it("na telefonie otwiera dialog porządkowania z linkiem do wpisu w adresie", async () => {
  desktop = false;
  const user = userEvent.setup();
  start();
  await user.click(within(row("a")).getByRole("link"));
  expect(screen.getByRole("dialog", { name: "Co chcesz z tym zrobić?" })).toBeInTheDocument();
  expect(screen.queryByRole("complementary", { name: "Przetwarzanie wpisu" })).not.toBeInTheDocument();
  expect(screen.getByTestId("address")).toHaveTextContent("/inbox?other=keep&status=unprocessed&item=a&organize=true");
});

it("otwiera wskazany wpis z adresu bez resetowania wybranej intencji", async () => {
  const user = userEvent.setup();
  start("/knowledge?section=inbox&item=a&organize=true");
  await user.click(await within(panel()).findByRole("button", { name: "Zapisz notatkę" }));
  const content = within(panel()).getByLabelText("Treść notatki");
  await user.clear(content); await user.type(content, "Kontynuowana treść");
  await user.click(within(row("a")).getByRole("link"));
  expect(within(panel()).getByLabelText("Treść notatki")).toHaveValue("Kontynuowana treść");
});

it("zachowuje poprawki podglądu i zapisuje tylko wskazany pomysł", async () => {
  const user = userEvent.setup();
  start();
  const open = async () => {
    await user.click(screen.getByRole("button",{name:"Uporządkuj wiele"}));
    await user.click(screen.getByRole("menuitem",{name:"Uporządkuj z AI"}));
  };
  await open();
  await user.click(screen.getByRole("button",{name:"Analizuj nowe (2)"}));
  await user.selectOptions((await screen.findAllByLabelText("Proponowana akcja"))[0],"someday");
  await user.click(screen.getByRole("button",{name:"Zamknij okno"}));
  await open();
  expect(screen.queryByText("Analizuj nowe (2)")).not.toBeInTheDocument();
  expect(screen.getAllByLabelText("Proponowana akcja")[0]).toHaveValue("someday");
  expect(mocks.status).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox",{name:"Pierwsza myśl"}));
  await user.click(screen.getByRole("button",{name:"Zatwierdź wybrane (1)"}));
  expect(mocks.status).toHaveBeenCalledExactlyOnceWith("a","someday");
  await user.click(screen.getByRole("tab",{name:"Kiedyś / Może"}));
  expect(screen.getByRole("link",{name:"Pierwsza myśl"})).toBeInTheDocument();
});

it("odhacza samodzielne Działanie bez pytania o Projekt", async () => {
  const user = userEvent.setup();
  start();
  await user.click(await screen.findByRole("button",{name:"Oznacz jako wykonane"}));
  expect(mocks.triage).toHaveBeenCalledExactlyOnceWith("a",{kind:"action",complete:true,title:"Pierwsza myśl",detail:"Pierwsza myśl"});
});

it("rozróżnia częściową kolejkę i błąd pobierania z ponowieniem", async () => {
  const user = userEvent.setup();
  fixture.inbox = [];
  const fetchNextPage = vi.fn();
  const partial = { data: { items: [] }, hasNextPage: true, fetchNextPage };
  mocks.page.mockReturnValue(partial);
  const refresh = start();
  expect(screen.getByText("Brak dopasowań we wczytanych wpisach")).toBeVisible();
  expect(screen.queryByText("Zapisz do Skrzynki")).toBeNull();
  mocks.page.mockReturnValue({ ...partial, isError: true, isFetchNextPageError: true });
  refresh();
  expect(screen.getByRole("alert")).toHaveTextContent("Nie udało się pobrać");
  await user.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  expect(fetchNextPage).toHaveBeenCalledOnce();
});
