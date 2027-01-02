import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configure, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DemoAuthProvider from "../auth/DemoAuthProvider";
import { emptyState } from "../data/empty";
import { createLocalWorkspaceRepository } from "../data/localWorkspaceRepository";
import type { AppState } from "../domain/types";
import { App } from "./App";
import { StoreProvider } from "./store";

configure({ asyncUtilTimeout: 5000 });
afterEach(() => vi.unstubAllGlobals());
beforeEach(() => {
  vi.stubGlobal("indexedDB", undefined);
  setDesktop(true);
  const state: AppState = structuredClone(emptyState);
  state.areas = ["one", "two"].map((id) => ({ id, name: `Projekt ${id}`, description: "Kontekst pracy", visibility: "active", createdAt: "2026-01-01", updatedAt: "2026-01-01" }));
  state.goals = [
    { id: "current-goal", areaId: "one", title: "Bieżący rezultat", outcome: "Działający wynik", kind: "project", status: "active", visibility: "active", priority: "normal", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
    { id: "old-goal", areaId: "one", title: "Dawny rezultat", outcome: "Gotowe", kind: "project", status: "achieved", visibility: "active", priority: "normal", createdAt: "2026-01-01", updatedAt: "2026-01-01" }
  ];
  state.actions = [
    { id: "step", areaId: "one", goalId: "current-goal", version: 1, title: "Bieżący krok", detail: "Opis kroku", status: "ready", position: 0, isNext: true, pinnedToToday: false, checklist: [] },
    { id: "done", areaId: "one", version: 1, title: "Historyczny krok", detail: "", status: "completed", position: 1, isNext: false, pinnedToToday: false, checklist: [] },
    { id: "other", areaId: "two", version: 1, title: "Inny Projekt", detail: "", status: "ready", position: 2, isNext: false, pinnedToToday: false, checklist: [] }
  ];
  state.knowledge = [
    { id: "note", type: "note", title: "Notatka Projektu", detail: "Pełna treść notatki.\n".repeat(50), sourceUrl: "javascript:alert(1)", createdAt: "2026-01-02", version: 1 },
    { id: "book", type: "resource", resourceFormat: "book", title: "Książka źródłowa", detail: "Opis książki", resourceAuthor: "Autor", readingStatus: "reading", sourceUrl: "https://example.com/book", createdAt: "2026-01-01", version: 1 },
    { id: "unrelated", type: "note", title: "Wiedza innego Projektu", detail: "Inny kontekst", createdAt: "2026-01-01" }
  ];
  state.knowledgeLinks = [
    { id: "note-project", knowledgeItemId: "note", areaId: "one", meaning: "reference", createdAt: "2026-01-01" },
    { id: "note-book", knowledgeItemId: "note", targetKnowledgeItemId: "book", meaning: "source", createdAt: "2026-01-01" },
    { id: "unrelated-project", knowledgeItemId: "unrelated", areaId: "two", meaning: "reference", createdAt: "2026-01-01" }
  ];
  state.inbox = [
    { id: "capture-one", kind: "text", status: "unprocessed", content: "Pierwsza myśl do przetworzenia", createdAt: "2026-11-13T10:00:00Z" },
    { id: "capture-two", kind: "text", status: "unprocessed", content: "Druga myśl do przetworzenia", createdAt: "2026-11-13T09:00:00Z" }
  ];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
});

function setDesktop(enabled: boolean, width = 1440) {
  vi.stubGlobal("matchMedia", vi.fn((media: string) => ({
    matches: enabled && width >= Number(media.match(/^\(min-width: (\d+)px\)$/)?.[1] ?? Infinity), media, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn()
  })));
}

function renderWorkspace(path: string) {
  function LocationProbe() {
    const location = useLocation();
    const navigate = useNavigate();
    return <><output data-testid="address">{location.pathname}{location.search}</output><button onClick={() => navigate(-1)}>Historia wstecz</button></>;
  }
  return render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DemoAuthProvider><StoreProvider><App /><LocationProbe /></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
}

it("łączy Działania, Grupy działań i Wiedzę we właściwym Projekcie", async () => {
  const user = userEvent.setup();
  renderWorkspace("/projects/one");
  const actions = within(await screen.findByRole("region", { name: "Działania" }));
  const goals = within(screen.getByRole("region", { name: "Grupy działań" }));
  const knowledge = within(screen.getByRole("region", { name: "Wiedza" }));
  expect(screen.getAllByRole("link", { name: /Bieżący krok/ })).toHaveLength(1);
  expect(actions.getByRole("link", { name: "Bieżący krok" })).toBeVisible();
  expect(actions.getByText("Opis kroku")).toBeVisible();
  expect(actions.queryByText("Historyczny krok")).not.toBeInTheDocument();
  expect(actions.queryByText("Inny Projekt")).not.toBeInTheDocument();
  expect(goals.getByRole("link", { name: /Bieżący rezultat/ })).toBeVisible();
  expect(goals.queryByText("Dawny rezultat")).not.toBeInTheDocument();
  expect(await knowledge.findByRole("link", { name: /Notatka Projektu/ })).toBeVisible();
  expect(knowledge.queryByText("Wiedza innego Projektu")).not.toBeInTheDocument();
  expect(screen.queryByRole("tablist", { name: "Zawartość Projektu" })).not.toBeInTheDocument();

  await user.selectOptions(goals.getByRole("combobox", { name: "Widok grup działań" }), "history");
  expect(goals.getByText("Dawny rezultat")).toBeVisible();
  expect(actions.getByText("Bieżący krok")).toBeVisible();
  expect(knowledge.getByText("Notatka Projektu")).toBeVisible();
});

it("przy 1024 px wyświetla wszystkie trzy pełne listy bez przechodzenia do osobnych widoków", async () => {
  setDesktop(true, 1024);
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  for (let i = 1; i <= 7; i++) {
    state.actions.push({ ...state.actions[0]!, id: `extra-action-${i}`, title: `Dodatkowy krok ${i}`, position: i, isNext: false });
    state.goals.push({ ...state.goals[0]!, id: `extra-goal-${i}`, title: `Dodatkowa grupa ${i}` });
    state.knowledge.push({ ...state.knowledge[0]!, id: `extra-note-${i}`, title: `Dodatkowa notatka ${i}` });
    state.knowledgeLinks.push({ ...state.knowledgeLinks[0]!, id: `extra-link-${i}`, knowledgeItemId: `extra-note-${i}` });
  }
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderWorkspace("/projects/one");
  const actions = within(await screen.findByRole("region", { name: "Działania" }));
  const goals = within(screen.getByRole("region", { name: "Grupy działań" }));
  const knowledge = within(screen.getByRole("region", { name: "Wiedza" }));
  expect(screen.queryByRole("tablist", { name: "Zawartość Projektu" })).not.toBeInTheDocument();
  expect(actions.getAllByRole("link", { name: /Bieżący krok|Dodatkowy krok/ })).toHaveLength(8);
  expect(goals.getAllByRole("link")).toHaveLength(8);
  expect(await knowledge.findAllByRole("link", { name: /Notatka Projektu|Dodatkowa notatka/ })).toHaveLength(8);
  expect(screen.getByTestId("address")).toHaveTextContent("/projects/one");
});

it("w Czytelni pokazuje status książki i pozwala go filtrować obok Działań i Grup", async () => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.areas[0]!.preset = "reading";
  state.knowledgeLinks.push({ ...state.knowledgeLinks[0]!, id: "book-project", knowledgeItemId: "book" });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/projects/one");
  const reading = within(await screen.findByRole("region", { name: "Książki i Wiedza" }));
  expect(reading.getByText(/Książka · Autor/)).toBeVisible();
  expect(reading.getByText("Notatka Projektu")).toBeVisible();
  await user.selectOptions(reading.getByRole("combobox", { name: "Status czytania" }), "reading");
  expect(reading.queryByText("Notatka Projektu")).not.toBeInTheDocument();
  expect(reading.getByText("Książka źródłowa")).toBeVisible();
  expect(screen.getByRole("region", { name: "Działania" })).toHaveTextContent("Bieżący krok");
  expect(screen.getByRole("region", { name: "Grupy działań" })).toHaveTextContent("Bieżący rezultat");
});

it.each(["create", "link"] as const)("obsługuje obie sekcje rezultatu bez przełączania i zapisuje wyłącznie wybraną operację (%s)", async (operation) => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.knowledge.push({ id: "artifact", title: "Gotowy raport", type: "artifact", detail: "", createdAt: "2026-01-01" });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/actions/step");
  await user.click(await screen.findByRole("button", { name: "Dodaj rezultat" }));
  const dialog = within(screen.getByRole("dialog", { name: "Dodaj rezultat" }));
  const create = within(dialog.getByRole("form", { name: "Utwórz rezultat" }));
  const link = within(dialog.getByRole("form", { name: "Połącz istniejący rezultat" }));
  expect(dialog.queryByRole("tablist")).not.toBeInTheDocument();
  expect(link.getByRole("button", { name: "Połącz" })).toBeDisabled();
  await user.clear(create.getByLabelText("Tytuł rezultatu"));
  expect(create.getByRole("button", { name: "Utwórz" })).toBeDisabled();
  await user.selectOptions(link.getByRole("combobox"), "artifact");
  await user.type(create.getByLabelText("Tytuł rezultatu"), "Nowy raport");
  await user.click(operation === "create" ? create.getByRole("button", { name: "Utwórz" }) : link.getByRole("button", { name: "Połącz" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const saved = await createLocalWorkspaceRepository().load();
  const results = saved!.knowledge.filter((item) => item.type === "artifact");
  expect(results).toHaveLength(operation === "create" ? 2 : 1);
  const expectedId = operation === "create" ? results.find((item) => item.title === "Nowy raport")!.id : "artifact";
  expect(saved!.knowledgeLinks.filter((entry) => entry.actionId === "step").map((entry) => entry.knowledgeItemId)).toEqual([expectedId]);
  expect(saved!.actions.find((item) => item.id === "step")?.status).toBe("ready");
});

it.each([
  { width: 1440, path: "/projects/one" },
  { width: 390, path: "/projects/one?view=actions" }
])("przy $width px ukrywa działania zarchiwizowanej grupy w aktywnym projekcie", async ({ width, path }) => {
  setDesktop(true, width);
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.goals[0]!.visibility = "archived";
  state.actions.push({ ...state.actions[0]!, id: "standalone", goalId: undefined, title: "Samodzielny krok" });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace(path);
  const actions = within(await screen.findByRole("region", { name: "Działania" }));
  expect(actions.queryByRole("link", { name: /Bieżący krok/ })).not.toBeInTheDocument();
  expect(actions.getByRole("link", { name: /Samodzielny krok/ })).toBeVisible();
  await user.click(actions.getByRole("button", { name: /Filtruj Działania/ }));
  expect(screen.getByRole("button", { name: "Otwarte: 1", pressed: true })).toBeVisible();
});

it.each(["archived", "trashed"] as const)("pokazuje działania projektu %s w trybie odczytu", async (visibility) => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.areas[0]!.visibility = visibility;
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/projects/one");
  const actions = within(await screen.findByRole("region", { name: "Działania" }));
  expect(actions.getByRole("link", { name: "Bieżący krok" })).toBeVisible();
  expect(actions.getByRole("button", { name: "Ukończ: Bieżący krok" })).toBeDisabled();
  await user.click(actions.getByRole("button", { name: /Filtruj Działania/ }));
  const filters = within(screen.getByRole("dialog", { name: "Filtry Działań" }));
  expect(filters.getByRole("button", { name: "Otwarte: 1", pressed: true })).toBeVisible();
  await user.click(filters.getByRole("button", { name: "Historia: 1" }));
  expect(actions.getByRole("link", { name: "Historyczny krok" })).toBeVisible();
  expect(actions.getByRole("button", { name: "Przywróć: Historyczny krok" })).toBeDisabled();
});

it("zachowuje filtry Biblioteki po powrocie ze Skrzynki przez pasek boczny", async () => {
  const user = userEvent.setup();
  renderWorkspace("/knowledge?kind=note&q=Notatka");
  await screen.findByRole("link", { name: "Notatka Projektu" });
  const sidebar = () => within(screen.getByRole("navigation", { name: "Główna nawigacja" }));
  await user.click(sidebar().getByRole("link", { name: /Skrzynka/ }));
  await user.click(await screen.findByRole("link", { name: "Druga myśl do przetworzenia" }));
  await user.click(sidebar().getByRole("link", { name: "Wiedza" }));
  await screen.findByRole("heading", { name: "Wiedza", level: 1 });
  const params = new URLSearchParams(screen.getByTestId("address").textContent!.split("?")[1]);
  expect(Object.fromEntries(params)).toEqual({ kind: "note", q: "Notatka" });
  expect(screen.getByRole("link", { name: "Notatka Projektu" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Książka źródłowa" })).not.toBeInTheDocument();
});

it("podpowiada wpisy z bieżącego Archiwum i pozwala otworzyć pełne wyniki lub wybrany wpis", async () => {
  const user = userEvent.setup();
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  const archived = Array.from({ length: 8 }, (_, index): AppState["knowledge"][number] => ({
    id: `archive-note-${index}`, type: "note", title: `OAuth w Archiwum ${index}`, detail: "", archivedAt: "2026-09-10"
  }));
  state.knowledge.push(...archived,
    { id: "active-oauth", type: "note", title: "OAuth aktywny", detail: "" },
    { id: "other-oauth", type: "note", title: "OAuth innego Projektu", detail: "", archivedAt: "2026-09-10" },
    { id: "resource-oauth", type: "resource", title: "OAuth materiał", detail: "", archivedAt: "2026-09-10" }
  );
  state.knowledgeLinks.push(...[...archived.map((item) => item.id), "active-oauth", "other-oauth", "resource-oauth"].map((id) => ({
    id: `link-${id}`, knowledgeItemId: id, areaId: id === "other-oauth" ? "two" : "one", meaning: "reference" as const, createdAt: ""
  })));
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));

  renderWorkspace("/knowledge?visibility=archived&area=one&kind=note");
  const search = await screen.findByRole("combobox", { name: "Szukaj w Archiwum" });
  await user.type(search, "OAuth");
  const suggestions = await screen.findByRole("listbox", { name: "Wyniki wyszukiwania" });
  const items = within(suggestions).getAllByRole("option");
  expect(items).toHaveLength(5);
  for (const item of items) expect(item).toHaveAccessibleName(/^OAuth w Archiwum \d — Notatka$/);
  expect(search).not.toHaveAttribute("aria-activedescendant");

  await user.keyboard("{Enter}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge?visibility=archived&area=one&kind=note&q=OAuth");
  const results = await screen.findByRole("list", { name: "Wyniki w Bibliotece" });
  await waitFor(() => expect(within(results).getAllByRole("listitem")).toHaveLength(8));

  await user.keyboard("{ArrowDown}");
  const reopened = await screen.findByRole("listbox", { name: "Wyniki wyszukiwania" });
  const first = within(reopened).getAllByRole("option")[0]!;
  await user.keyboard("{ArrowDown}");
  expect(search).toHaveAttribute("aria-activedescendant", first.id);
  const title = first.querySelector("strong")?.textContent;
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeVisible();
  await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Wiedza" }));
  expect(await screen.findByRole("combobox", { name: "Szukaj w Archiwum" })).toHaveValue("OAuth");
  expect(screen.getByTestId("address")).toHaveTextContent("area=one&kind=note&q=OAuth");
});

it("zmienia status z Przeglądu przez istniejącą komendę i pozwala cofnąć zmianę", async () => {
  const user = userEvent.setup();
  renderWorkspace("/projects/one");
  const actions = await screen.findByRole("region", { name: "Działania" });
  within(actions).getByRole("button", { name: "Ukończ: Bieżący krok" }).focus();
  await user.keyboard("{Shift>}{Enter}{/Shift}");
  const dialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
  await user.click(within(dialog).getByRole("button", { name: /W toku/ }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(await within(actions).findByRole("button", { name: "Ukończ: Bieżący krok", description: /Status: W toku\./ })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Cofnij" }));
  expect(await within(actions).findByRole("button", { name: "Ukończ: Bieżący krok", description: /Status: Do zrobienia\./ })).toBeInTheDocument();
});

it("honoruje adres sekcji i zachowuje filtry w jednym widoku Projektu", async () => {
  const user = userEvent.setup();
  renderWorkspace("/projects/one?view=actions&actions=history&other=keep");
  const actions = within(await screen.findByRole("region", { name: "Działania" }));
  expect(actions.getByRole("link", { name: "Historyczny krok" })).toBeVisible();
  expect(actions.queryByRole("link", { name: "Bieżący krok" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Grupy działań" })).toHaveTextContent("Bieżący rezultat");
  expect(await screen.findByRole("region", { name: "Wiedza" })).toHaveTextContent("Notatka Projektu");
  await user.click(actions.getByRole("button", { name: /Wybrano: Historia/ }));
  await user.click(within(screen.getByRole("dialog", { name: "Filtry Działań" })).getByRole("button", { name: "Otwarte: 1" }));
  expect(actions.getByRole("link", { name: "Bieżący krok" })).toBeVisible();
  expect(screen.getByTestId("address")).toHaveTextContent("view=actions&actions=open&other=keep");
});

it("menu Projektu otwiera właściwy formularz, zapisuje opis i przywraca fokus", async () => {
  const user = userEvent.setup();
  renderWorkspace("/projects/one");
  await user.click(await screen.findByRole("button", { name: /^Dodaj w Projekcie/ }));
  expect(screen.queryByRole("menuitem", { name: "Działanie" })).toBeNull();
  await user.keyboard("{Escape}");
  const trigger = screen.getByRole("button", { name: "Dodaj Działanie" });
  await user.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "Nowe Działanie" });
  await user.type(within(dialog).getByLabelText("Co chcesz zrobić?"), "Nowy krok Projektu");
  await user.type(within(dialog).getByLabelText("Opis"), "Opis bez rozwijania");
  await user.click(within(dialog).getByRole("button", { name: "Dodaj Działanie" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(trigger).toHaveFocus();
  const actions = screen.getByRole("region", { name: "Działania" });
  expect(within(actions).getByRole("link", { name: "Nowy krok Projektu" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Grupy działań" })).toHaveTextContent("Bieżący rezultat");
});

it("pokazuje pełną treść Wiedzy w podglądzie, zachowuje filtry i przywraca fokus po Escape", async () => {
  const user = userEvent.setup();
  renderWorkspace("/knowledge?kind=note&area=one&other=keep");
  const previewTrigger = await screen.findByRole("button", { name: "Podejrzyj Wiedzę: Notatka Projektu" });
  await user.click(previewTrigger);
  const preview = await screen.findByRole("complementary", { name: "Notatka Projektu" });
  expect(within(preview).getByRole("heading", { name: "Notatka Projektu" })).toHaveFocus();
  expect(within(preview).getByRole("region", { name: "Treść Wiedzy" }).textContent).toContain("Pełna treść notatki.\n".repeat(50));
  expect(within(preview).getByRole("link", { name: /Źródło: Książka źródłowa/ })).toBeInTheDocument();
  expect(within(preview).queryByRole("link", { name: "Otwórz źródło" })).not.toBeInTheDocument();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge?kind=note&area=one&other=keep&preview=note");
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("complementary", { name: "Notatka Projektu" })).not.toBeInTheDocument();
  expect(previewTrigger).toHaveFocus();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge?kind=note&area=one&other=keep");
});

it("wraca z pełnego widoku Wiedzy do wybranego podglądu i filtrów", async () => {
  const user = userEvent.setup();
  renderWorkspace("/knowledge?kind=note&area=one");
  await user.click(await screen.findByRole("button", { name: "Podejrzyj Wiedzę: Notatka Projektu" }));
  const preview = await screen.findByRole("complementary", { name: "Notatka Projektu" });
  await user.click(within(preview).getByRole("link", { name: "Otwórz pełny widok" }));
  const breadcrumb = await screen.findByRole("navigation", { name: "Ścieżka kontekstu" });
  await user.click(within(breadcrumb).getByRole("link", { name: "Wiedza" }));
  expect(await screen.findByRole("complementary", { name: "Notatka Projektu" })).toBeInTheDocument();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge?kind=note&area=one&preview=note");
});

it("zapisuje kroki samodzielnego Działania w podglądzie i pełnym widoku", async () => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.actions.push({
    id: "standalone", version: 1, title: "Samodzielne Działanie", detail: "", status: "ready", position: 3,
    isNext: false, pinnedToToday: false,
    checklist: [{ id: "first", title: "Sprawdź dane", completed: false }, { id: "second", title: "Zapisz wynik", completed: false }]
  });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/actions?preview=standalone");

  const preview = await screen.findByRole("complementary", { name: "Samodzielne Działanie" });
  await user.click(within(preview).getByRole("checkbox", { name: "Sprawdź dane" }));
  expect(await within(preview).findByText("1 z 2 ukończonych")).toBeVisible();
  await user.click(within(preview).getByRole("link", { name: "Otwórz pełny widok" }));
  const detail = await screen.findByRole("region", { name: "Lista kroków" });
  expect(within(detail).getByRole("checkbox", { name: "Sprawdź dane" })).toBeChecked();
  await user.click(within(detail).getByRole("checkbox", { name: "Zapisz wynik" }));
  expect(await within(detail).findByText("2 z 2 ukończonych")).toBeVisible();
  expect(screen.getByRole("button", { name: /Zmień status: Do zrobienia/ })).toBeVisible();
  await user.click(within(detail).getByRole("checkbox", { name: "Sprawdź dane" }));
  expect(await within(detail).findByText("1 z 2 ukończonych")).toBeVisible();
});

it.each([false, true])("tytuł wpisu otwiera pełny widok Wiedzy (desktop: %s)", async (desktop) => {
  setDesktop(desktop);
  const user = userEvent.setup();
  renderWorkspace("/knowledge");
  await user.click(await screen.findByRole("link", { name: "Notatka Projektu" }));
  expect(await screen.findByRole("navigation", { name: "Ścieżka kontekstu" })).toBeInTheDocument();
  expect(screen.getByTestId("address")).toHaveTextContent("/knowledge/note");
  expect(screen.queryByRole("complementary", { name: "Notatka Projektu" })).not.toBeInTheDocument();
});

it("zawęża Bibliotekę do materiałów i wyszukuje bez polskich znaków", async () => {
  const user = userEvent.setup();
  renderWorkspace("/knowledge?q=ksiazki");
  await user.click(await screen.findByRole("button", { name: "Filtry wiedzy" }));
  const filters = within(screen.getByRole("dialog", { name: "Filtry wiedzy" }));
  await user.selectOptions(filters.getByRole("combobox", { name: "Rodzaj Wiedzy" }), "resource");
  await user.click(filters.getByRole("button", { name: /^Pokaż / }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Notatka Projektu" })).not.toBeInTheDocument());
  expect(await screen.findByText("książki", { selector: "mark" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Materiały", selected: true })).toBeInTheDocument();
});

it("zamyka podgląd wpisu wykluczonego przez filtry i pokazuje metadane książki", async () => {
  const user = userEvent.setup();
  renderWorkspace("/knowledge?preview=note");
  await screen.findByRole("complementary", { name: "Notatka Projektu" });
  await user.click(screen.getByRole("button", { name: "Filtry wiedzy" }));
  const filters = within(screen.getByRole("dialog", { name: "Filtry wiedzy" }));
  await user.selectOptions(filters.getByRole("combobox", { name: "Rodzaj Wiedzy" }), "resource");
  await user.selectOptions(filters.getByLabelText("Forma materiału"), "book");
  await user.click(filters.getByRole("button", { name: /^Pokaż / }));
  await waitFor(() => expect(screen.queryByRole("complementary", { name: "Notatka Projektu" })).not.toBeInTheDocument());
  await user.click(await screen.findByRole("button", { name: "Podejrzyj Wiedzę: Książka źródłowa" }));
  const preview = await screen.findByRole("complementary", { name: "Książka źródłowa" });
  expect(within(preview).getByText(/Autor/)).toBeInTheDocument();
  expect(within(preview).getByRole("link", { name: "Otwórz źródło" })).toHaveAttribute("href", "https://example.com/book");
  expect(within(preview).getByRole("link", { name: "Otwórz źródło" })).toHaveAttribute("rel", "noopener noreferrer");
});

it("na telefonie zachowuje kontekst Projektu i skrót do Działań pod Przeglądem", async () => {
  setDesktop(false);
  renderWorkspace("/projects/one");
  await screen.findByRole("region", { name: "Następne działanie" });
  expect(screen.getByRole("tablist", { name: "Zawartość Projektu" })).toBeVisible();
  expect(screen.queryByRole("region", { name: "Działania" })).not.toBeInTheDocument();
  expect(screen.getByRole("complementary", { name: "Kontekst Projektu" })).toHaveTextContent("Bieżący rezultat");
});

it("przetwarza wpis w bocznym panelu, zachowuje oryginał i tworzy rzeczywiste Działanie", async () => {
  const user = userEvent.setup();
  const workspace = renderWorkspace("/knowledge?section=inbox");
  await user.click(await screen.findByRole("link", { name: "Pierwsza myśl do przetworzenia" }));
  const processing = screen.getByRole("complementary", { name: "Przetwarzanie wpisu" });
  await user.click(within(processing).getByRole("button", { name: /^Dodaj Działanie/ }));
  const title = within(processing).getByLabelText("Jakie Działanie wykonać?");
  await user.clear(title); await user.type(title, "Nowy krok ze Skrzynki");
  await user.click(within(processing).getByRole("button", { name: "Zapisz" }));
  expect(await within(processing).findByRole("status")).toHaveTextContent("Zapisano.");
  expect(screen.getByRole("link", { name: "Druga myśl do przetworzenia" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "Historia" }));
  expect(await screen.findByRole("link", { name: "Pierwsza myśl do przetworzenia" })).toBeInTheDocument();
  await user.click(within(screen.getByRole("navigation", { name: "Główna nawigacja" })).getByRole("link", { name: "Działania" }));
  const action = await screen.findByRole("link", { name: "Nowy krok ze Skrzynki" });
  const path = new URL((action as HTMLAnchorElement).href).pathname;
  workspace.unmount();
  renderWorkspace(path);
  await screen.findByRole("heading", { name: "Nowy krok ze Skrzynki", level: 1 });
  const persisted = await createLocalWorkspaceRepository().load();
  expect(persisted?.inbox.find((item) => item.id === "capture-one")).toMatchObject({
    status: "resolved", content: "Pierwsza myśl do przetworzenia", resolvedToIds: expect.arrayContaining([path.split("/").at(-1)])
  });
});

it("otwiera Grupa działań klawiaturą i wraca do pełnej listy z jej filtrami", async () => {
  const user = userEvent.setup();
  renderWorkspace("/goals?status=all&kind=project&other=keep");
  const goal = await screen.findByRole("link", { name: "Otwórz grupę: Bieżący rezultat" });
  expect(screen.getByRole("link", { name: "Otwórz grupę: Dawny rezultat" })).toBeInTheDocument();
  goal.focus();
  expect(goal.tabIndex).toBe(0);
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("heading", { name: "Bieżący rezultat", level: 1 })).toBeInTheDocument();
  const trail = within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" }));
  expect(trail.getByText("Bieżący rezultat")).toHaveAttribute("aria-current", "page");
  await user.click(trail.getByRole("link", { name: "Grupy działań" }));
  await screen.findByRole("link", { name: "Otwórz grupę: Bieżący rezultat" });
  await waitFor(() => expect(screen.getByRole("link", { name: "Otwórz grupę: Bieżący rezultat" })).toHaveFocus());
  expect(screen.getByTestId("address")).toHaveTextContent("/goals?status=all&kind=project&other=keep");
  await user.selectOptions(screen.getByRole("combobox", { name: "Rodzaj zadania" }), "learning");
  expect(await screen.findByText("Brak grup spełniających filtry")).toBeInTheDocument();
  await user.click(screen.getAllByRole("button", { name: "Wyczyść filtry" })[0]!);
  expect(await screen.findByRole("link", { name: "Otwórz grupę: Bieżący rezultat" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Otwórz grupę: Dawny rezultat" })).not.toBeInTheDocument();
});

it("przywraca grupę działań bez Projektu z archiwum do aktywnej listy", async () => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.goals.push({ id: "archived-goal", title: "Wznawiany rezultat", outcome: "Wynik", kind: "custom", status: "active", visibility: "archived", priority: "normal" });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/goals?status=archived");
  await user.click(await screen.findByRole("button", { name: "Przywróć" }));
  expect(await screen.findByText("Archiwum grup jest puste")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Aktywne" }));
  const restored = await screen.findByRole("link", { name: "Otwórz grupę: Wznawiany rezultat" });
  expect(within(restored).getByText("Bez Projektu")).toBeInTheDocument();
  expect(within(restored).getByText("Brak następnego Działania")).toBeInTheDocument();
});

function seedProjectCategories() {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.projectCategories = [{ id: "work", name: "Praca", color: "#60a5fa" }, { id: "learning", name: "Nauka", color: "#a78bfa" }];
  state.areas[0]!.categoryIds = ["work", "learning"];
  state.areas[1]!.categoryIds = ["learning"];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
}

it("filtruje i grupuje Projekty z bezpośredniego paska desktopowego", async () => {
  seedProjectCategories();
  const user = userEvent.setup();
  renderWorkspace("/projects");
  const filters = await screen.findByRole("button", { name: "Filtry projektów" });
  expect(screen.queryByLabelText("Więcej opcji widoku")).not.toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: "Otwórz projekt Projekt one" })).toHaveLength(2);
  expect(screen.getAllByRole("link", { name: /Otwórz projekt Projekt/ }).map(link => link.textContent))
    .toEqual(["Projekt one", "Projekt two", "Projekt one"]);
  for (const link of screen.getAllByRole("link", { name: "Otwórz projekt Projekt one" })) {
    const row = link.closest("li")!;
    expect(within(row).getByText("Bieżący krok")).toBeVisible();
    expect([...row.querySelectorAll(".project-row-metrics strong")].map(count => count.textContent))
      .toEqual(["2", "1", "2"]);
  }
  await user.click(filters);
  await user.selectOptions(screen.getByLabelText("Filtruj po kategorii"), "work");
  await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
  expect(screen.getAllByRole("link", { name: "Otwórz projekt Projekt one" })).toHaveLength(1);
  expect(screen.queryByRole("link", { name: "Otwórz projekt Projekt two" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Grupuj kategoriami" }));
  expect(screen.getByRole("button", { name: "Grupuj kategoriami" })).toHaveAttribute("aria-pressed", "false");
  await user.click(screen.getByRole("button", { name: "Usuń filtr kategorii: Praca" }));
  expect(screen.getAllByRole("link", { name: /Otwórz projekt Projekt/ })).toHaveLength(2);
  await user.click(screen.getByRole("link", { name: "Otwórz projekt Projekt one" }));
  expect(await screen.findByRole("heading", { name: "Projekt one", level: 1 })).toBeInTheDocument();
});

it("odświeża desktopowy filtr po usunięciu wybranej kategorii", async () => {
  seedProjectCategories();
  const user = userEvent.setup();
  renderWorkspace("/projects");
  await user.click(await screen.findByRole("button", { name: "Filtry projektów" }));
  await user.selectOptions(screen.getByLabelText("Filtruj po kategorii"), "work");
  await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
  await user.click(screen.getByRole("button", { name: "Zarządzaj kategoriami" }));
  const manager = await screen.findByRole("dialog", { name: "Kategorie projektów" });
  await user.click(within(manager).getByRole("button", { name: "Usuń kategorię Praca" }));
  await waitFor(() => expect(within(manager).queryByRole("button", { name: "Usuń kategorię Praca" })).not.toBeInTheDocument());
  await user.click(within(manager).getByRole("button", { name: "Zamknij" }));
  expect(screen.getByRole("button", { name: "Filtry projektów" })).toHaveAttribute("data-filtered", "false");
  expect(screen.getByTestId("address")).toHaveTextContent(/^\/projects$/);
  expect(screen.getByRole("link", { name: "Otwórz projekt Projekt two" })).toBeInTheDocument();
});

it("przywraca Projekt z desktopowego Archiwum", async () => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.areas[1]!.visibility = "archived";
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/projects");
  await user.click(await screen.findByRole("button", { name: "Archiwum" }));
  expect(screen.getByRole("heading", { name: "Projekt two" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Projekt one" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Przywróć Projekt" }));
  await user.click(screen.getByRole("button", { name: "Aktywne" }));
  expect(await screen.findByRole("link", { name: "Otwórz projekt Projekt two" })).toBeInTheDocument();
});

it("na mobile zachowuje opcje Projektów w dotychczasowym menu", async () => {
  setDesktop(false);
  const user = userEvent.setup();
  renderWorkspace("/projects");
  await user.click(await screen.findByLabelText("Więcej opcji widoku"));
  expect(screen.queryByRole("group", { name: "Widok Projektów" })).not.toBeInTheDocument();
  const options = screen.getByRole("menu", { name: "Opcje widoku projektów" });
  await user.click(within(options).getByRole("menuitemradio", { name: "Archiwum" }));
  expect(await screen.findByText("Brak projektów pasujących do tego widoku.")).toBeInTheDocument();
});

it.each([
  ["/knowledge?kind=note", "Podejrzyj Wiedzę: Notatka Projektu"],
  ["/actions?view=open", "Podejrzyj działanie: Bieżący krok"]
])("Wstecz zamyka podgląd i zachowuje adres %s", async (path, name) => {
  const user = userEvent.setup();
  renderWorkspace(path);
  const trigger = await screen.findByRole("button", { name });
  await user.click(trigger);
  expect(screen.getByTestId("address")).toHaveTextContent("preview=");
  await user.click(screen.getByRole("button", { name: "Historia wstecz" }));
  await waitFor(() => expect(screen.getByTestId("address").textContent).toBe(path));
  expect(trigger).toHaveFocus();
});

it("łączy filtr szablonu z kategorią i proponuje wybrany szablon w nowym projekcie", async () => {
  seedProjectCategories();
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.areas[0]!.preset = "study";
  state.areas[1]!.preset = "study";
  state.areas[1]!.projectTypeId = "course";
  state.projectTypes = [{ id: "course", name: "Kurs", description: "Własny plan nauki", preset: "study",
    defaultView: "knowledge", sectionOrder: ["knowledge", "goals", "actions", "overview"], primary: "decision", archived: false }];
  state.actions = [];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/projects?category=work&template=study");
  const filter = await screen.findByRole("button", { name: "Filtry projektów (2)" });
  expect(screen.getAllByRole("button", { name: "Dodaj Materiał w projekcie Projekt one" })).toHaveLength(1);
  await user.click(filter);
  await user.selectOptions(screen.getByLabelText("Filtruj po szablonie"), "course");
  await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
  expect(screen.getByText("Brak projektów pasujących do tego widoku.")).toBeVisible();
  await user.click(filter);
  await user.selectOptions(screen.getByLabelText("Filtruj po kategorii"), "learning");
  await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
  expect(screen.queryByRole("heading", { name: "Projekt one" })).toBeNull();
  expect(screen.getByRole("button", { name: "Dodaj Decyzję w projekcie Projekt two" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Dodaj nowy Projekt" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Nowy Projekt" }));
  expect(dialog.getByLabelText("Szablon projektu")).toHaveValue("course");
  expect(dialog.getByText("Własny plan nauki")).toBeVisible();
});

it("zachowuje skrót archiwalnego szablonu tylko w aktywnym projekcie i nie przypisuje go ponownie", async () => {
  const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
  state.projectTypes = [{ id: "shelf", name: "Półka", description: "", preset: "reading", archived: true,
    defaultView: "knowledge", sectionOrder: ["knowledge", "goals", "overview", "actions"], primary: "book" }];
  state.areas = state.areas.map(area => ({ ...area, preset: "reading", projectTypeId: "shelf" }));
  state.areas[0]!.visibility = "archived";
  state.actions = [];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderWorkspace("/projects?template=shelf");
  await user.click(await screen.findByRole("button", { name: "Dodaj książkę w projekcie Projekt two" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Dodaj do Biblioteki" }));
  expect(dialog.getByRole("button", { name: "Dodaj książkę" })).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await user.click(screen.getByRole("button", { name: "Archiwum" }));
  expect(screen.getByRole("heading", { name: "Projekt one" })).toBeVisible();
  expect(screen.queryByRole("button", { name: /Dodaj książkę/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Dodaj nowy Projekt" }));
  const form = within(await screen.findByRole("dialog", { name: "Nowy Projekt" }));
  expect(form.getByLabelText("Szablon projektu")).toHaveValue("standard");
});

it("odrzuca zmiany filtrów po Escape i czyści je bez opuszczania archiwum", async () => {
  seedProjectCategories();
  const user = userEvent.setup();
  renderWorkspace("/projects?view=archived&category=learning&template=study");
  const trigger = await screen.findByRole("button", { name: "Filtry projektów (2)" });
  expect(trigger.closest(".projects-index-toolbar")).not.toBeNull();
  expect(trigger.textContent).toBe("2");
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "Wyczyść" }));
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  expect(screen.getByRole("button", { name: "Usuń filtr kategorii: Nauka" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Usuń filtr szablonu: Nauka" }));
  expect(trigger).toHaveFocus();
  expect(screen.getByTestId("address")).toHaveTextContent("/projects?view=archived&category=learning");
  await user.click(trigger);
  expect(screen.getByLabelText("Filtruj po szablonie")).toHaveValue("");
  expect(screen.getByLabelText("Filtruj po kategorii")).toHaveValue("learning");
  await user.click(screen.getByRole("button", { name: "Wyczyść" }));
  await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
  expect(screen.getByTestId("address")).toHaveTextContent(/^\/projects\?view=archived$/);
  expect(trigger).toHaveAttribute("data-filtered", "false");
});
