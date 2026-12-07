import { useState, type ComponentProps } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emptyState } from "../data/empty";
import { pageLocalKnowledge } from "../data/localWorkspaceRepository";
import type { WorkspacePageQuery } from "../data/workspaceRepository";
import type { AppState, CreateKnowledgeInput, KnowledgeItem } from "../domain/types";
import { KnowledgePage } from "./KnowledgePage";
import { draftStorageKey } from "../hooks/usePersistentDraft";
import { emptyDraft } from "../components/creationDraft";
import type { PageSearchScope } from "../components/page-search-context";

const mocks = vi.hoisted(() => ({ store: vi.fn(), page: vi.fn(), loadPage: vi.fn(), releaseDueInbox: vi.fn(), notifyUndo: vi.fn() }));
vi.mock("../app/useStore", () => ({ useStore: mocks.store }));
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: "user" }, mode }) }));
vi.mock("../data/supabaseWorkspaceRepository", () => ({ createSupabaseWorkspaceRepository: () => ({ loadPage: mocks.loadPage }) }));
vi.mock(import("../hooks/useWorkspaceInfinitePage"), async (original) => ({ ...await original(), useWorkspaceInfinitePage: mocks.page }));
vi.mock("../components/AppShell", async () => {
  const { CreationTestShell } = await import("../test/CreationTestShell");
  const { GlobalSearch } = await import("../components/GlobalSearch");
  const { PageSearchContext } = await import("../components/page-search-context");
  return {
    AppShell: ({ children, searchScope, ...props }: ComponentProps<typeof CreationTestShell> & { searchScope?: PageSearchScope }) => (
      <CreationTestShell {...props}>
        {searchScope ? <PageSearchContext.Provider value={searchScope}><GlobalSearch /></PageSearchContext.Provider> : null}
        {children}
      </CreationTestShell>
    ),
    PageHeading: ({ action }: { action: import("react").ReactNode }) => action
  };
});
vi.mock("../components/action-feedback-context", async (original) => ({ ...await original<typeof import("../components/action-feedback-context")>(), useActionFeedback: () => ({ notifyUndo: mocks.notifyUndo, notifySuccess: vi.fn() }) }));

let state: AppState;
let mode: "demo" | "supabase";
let pageItems: KnowledgeItem[];
let createdInputs: CreateKnowledgeInput[];
beforeEach(() => {
  state = { ...structuredClone(emptyState), workspaceId: "workspace" };
  mode = "demo";
  pageItems = [];
  createdInputs = [];
  mocks.loadPage.mockReset();
  mocks.notifyUndo.mockReset();
  mocks.page.mockImplementation(() => ({ data: { items: pageItems, totalCount: pageItems.length }, isPending: false, isError: false, hasNextPage: true }));
});
afterEach(() => vi.unstubAllGlobals());

function Harness() {
  const [current, setCurrent] = useState(state);
  const location = useLocation();
  const navigate = useNavigate();
  mocks.store.mockReturnValue({ state: current, loading: false, releaseDueInbox: mocks.releaseDueInbox, createKnowledge: async (input: CreateKnowledgeInput) => {
    createdInputs.push(input);
    const item: KnowledgeItem = { id: "new-note", type: "note", title: input.title, detail: input.detail, createdAt: "2026-09-27", version: 1 };
    setCurrent((previous) => ({ ...previous, knowledge: [...previous.knowledge, item] }));
    return item.id;
  }, setVisibility: async (_: string, id: string, visibility: "active" | "archived" | "trashed") => setCurrent((previous) => ({ ...previous, knowledge: previous.knowledge.map((item) => item.id === id ? {
    ...item, archivedAt: visibility === "archived" ? "2026-09-27" : undefined,
    trashedAt: visibility === "trashed" ? "2026-09-27" : undefined, version: (item.version ?? 0) + 1
  } : item) })) });
  return <><KnowledgePage /><output data-testid="url">{location.search}</output><button onClick={() => navigate("/knowledge?q=changed")}>Zmień adres</button><button onClick={() => navigate(-1)}>Wstecz test</button><button onClick={() => { pageItems = current.knowledge; setCurrent({ ...current }); }}>Doładuj stronę test</button></>;
}
function start(path: string) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}><Harness /></MemoryRouter></QueryClientProvider>);
}

function readLocalPages() {
  mocks.page.mockImplementation((collection, pageSize, options) => {
    if (collection !== "knowledge") return { data: { items: [], totalCount: 0 } };
    const current: AppState = mocks.store().state;
    const page = pageLocalKnowledge(current, { ...options, workspaceId: "workspace", collection, pageSize } satisfies WorkspacePageQuery);
    return { data: page, isPending: false, isError: false, hasNextPage: Boolean(page.nextCursor) };
  });
}

it("pokazuje płaską Bibliotekę i pozwala doładować starsze wpisy przed migracją sekcji", async () => {
  const user = userEvent.setup();
  mode = "supabase";
  const items = Array.from({ length: 4 }, (_, index): KnowledgeItem => ({
    id: `legacy-note-${index}`, title: `Starsza notatka ${index + 1}`, type: "note", detail: ""
  }));
  const fetchNextPage = vi.fn();
  mocks.page.mockImplementation((collection, _pageSize, options) => collection === "knowledge" && options.knowledgeGrouped ? {
    data: { items, totalCount: 5, knowledgeGrouped: false }, hasNextPage: true, fetchNextPage
  } : { data: { items: [], totalCount: 0 } });

  start("/knowledge");

  const list = screen.getByRole("list", { name: "Wyniki w Bibliotece" });
  expect(within(list).getAllByRole("listitem")).toHaveLength(4);
  expect(screen.queryByRole("region", { name: "Notatki" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Wczytaj więcej" }));
  expect(fetchNextPage).toHaveBeenCalledOnce();
});

it("pokazuje ostatnie wpisy z pełnymi licznikami i zachowuje Projekt po przejściu do listy i Wstecz", async () => {
  const user = userEvent.setup();
  state.areas = [{ id: "project", name: "Projekt testowy", visibility: "active", createdAt: "", updatedAt: "" }];
  state.actions = [{ id: "completed", version: 1, areaId: "project", title: "Zakończone Działanie", detail: "", status: "completed", position: 0, isNext: false, pinnedToToday: false, checklist: [] }];
  state.knowledge = [
    ...Array.from({ length: 54 }, (_, index): KnowledgeItem => ({ id: `note-${index}`, title: `Notatka ${index}`, type: "note", detail: "", createdAt: new Date(Date.UTC(2026, 8, index + 1)).toISOString() })),
    ...Array.from({ length: 4 }, (_, index): KnowledgeItem => ({ id: `research-${index}`, title: `Poszukiwanie ${index}`, type: "investigation", detail: "", createdAt: `2026-08-0${index + 1}` })),
    { id: "resource", title: "Materiał Projektu", type: "resource", detail: "" },
    { id: "unlinked", title: "Inny materiał", type: "resource", detail: "" }
  ];
  state.knowledge[0].updatedAt = "2026-12-01";
  state.knowledgeLinks = state.knowledge.filter((item) => item.id !== "unlinked").map(({ id }) => ({ id: `link-${id}`, knowledgeItemId: id, actionId: "completed", meaning: "reference", createdAt: "" }));
  readLocalPages();
  start("/knowledge");
  expect(screen.getByRole("link", { name: "Inny materiał" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Filtry Biblioteki" }));
  await user.selectOptions(screen.getByRole("combobox", { name: "Filtr Projektu" }), "project");
  await user.click(screen.getByRole("button", { name: /^Pokaż \d/ }));

  const notes = screen.getByRole("region", { name: "Notatki" });
  expect(within(notes).getAllByRole("listitem").map((row) => within(row).getByRole("link").textContent)).toEqual(["Notatka 53", "Notatka 52", "Notatka 51"]);
  expect(within(notes).getByText("54")).toBeVisible();
  const research = screen.getByRole("region", { name: "Poszukiwania" });
  expect(within(research).getAllByRole("listitem")).toHaveLength(3);
  expect(within(research).getByText("4")).toBeVisible();
  const materials = screen.getByRole("region", { name: "Materiały" });
  expect(within(materials).getByRole("link", { name: "Materiał Projektu" })).toBeVisible();
  expect(within(materials).queryByRole("link", { name: "Pokaż wszystkie" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Inny materiał" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Decyzje" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Wczytaj więcej" })).not.toBeInTheDocument();

  const showAll = within(notes).getByRole("link", { name: "Pokaż wszystkie" });
  showAll.focus();
  await user.keyboard("{Enter}");
  expect(screen.getByTestId("url")).toHaveTextContent("?area=project&kind=note");
  expect(screen.getByRole("list", { name: "Wyniki w Bibliotece" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Wczytaj więcej" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Notatka 0" })).toBeVisible();
  await user.click(screen.getByText("Wstecz test"));
  expect(screen.getByRole("region", { name: "Notatki" })).toBeVisible();
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?area=project$/);
});

it("wyszukuje w aktywnej Bibliotece i przechodzi do Archiwum z zachowaniem frazy i zgodnych filtrów", async () => {
  const user = userEvent.setup();
  state.areas = [{ id: "project", name: "Projekt testowy", visibility: "active", createdAt: "", updatedAt: "" }];
  state.knowledge = [{ id: "archived", type: "note", title: "Odnaleziona notatka", detail: "Zarchiwizowana treść", archivedAt: "2026-09-27" }];
  state.knowledgeLinks = [{ id: "link", knowledgeItemId: "archived", areaId: "project", meaning: "reference", createdAt: "" }];
  readLocalPages();
  start("/knowledge?area=project&kind=note&revisit=due&status=resolved");

  const search = screen.getByRole("combobox", { name: "Szukaj w Bibliotece" });
  await user.type(search, "Odnaleziona{Enter}");
  const archive = await screen.findByRole("link", { name: "Szukaj w Archiwum" });
  expect(archive).toHaveAttribute("href", "/knowledge?area=project&kind=note&q=Odnaleziona&visibility=archived");
  archive.focus();
  await user.keyboard("{Enter}");
  const menu = screen.getByRole("button", { name: "Więcej opcji: Odnaleziona notatka" });
  await user.click(menu);
  await user.click(screen.getByRole("button", { name: "Podgląd" }));
  expect(await screen.findByRole("dialog", { name: "Odnaleziona notatka" })).toHaveTextContent("Zarchiwizowana treść");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(menu).toHaveFocus());
  await user.click(menu);
  await user.click(screen.getByRole("button", { name: "Przywróć" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Odnaleziona notatka" })).not.toBeInTheDocument());
  await user.click(screen.getByRole("link", { name: "Wróć do aktywnych" }));
  expect(screen.getByRole("listitem")).toHaveTextContent("Notatka");
  expect(screen.getByRole("link", { name: "Odnaleziona notatka" })).toBeVisible();
  await act(async () => { await mocks.notifyUndo.mock.calls[0][0].undo(); });
  expect(screen.getByRole("link", { name: "Szukaj w Archiwum" })).toBeVisible();
});

it("otwiera Archiwum z menu widoków i zachowuje frazę przy powrocie", async () => {
  const user = userEvent.setup();
  state.knowledge = [
    { id: "active", type: "note", title: "OAuth w Bibliotece", detail: "" },
    { id: "archived", type: "note", title: "OAuth w Archiwum", detail: "", archivedAt: "2026-09-27" },
    { id: "other", type: "note", title: "Paginacja w Archiwum", detail: "", archivedAt: "2026-09-27" }
  ];
  readLocalPages();
  start("/knowledge?q=OAuth");

  const search = screen.getByRole("combobox", { name: "Szukaj w Bibliotece" });
  await user.clear(search);
  await user.type(search, "Paginacja");
  expect(screen.getByRole("link", { name: "OAuth w Bibliotece" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Archiwum" })).not.toBeInTheDocument();
  screen.getByRole("button", { name: "Widoki Biblioteki" }).focus();
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(screen.getByRole("menuitemradio", { name: "Archiwum" })).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(screen.getByRole("combobox", { name: "Szukaj w Archiwum" })).toHaveValue("OAuth");
  expect(screen.getByRole("link", { name: "OAuth w Archiwum" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Paginacja w Archiwum" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Wstecz test" }));
  expect(screen.getByRole("combobox", { name: "Szukaj w Bibliotece" })).toHaveValue("OAuth");
  expect(screen.getByRole("link", { name: "OAuth w Bibliotece" })).toBeVisible();
});

it.each(["pending", "error"])("wstrzymuje pusty stan i skrót do Archiwum podczas odczytu %s", (status) => {
  mocks.page.mockReturnValue({ isPending: status === "pending", isError: status === "error", isFetching: status === "pending" });
  start("/knowledge?q=bez-wynikow");
  expect(screen.queryByRole("link", { name: "Szukaj w Archiwum" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Brak pasujących wpisów" })).not.toBeInTheDocument();
  if (status === "pending") expect(screen.getByRole("status", { name: "Ładowanie Wiedzy" })).toBeVisible();
  else expect(screen.getByRole("alert")).toHaveTextContent("Nie udało się pobrać Biblioteki Wiedzy.");
});

it("pozwala usunąć frazę z bezpośredniego linku do Biblioteki", async () => {
  const user = userEvent.setup();
  start("/knowledge?q=missing");
  expect(screen.getByRole("heading", { name: "Brak pasujących wpisów" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Wyczyść wszystkie" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Usuń frazę: missing" }));
  await waitFor(() => expect(screen.queryByText("Brak pasujących wpisów")).not.toBeInTheDocument());
  expect(screen.getByTestId("url")).toHaveTextContent(/^$/);
  expect(screen.queryByRole("button", { name: "Usuń frazę: missing" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Filtry Biblioteki" })).toHaveFocus();
});

it("otwiera podgląd wpisu spoza załadowanej strony", async () => {
  state.knowledge = [{ id: "older-note", type: "note", title: "Starsza notatka", detail: "Zachowana treść" }];
  start("/knowledge?preview=older-note");
  expect(await screen.findByRole("dialog", { name: "Starsza notatka" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Otwórz pełny widok" })).toHaveAttribute("href", "/knowledge/older-note");
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("button", { name: "Filtry Biblioteki" })).toHaveFocus();
});

it("zachowuje podgląd po zmianie filtrów, gdy serwer znajduje wpis poza pierwszą stroną", async () => {
  mode = "supabase";
  const matchMedia = window.matchMedia.bind(window);
  vi.stubGlobal("matchMedia", (query: string) => ({
    ...matchMedia(query), matches: query === "(min-width: 1440px)" || query === "(min-width: 1200px)"
  }));
  const item: KnowledgeItem = { id: "older-note", type: "note", title: "Starsza notatka", detail: "Zachowana treść" };
  state.knowledge = [item];
  state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: "2026-10-01", updatedAt: "2026-10-01" }];
  state.knowledgeLinks = [{ id: "link", knowledgeItemId: item.id, actionId: "old-action", meaning: "reference", createdAt: "2026-10-01" }];
  mocks.page.mockImplementation((_collection, _pageSize, options) => ({
    data: { items: options?.searchText === "starsza" ? [item] : [], totalCount: 2 },
    isPending: false, isError: false, hasNextPage: true
  }));
  mocks.loadPage.mockResolvedValue({ items: [item] });
  start("/knowledge?area=project&q=starsza&preview=older-note");
  await userEvent.click(screen.getByRole("button", { name: "Usuń frazę: starsza" }));
  await waitFor(() => expect(mocks.loadPage).toHaveBeenCalledWith(expect.objectContaining({
    knowledgeItemId: item.id, projectId: "project", searchText: ""
  })));
  expect(await screen.findByText("Tego wpisu obecnie nie widać na liście.")).toBeVisible();
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?area=project&preview=older-note$/);
  expect(screen.getByRole("complementary", { name: item.title })).toBeVisible();

  mocks.loadPage.mockResolvedValue({ items: [] });
  await userEvent.click(screen.getByRole("button", { name: /^Filtry Biblioteki/ }));
  const filters = screen.getByRole("dialog", { name: "Filtry Biblioteki" });
  await userEvent.selectOptions(within(filters).getByLabelText("Rodzaj Wiedzy"), "decision");
  await userEvent.click(within(filters).getByRole("button", { name: /^Pokaż/ }));
  await waitFor(() => expect(screen.queryByRole("complementary", { name: item.title })).not.toBeInTheDocument());
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?area=project&kind=decision$/);
});

it("przywraca frazę z historii adresu", async () => {
  const user = userEvent.setup();
  start("/knowledge?q=original");
  await user.click(screen.getByText("Zmień adres"));
  expect(screen.getByRole("button", { name: "Usuń frazę: changed" })).toBeInTheDocument();
  await user.click(screen.getByText("Wstecz test"));
  expect(screen.getByRole("button", { name: "Usuń frazę: original" })).toBeInTheDocument();
  expect(mocks.page).toHaveBeenCalledWith("knowledge", 50, expect.objectContaining({ searchText: "original" }));
});

it("umieszcza Filtry obok zakładek Biblioteki, poza zakresem klawiszy tablisty", async () => {
  const user = userEvent.setup();
  start("/knowledge");
  const tabs = screen.getByRole("tablist", { name: "Widoki Wiedzy" });
  const filters = screen.getByRole("button", { name: "Filtry Biblioteki" });
  expect(filters.parentElement).toBe(tabs.parentElement);
  expect(filters).toHaveTextContent(/^$/);
  expect(within(tabs).queryByRole("button")).not.toBeInTheDocument();
  await user.click(filters);
  await user.click(screen.getByRole("button", { name: "Zamknij okno" }));
  expect(filters).toHaveFocus();
  within(tabs).getByRole("tab", { name: "Biblioteka" }).focus();
  await user.keyboard("{ArrowRight}");
  expect(within(tabs).getByRole("tab", { name: /^Skrzynka/ })).toHaveFocus();
  expect(screen.queryByRole("button", { name: "Filtry Biblioteki" })).not.toBeInTheDocument();
});

it("pokazuje Kurs JS po wyszukaniu nazwy powiązanego projektu", () => {
  const today = "2026-11-28";
  state.areas = [{ id: "project", name: "Nauka JavaScript - teoria", visibility: "active", createdAt: today, updatedAt: today }];
  state.knowledgeLinks = [{ id: "link", knowledgeItemId: "course", areaId: "project", meaning: "reference", createdAt: today }];
  pageItems = [{ id: "course", title: "Kurs JS", type: "resource", detail: "" }];
  start("/knowledge?q=JavaScript");

  expect(screen.getByRole("link", { name: "Kurs JS" })).toBeInTheDocument();
  expect(screen.getByText("Nauka JavaScript - teoria")).toBeInTheDocument();
});

it("pokazuje treść jednakowo nazwanych rezultatów i otwiera podgląd z menu wiersza", async () => {
  const user = userEvent.setup();
  const today = "2026-11-28";
  state.areas = [{ id: "project", name: "Projekt", visibility: "active", createdAt: today, updatedAt: today }];
  state.knowledgeLinks = ["first", "second", "other"].map((id) => ({
    id, knowledgeItemId: id, areaId: "project", meaning: "reference", createdAt: today
  }));
  pageItems = [
    { id: "first", title: "Wynik", type: "artifact", detail: "Pierwsza wersja rezultatu" },
    { id: "second", title: "Wynik", type: "artifact", detail: "Druga wersja rezultatu" },
    { id: "other", title: "Inny wynik", type: "artifact", detail: "Treść unikalnego rezultatu" }
  ];
  start("/knowledge");

  expect(screen.getByText("Pierwsza wersja rezultatu")).toHaveClass("knowledge-result-excerpt");
  expect(screen.getByText("Druga wersja rezultatu")).toHaveClass("knowledge-result-excerpt");
  expect(screen.queryByText("Treść unikalnego rezultatu")).not.toBeInTheDocument();
  expect(screen.queryByText("Podgląd")).not.toBeInTheDocument();
  const [menu] = screen.getAllByRole("button", { name: "Więcej opcji: Wynik" });
  await user.click(menu!);
  await user.click(screen.getByRole("button", { name: "Podgląd" }));
  expect(await screen.findByRole("dialog", { name: "Wynik" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Zamknij okno" }));
  await waitFor(() => expect(menu).toHaveFocus());
});

it("stosuje filtry dopiero po zatwierdzeniu i usuwa nieaktualny status czytania", async () => {
  const user = userEvent.setup();
  start("/knowledge?format=book&readingStatus=reading");

  expect(screen.getByRole("button", { name: "Usuń filtr: Książki" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /^Filtry Biblioteki/ }));
  const kind = screen.getByRole("combobox", { name: "Rodzaj Wiedzy" });
  expect(kind).toHaveValue("resource");

  await user.selectOptions(kind, "note");
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?format=book&readingStatus=reading$/);
  expect(screen.queryByRole("combobox", { name: "Filtr statusu czytania" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /^Pokaż / }));
  expect(screen.queryByRole("button", { name: "Usuń filtr: Książki" })).not.toBeInTheDocument();
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?kind=note$/);
});

it("filtruje książki według statusu, usuwa formę i przywraca filtry przyciskiem Wstecz", async () => {
  const user = userEvent.setup();
  pageItems = [
    { id: "book", title: "Czytana książka", type: "resource", resourceFormat: "book", readingStatus: "reading", detail: "" },
    { id: "link", title: "Link do dokumentacji", type: "resource", detail: "" },
    { id: "note", title: "Moja notatka", type: "note", detail: "" }
  ];
  start("/knowledge");
  const trigger = screen.getByRole("button", { name: "Filtry Biblioteki" });
  await user.click(trigger);
  expect(screen.getByText("Więcej filtrów").closest("details")).not.toHaveAttribute("open");
  await user.selectOptions(screen.getByRole("combobox", { name: "Rodzaj Wiedzy" }), "resource");
  await user.selectOptions(screen.getByRole("combobox", { name: "Forma materiału" }), "book");
  await user.selectOptions(screen.getByRole("combobox", { name: "Filtr statusu czytania" }), "reading");
  await user.click(screen.getByRole("button", { name: /^Pokaż / }));
  expect(trigger).toHaveFocus();
  expect(screen.getByRole("link", { name: "Czytana książka" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Link do dokumentacji" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Usuń filtr: Książki" }));
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?kind=resource$/);
  expect(screen.getByRole("link", { name: "Link do dokumentacji" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Wyczyść wszystkie" })).not.toBeInTheDocument();
  await user.click(screen.getByText("Wstecz test"));
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?format=book&readingStatus=reading$/);
  expect(screen.queryByRole("link", { name: "Link do dokumentacji" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Usuń filtr: W trakcie" })).toBeInTheDocument();
});

it("pozwala filtrować po grupie bez projektu, a anulowanie zachowuje zastosowane kryteria", async () => {
  const user = userEvent.setup();
  state.goals = [{ id: "group", title: "Grupa testowa", visibility: "active", status: "active", kind: "custom", priority: "normal", outcome: "", createdAt: "2026-11-28" }];
  start("/knowledge?q=fraza");
  const trigger = screen.getByRole("button", { name: "Filtry Biblioteki" });
  await user.click(trigger);
  await user.click(screen.getByText("Więcej filtrów"));
  await user.selectOptions(screen.getByRole("combobox", { name: "Filtr grupy" }), "group");
  await user.click(screen.getByRole("button", { name: /^Pokaż / }));
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?q=fraza&goal=group$/);
  await user.click(trigger);
  expect(screen.getByText("Więcej filtrów").closest("details")).toHaveAttribute("open");
  await user.selectOptions(screen.getByRole("combobox", { name: "Widoczność Biblioteki" }), "archived");
  await user.click(screen.getByRole("button", { name: "Zamknij okno" }));
  expect(trigger).toHaveFocus();
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?q=fraza&goal=group$/);
  expect(screen.queryByRole("button", { name: "Wyczyść wszystkie" })).not.toBeInTheDocument();

  await user.click(trigger);
  await user.selectOptions(screen.getByRole("combobox", { name: "Rodzaj Wiedzy" }), "note");
  await user.click(screen.getByRole("button", { name: /^Pokaż / }));
  await user.click(screen.getByRole("button", { name: "Wyczyść wszystkie" }));
  expect(screen.getByTestId("url")).toHaveTextContent(/^\?q=fraza$/);
  expect(screen.getByRole("button", { name: "Usuń frazę: fraza" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Usuń filtr:/ })).not.toBeInTheDocument();
});

it("otwiera nową notatkę pomimo zapisanych szkiców i umożliwia wznowienie starszych rodzajów", async () => {
  const user = userEvent.setup();
  for (const [scope, kind, title, detail] of [
    ["creation:global:library:note", "note", "", "Treść starej notatki"],
    ["creation:global:library:resource", "resource", "Stary materiał", ""],
    ["creation:global:library", "decision", "Stara decyzja", "Uzasadnienie decyzji"]
  ]) {
    localStorage.setItem(draftStorageKey("user", "workspace", scope!, "new"), JSON.stringify({ version: 2, savedAt: "2026-11-28", value: { ...emptyDraft, mode: "library", libraryKind: kind, title, detail } }));
  }
  start("/knowledge");
  for (const [kind, field, value] of [
    ["Notatka", "Treść notatki", "Treść starej notatki"],
    ["Materiał", "Nazwa materiału", "Stary materiał"],
    ["Decyzja", "Co zostało zdecydowane?", "Stara decyzja"]
  ]) {
    await user.click(screen.getByText("Dodaj test"));
    expect(await screen.findByLabelText("Treść notatki")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: new RegExp(`^Wznów szkic: ${kind}`) }));
    expect(await screen.findByLabelText(field!)).toHaveValue(value);
    await user.keyboard("{Escape}");
  }
});

it("zachowuje treść po zmianie rodzaju i zapisuje ją z klawiatury", async () => {
  const user = userEvent.setup();
  start("/knowledge");
  await user.click(screen.getByText("Dodaj test"));
  const note = await screen.findByLabelText("Treść notatki");
  await waitFor(() => expect(note).toHaveFocus());
  expect(screen.queryByRole("button", { name: /^Wznów szkic/ })).not.toBeInTheDocument();
  await user.keyboard("Treść, która ma zostać");
  const kind = screen.getByRole("combobox", { name: "Rodzaj wpisu" });
  await user.selectOptions(kind, "decision");
  expect(screen.getByLabelText("Uzasadnienie i konsekwencje")).toHaveValue("Treść, która ma zostać");
  await user.selectOptions(kind, "note");
  expect(screen.getByLabelText("Treść notatki")).toHaveValue("Treść, która ma zostać");
  screen.getByLabelText("Treść notatki").focus();
  await user.keyboard("{Control>}{Enter}{/Control}");
  await waitFor(() => expect(createdInputs).toHaveLength(1));
  expect(createdInputs[0]).toMatchObject({ kind: "note", detail: "Treść, która ma zostać" });
});

it("otwiera decyzję z projektem i grupą z bieżącego widoku", async () => {
  const user = userEvent.setup();
  state.areas = [{ id: "project", name: "Projekt testowy", visibility: "active", createdAt: "2026-11-28", updatedAt: "2026-11-28" }];
  state.goals = [{ id: "group", title: "Samodzielna grupa", visibility: "active", status: "active", kind: "custom", priority: "normal", outcome: "", createdAt: "2026-11-28" }];
  start("/knowledge?kind=decision&area=project&goal=group");
  await user.click(screen.getByText("Dodaj test"));
  expect(await screen.findByRole("dialog", { name: "Dodaj decyzję" })).toBeInTheDocument();
  const details = screen.getByText("Projekt: Projekt testowy · Grupa działań: Samodzielna grupa");
  expect(details.closest("details")).not.toHaveAttribute("open");
  await user.type(screen.getByLabelText("Co zostało zdecydowane?"), "Wybór testowy");
  await user.type(screen.getByLabelText("Uzasadnienie i konsekwencje"), "Sprawdziliśmy oba powiązania.");
  await user.click(screen.getByRole("button", { name: "Zapisz decyzję" }));
  await waitFor(() => expect(createdInputs).toHaveLength(1));
  expect(createdInputs[0].relations?.map(({ target }) => target)).toEqual([{ areaId: "project" }, { goalId: "group" }]);
});

it("pokazuje nową notatkę poza pierwszą stroną, deduplikuje ją i respektuje archiwizację", async () => {
  const user = userEvent.setup();
  state.knowledge = Array.from({ length: 60 }, (_, i) => ({ id: `old-${i}`, type: "note", title: `Stary ${i}`, detail: "", createdAt: "2026-01-01" }));
  pageItems = state.knowledge.slice(0, 50);
  start("/knowledge?kind=note");
  await user.click(screen.getByText("Dodaj test"));
  await user.type(await screen.findByLabelText("Treść notatki"), "Nowa myśl");
  await user.click(screen.getByRole("button", { name: "Zapisz notatkę" }));
  expect(await screen.findByRole("link", { name: "Nowa myśl" })).toBeInTheDocument();
  await user.click(screen.getByText("Doładuj stronę test"));
  expect(screen.getAllByRole("link", { name: "Nowa myśl" })).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Więcej opcji: Nowa myśl" }));
  await user.click(screen.getByRole("button", { name: "Archiwizuj" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Nowa myśl" })).not.toBeInTheDocument());
});

it("wybiera źródłową książkę spoza początkowo załadowanej Wiedzy", async () => {
  const user = userEvent.setup();
  const book: KnowledgeItem = { id: "off-page-book", type: "resource", resourceFormat: "book", title: "Książka z osobnej strony", detail: "" };
  mocks.page.mockImplementation((_collection, _size, options) => ({ data: { items: options?.resourceFormat === "book" ? [book] : [], totalCount: 1 }, isPending: false, isError: false, hasNextPage: false }));
  start("/knowledge");
  await user.click(screen.getByText("Dodaj test"));
  await user.type(await screen.findByLabelText("Treść notatki"), "Notatka do źródła");
  await user.click(screen.getByText("Szczegóły", { exact: true }));
  await user.selectOptions(screen.getByLabelText(/Źródłowa książka/), "off-page-book");
  await user.click(screen.getByRole("button", { name: "Zapisz notatkę" }));
  await waitFor(() => expect(createdInputs).toHaveLength(1));
  expect(createdInputs[0].relations).toContainEqual({ meaning: "source", target: { targetKnowledgeItemId: "off-page-book" } });
});
