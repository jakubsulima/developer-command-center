import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import DemoAuthProvider from "../auth/DemoAuthProvider";
import { emptyState } from "../data/empty";
import { demoState } from "../data/demo";
import * as localWorkspace from "../data/localWorkspaceRepository";
import type { ReviewRecord, WeeklyReviewSnapshot } from "../domain/types";
import { currentWorkspaceWeek, nextWorkspaceWeek } from "../domain/weeklyPlan";
import { App } from "./App";
import { StoreProvider } from "./store";

function renderApp(path = "/") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={queryClient}><DemoAuthProvider><StoreProvider><App /></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
}

function RouterTestControls() {
  const location = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="router-location">{location.pathname}{location.search}{location.hash}</output><button type="button" onClick={() => navigate(-1)}>Back test</button><button type="button" onClick={() => navigate(1)}>Forward test</button></>;
}

function renderAppWithRouterControls(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={queryClient}><DemoAuthProvider><StoreProvider><><App /><RouterTestControls /></></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
}

describe("regresje nowego modelu grup działań", () => {
  it("zapisuje i cofa wpis na Starcie bez zmiany strony", async () => {
    const user = userEvent.setup();
    renderAppWithRouterControls("/");
    await user.click(await screen.findByRole("button", { name: "Zapisz myśl lub link" }));
    const capture = within(await screen.findByRole("dialog", { name: "Szybki zapis" }));
    await user.type(capture.getByRole("textbox"), "Pomysł do cofnięcia");
    await user.click(capture.getByRole("button", { name: "Zapisz w Skrzynce" }));
    const notice = within((await screen.findByText("Zapisano w Skrzynce.")).closest("section")!);
    expect(notice.getByRole("button", { name: "Otwórz" })).toBeVisible();
    await user.click(notice.getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByText("Przywrócono stan sprzed zmiany.")).toBeVisible();
    expect(screen.getByTestId("router-location")).toHaveTextContent(/^\/$/);
  });

  it("oferuje dodanie materiału w menu działania bez pustego panelu", async () => {
    const user = userEvent.setup();
    renderApp("/goals/goal-budget");
    const more = await screen.findByRole("button", { name: "Więcej opcji: Spisać stałe koszty" });
    expect(screen.queryByRole("region", { name: "Wiedza Działania" })).toBeNull();
    await user.click(more);
    await user.click(await screen.findByRole("button", { name: "Dodaj materiał" }));
    const library = await screen.findByRole("dialog", { name: "Dodaj do Biblioteki" });
    expect(within(library).getByRole("radio", { name: /Materiał/ })).toBeChecked();
    expect(library).toHaveTextContent("Spisać stałe koszty");
  });

  it("łączy wiedzę z działaniem przez menu grupy", async () => {
    const user = userEvent.setup();
    renderApp("/goals/goal-budget");
    await user.click(await screen.findByRole("button", { name: "Więcej opcji: Spisać stałe koszty" }));
    await user.click(await screen.findByRole("button", { name: "Połącz wiedzę" }));
    const picker = await screen.findByRole("dialog", { name: "Połącz wiedzę" });
    await user.selectOptions(within(picker).getByRole("combobox"), "know-book");
    await user.click(within(picker).getByRole("button", { name: "Połącz" }));
    await waitFor(() => expect(picker).not.toBeInTheDocument());
    expect(await screen.findByRole("button", { name: "Wiedza · 1" })).toBeVisible();
  });

  it("pozwala połączyć istniejący materiał z pustą zakładką Wiedzy projektu", async () => {
    const user = userEvent.setup();
    renderApp("/projects/area-finanse?view=knowledge");
    await user.click(await screen.findByRole("button", { name: "Połącz istniejący wpis" }));
    const dialog = await screen.findByRole("dialog", { name: "Połącz istniejący wpis" });
    const [link] = await within(dialog).findAllByRole("button", { name: "Połącz" });
    await user.click(link);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.queryByText("Brak Wiedzy")).toBeNull();
    expect(screen.getByRole("button", { name: "Połącz istniejący wpis" })).toBeVisible();
  });

  it("przypisuje kilka kategorii, filtruje projekty i zachowuje projekt po usunięciu kategorii", async () => {
    const user = userEvent.setup();
    renderApp("/projects/fintrack-api");
    await screen.findByRole("heading", { name: "FinTrack API", level: 1 });
    await user.click(within(screen.getByRole("menu", { name: "Zarządzaj Projektem: FinTrack API" })).getByRole("menuitem", { name: "Ustawienia projektu" }));
    const edit = await screen.findByRole("dialog", { name: "Ustawienia projektu" });
    await user.click(within(edit).getByLabelText("Praca"));
    await user.click(within(edit).getByLabelText("AI"));
    await user.click(within(edit).getByRole("button", { name: "Zapisz Projekt" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(within(screen.getByRole("navigation", { name: "Główna nawigacja" })).getByRole("link", { name: "Projekty" }));
    await screen.findByRole("heading", { name: "Projekty", level: 1 });
    await user.click(screen.getByRole("button", { name: "Filtry projektów" }));
    await user.selectOptions(screen.getByLabelText("Filtruj po kategorii"), "category-ai");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(screen.getByRole("heading", { name: "FinTrack API" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Finanse" })).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Więcej opcji widoku"));
    await user.click(within(screen.getByRole("menu", { name: "Opcje widoku projektów" })).getByRole("menuitem", { name: "Zarządzaj kategoriami" }));
    const manager = screen.getByRole("dialog", { name: "Kategorie projektów" });
    await user.click(within(manager).getByRole("button", { name: "Usuń kategorię AI" }));
    await waitFor(() => expect(within(manager).queryByRole("button", { name: "Usuń kategorię AI" })).not.toBeInTheDocument());
    await user.click(within(manager).getByRole("button", { name: "Zamknij" }));
    expect(screen.getByRole("heading", { name: "FinTrack API" })).toBeInTheDocument();
  });

  it.each([
    ["/", "Start"], ["/routines", "Rutyny"], ["/goals", "Grupy działań"], ["/inbox", "Skrzynka"], ["/knowledge", "Wiedza"],
    ["/focus", "Start"], ["/projects", "Projekty"], ["/projects/fintrack-api", "FinTrack API"],
    ["/learning", "Grupy działań"], ["/actions?view=unknown", "Działania"], ["/review", "Podsumowanie tygodnia"], ["/nieznana-trasa", "Nie znaleziono strony"]
  ])("renderuje lub przekierowuje trasę %s", async (path, heading) => {
    renderApp(path);
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("kończy odczyt brakującego Działania w demo linkiem do jego listy", async () => {
    renderApp("/actions/brak-rekordu");
    expect(await screen.findByText("Działanie jest niedostępne")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Wróć do Działań" })).toHaveAttribute("href", "/actions");
  });

  it.each(["/review?tab=unexpected&keep=1", "/review?tab=suggestions&keep=1"])("otwiera Tydzień dla zakładki spoza aktualnego zestawu: %s", async (path) => {
    renderApp(path);
    expect(await screen.findByRole("tab", { name: "Tydzień" })).toHaveAttribute("aria-selected", "true");
  });

  it("adresuje zakładki, zachowuje query i odtwarza Back/Forward oraz fokus klawiatury", async () => {
    const user = userEvent.setup();
    renderAppWithRouterControls("/review?tab=summary&keep=1");
    expect(await screen.findByRole("tab", { name: "Tydzień" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Plan" }));
    expect(screen.getByTestId("router-location")).toHaveTextContent("/review?tab=plan&keep=1");
    expect(screen.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("button", { name: "Back test" }));
    expect(screen.getByRole("tab", { name: "Tydzień" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("button", { name: "Forward test" }));
    expect(screen.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");

    const planTab = screen.getByRole("tab", { name: "Plan" });
    planTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Historia" })).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Historia" }));
  });

  it("przekierowuje stary adres karty AI, zachowując pozostałe parametry i fragment", async () => {
    renderAppWithRouterControls("/review?tab=ai&keep=1#analiza");
    expect(await screen.findByRole("heading", { name: "Przegląd AI", level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId("router-location")).toHaveTextContent("/ai?keep=1#analiza");
  });

  it.each([
    ["/", "Start", "Dodaj nowe Działanie na Starcie", "Nowe Działanie"],
    ["/actions", "Działania", "Dodaj nowe Działanie", "Nowe Działanie"],
    ["/goals", "Grupy działań", "Dodaj nową grupę działań", "Nowa grupa działań"],
    ["/projects", "Projekty", "Dodaj nowy Projekt", "Nowy Projekt"],
    ["/routines", "Rutyny", "Dodaj nową Rutynę", "Nowa Rutyna"],
    ["/knowledge", "Wiedza", "Dodaj nowy element Wiedzy", "Dodaj notatkę"],
    ["/knowledge?section=inbox", "Skrzynka", "Dodaj do Skrzynki", "Szybki zapis"],
    ["/goals/fintrack-api", "FinTrack API", "Dodaj Działanie do grupy FinTrack API", "Nowe Działanie"],
    ["/projects/fintrack-api", "FinTrack API", "Dodaj Działanie", "Nowe Działanie"],
    ["/projects/fintrack-api?view=actions", "FinTrack API", "Dodaj Działanie", "Nowe Działanie"],
    ["/projects/fintrack-api?view=goals", "FinTrack API", "Dodaj w Projekcie FinTrack API", "Nowa grupa działań"],
    ["/projects/fintrack-api?view=knowledge", "FinTrack API", "Dodaj w Projekcie FinTrack API", "Dodaj do Biblioteki"]
  ])("mobilne Dodaj otwiera właściwy formularz: %s", async (path, heading, trigger, title) => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(max-width: 767px)", media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      const user = userEvent.setup();
      renderApp(path);
      await screen.findByRole("heading", { name: heading, level: 1 });
      await user.click(within(screen.getByRole("main")).getByRole("button", { name: trigger }));
      if (path === "/goals/fintrack-api") {
        expect(screen.getByLabelText("Nowe Działanie")).toHaveFocus();
        await user.click(screen.getByRole("button", { name: "Więcej szczegółów" }));
      }
      if (trigger === "Dodaj w Projekcie FinTrack API") {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        await user.click(screen.getByRole("menuitem", { name: path.includes("view=goals") ? "Grupa działań" : "Notatka" }));
      }
      const dialog = await screen.findByRole("dialog", { name: title });
      if (path.includes("/projects/fintrack-api")) expect(dialog).toHaveTextContent("Projekt: FinTrack API");
      await user.keyboard("{Control>}j{/Control}");
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it("pokazuje Projekty i Grupy działań jako osobne kierunki nawigacji i nie eksponuje Fokusów", async () => {
    renderApp();
    await screen.findByRole("heading", { name: "Start" });
    const navigation = screen.getByRole("navigation", { name: "Główna nawigacja" });
    for (const label of ["Start", "Projekty", "Rutyny", "Grupy działań", "Wiedza", "Podsumowanie"]) expect(within(navigation).getByRole("link", { name: new RegExp(label) })).toBeInTheDocument();
    expect(within(navigation).getByRole("link", { name: /^Skrzynka/ })).toHaveAttribute("href", "/inbox");
    expect(within(navigation).queryByRole("link", { name: /nauka|fokus/i })).not.toBeInTheDocument();
  });

  it("udostępnia komplet głównych sekcji z mobilnej nawigacji", async () => {
    const user = userEvent.setup();
    renderApp("/goals/fintrack-api");
    await screen.findByRole("heading", { name: "FinTrack API" });
    const mobileNavigation = screen.getByRole("navigation", { name: "Nawigacja mobilna" });
    expect(within(mobileNavigation).getByRole("link", { name: /Start/ })).toBeInTheDocument();
    expect(within(mobileNavigation).getByRole("link", { name: /Projekty/ })).toBeInTheDocument();
    expect(within(mobileNavigation).getByRole("link", { name: /Działania/ })).toBeInTheDocument();
    expect(within(mobileNavigation).getByRole("link", { name: "Wiedza" })).toHaveAttribute("href", "/knowledge");
    expect(within(mobileNavigation).getByRole("button", { name: "Otwórz menu Więcej" })).toHaveAttribute("aria-current", "page");
    await user.click(within(mobileNavigation).getByRole("button", { name: "Otwórz menu Więcej" }));
    const more = screen.getByRole("dialog", { name: "Więcej" });
    for (const label of ["Grupy działań", "Przegląd AI", "Rutyny", "Podsumowanie", "Ustawienia"]) expect(within(more).getByRole("link", { name: new RegExp(label) })).toBeInTheDocument();
    expect(within(more).getByRole("link", { name: /^Skrzynka/ })).not.toHaveAccessibleName(/rutyn/i);
    expect(within(more).getByRole("link", { name: /^Skrzynka/ })).toHaveAttribute("href", "/inbox");
    expect(within(more).queryByRole("button", { name: /Wyszukaj/ })).toBeNull();
    await user.click(within(screen.getByRole("dialog", { name: "Więcej" })).getByRole("button", { name: "Dodaj" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("przenosi dawny adres Skrzynki do osobnej sekcji w menu mobilnym", async () => {
    const user = userEvent.setup();
    renderApp("/knowledge?section=inbox");
    await screen.findByRole("button", {name:"Widoki Skrzynki · Do uporządkowania"});
    const trigger = screen.getByRole("button", {name:"Otwórz menu Więcej"});
    expect(trigger).toHaveAttribute("aria-current","page");
    await user.click(trigger);
    const more = within(screen.getByRole("dialog", { name: "Więcej" }));
    expect(more.getByRole("link", { name: /^Skrzynka/ })).toHaveAttribute("aria-current", "page");
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    const nav = screen.getByRole("navigation", {name:"Nawigacja mobilna"});
    await user.click(within(nav).getByRole("link", {name:"Wiedza"}));
    expect(await screen.findByRole("heading",{name:"Wiedza",level:1})).toBeVisible();
  });

  it("otwiera działające menu profilu i zamyka je klawiszem Escape", async () => {
    const user = userEvent.setup();
    renderApp();
    const trigger = await screen.findByRole("button", { name: "Otwórz menu profilu" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu", { name: "Opcje profilu" });
    expect(within(menu).getByRole("menuitem", { name: "Eksportuj dane" })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Przywróć dane demo" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "Opcje profilu" })).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("otwiera instrukcję iPhone po wejściu bezpośrednim linkiem ze skrótu", async () => {
    const user = userEvent.setup();
    renderApp("/settings#quick-capture");
    const heading = await screen.findByRole("heading", { name: "Szybki zapis na iPhonie" });
    expect(heading.closest("details")).toHaveAttribute("open");
    expect(screen.getByRole("link", { name: "Otwórz szybki zapis" })).toHaveAttribute("href", "/capture");
    await user.click(screen.getByText("Szybki zapis", { exact: true, selector: "strong" }));
    expect(heading.closest("details")).not.toHaveAttribute("open");
  });

  it("zapisuje ustawienia Przeglądu AI jawnie i zachowuje je w eksporcie demo", async () => {
    const user = userEvent.setup();
    renderApp("/settings");
    await screen.findByRole("heading", { name: "Ustawienia" });
    await user.click(within(screen.getByRole("main")).getByText("Przegląd AI", { exact: true }));
    expect(screen.getByLabelText("Zakres danych analizowanych przez AI")).toHaveValue("28");
    expect(screen.getByLabelText("Maksymalny czas ponownego użycia wyniku")).toHaveValue("72");
    await user.selectOptions(screen.getByLabelText("Zakres danych analizowanych przez AI"), "7");
    await user.selectOptions(screen.getByLabelText("Maksymalny czas ponownego użycia wyniku"), "24");
    await user.click(screen.getByRole("button", { name: "Zapisz ustawienia" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Ustawienia zostały zapisane.");
    await waitFor(() => expect(localStorage.getItem("command-center-local-workspace-v2")).toContain('"aiReviewSettings":{"windowDays":7,"cacheHours":24}'));
  });

  it("prowadzi tworzenie przez przycisk przy tytule i oddziela je od centrum profilu", async () => {
    const user = userEvent.setup();
    renderApp();

    await screen.findByRole("heading", { name: "Start" });
    expect(screen.queryByRole("button", { name: "Otwórz szybkie akcje" })).not.toBeInTheDocument();
    await user.click(await within(screen.getByRole("main")).findByRole("button", { name: "Dodaj nowe Działanie na Starcie" }));
    const createCenter = screen.getByRole("dialog");
    const quickAdd = createCenter.querySelector(".quick-add");
    expect(quickAdd).not.toHaveClass("mobile-chooser");
    await user.click(within(createCenter).getByText("Zmień", { exact: true }));
    for (const mode of ["Działanie", "Grupa działań", "Do Skrzynki"]) expect(within(createCenter).getByRole("button", { name: mode })).toBeInTheDocument();
    await user.click(within(createCenter).getByLabelText("Co chcesz zrobić?"));
    expect(within(createCenter).getByLabelText("Co chcesz zrobić?")).toHaveFocus();
    expect(within(createCenter).queryByRole("button", { name: "Inbox" })).not.toBeInTheDocument();
    expect(within(createCenter).getByRole("button", { name: "Rutyna" })).toBeInTheDocument();
    await user.click(within(createCenter).getByText("Projekt, grupa i przypięcie"));
    const dateChoices = within(createCenter).getByRole("radiogroup", { name: "Kiedy?" });
    await user.click(within(dateChoices).getByRole("radio", { name: "Dzisiaj" }));
    expect(within(dateChoices).getByRole("radio", { name: "Dzisiaj" })).toBeChecked();
    await user.click(within(createCenter).getByRole("button", { name: "Zamknij okno" }));

    await user.click(screen.getByRole("button", { name: "Otwórz menu Więcej" }));
    const profileCenter = screen.getByRole("dialog", { name: "Więcej" });
    expect(within(profileCenter).getByText("Jakub Kowalski")).toBeInTheDocument();
    expect(within(profileCenter).getByRole("button", { name: /Eksport danych/ })).toBeInTheDocument();
    expect(within(profileCenter).getByRole("link", { name: /Podsumowanie/ })).toHaveAttribute("href", "/review");
    expect(within(profileCenter).queryByText("Działanie cykliczne")).not.toBeInTheDocument();
  });

  it("pozwala przypiąć krok przy trzech Rutynach i przy niepustym planie", async () => {
    const user = userEvent.setup();
    const state = structuredClone(emptyState);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: state.workspaceTimezone }).format(new Date());
    state.actions = Array.from({ length: 5 }, (_, i) => ({
      id: "step" + i, title: "Krok " + i, version: 1, position: i, status: "ready", isNext: false,
      pinnedToToday: false, detail: "", checklist: [], recurringTemplateId: i < 3 ? "series" + i : undefined,
      scheduledFor: i < 3 ? today : undefined
    }));
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp();
    await user.click(await screen.findByText("Rutyny · 3"));
    await user.click(screen.getByRole("button", { name: "Przypnij istniejące" }));
    const picker = screen.getByLabelText("Wybierz istniejące Działanie");
    expect(within(picker).getAllByRole("button")).toHaveLength(2);
    await user.click(within(picker).getByRole("button", { name: /Krok 3/ }));
    expect(await screen.findByRole("link", { name: "Krok 3" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Przypnij istniejące" }));
    expect(within(screen.getByLabelText("Wybierz istniejące Działanie")).queryByRole("button", { name: /Krok 3/ })).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(screen.getByText("Cofnij"));
    expect(within(screen.getByRole("region", { name: "Na dziś" })).queryByRole("link", { name: "Krok 3" })).toBeNull();
  });

  it("pokazuje Na dziś i odkrywa wskazówki dopiero na żądanie", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    state.goals = [
      ...state.goals,
      ...Array.from({ length: 3 }, (_, index) => ({
        ...state.goals[0]!,
        id: `goal-extra-${index + 1}`,
        title: `Grupa działań bez następnego ${index + 1}`,
        createdAt: `2026-08-${String(2 + index).padStart(2, "0")}T08:00:00.000Z`
      }))
    ];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp();

    const today = await screen.findByRole("region", { name: "Na dziś" });
    const selected = within(today).getByText("Najważniejsze teraz").closest("li")!;
    expect(within(selected).getByText("Spisać stałe koszty")).toBeVisible();
    expect(within(selected).queryByText("To Działanie zostało przez Ciebie przypięte na dziś.")).toBeNull();
    const help = within(screen.getByRole("main")).getByText("Plan i podpowiedzi");
    expect(help.closest("details")).not.toHaveAttribute("open");
    await user.click(help);
    const guidance = screen.getByRole("region", { name: "Kierunek od AI" });
    expect(within(today).getByText("Najważniejsze teraz").closest("li")).toBe(selected);
    expect(Boolean(today.compareDocumentPosition(guidance) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

  });

  it("pokazuje ogólne Rutyny niezależnie od planu dnia i otwiera ich ustawienia", async () => {
    const user = userEvent.setup();
    renderApp("/routines");
    expect(await screen.findByRole("heading", { name: "Rutyny" })).toBeInTheDocument();
    const routine = screen.getByRole("heading", { name: "Przegląd budżetu" }).closest("section") as HTMLElement;
    expect(within(routine).getByText("Co tydzień · Wt")).toBeInTheDocument();
    expect(within(routine).getByRole("link", { name: "Zbudować spokojny budżet domowy" })).toBeInTheDocument();
    expect(within(routine).getByText("Najbliższy termin")).toBeInTheDocument();
    await user.click(within(routine).getByText("Szczegóły"));
    expect(within(routine).getByText("Po przerwie")).toBeVisible();
    await user.click(within(routine).getByRole("button", { name: "Wstrzymaj: Przegląd budżetu" }));
    expect(await within(routine).findByRole("button", { name: "Wznów: Przegląd budżetu" })).toBeVisible();
    expect(within(routine).getByText("Wstrzymana")).toBeVisible();
    expect(within(routine).queryByText("Najbliższy termin")).not.toBeInTheDocument();
    await user.click(within(routine).getByRole("button", { name: "Wznów: Przegląd budżetu" }));
    expect(await within(routine).findByRole("button", { name: "Wstrzymaj: Przegląd budżetu" })).toBeVisible();
    await user.click(within(routine).getByRole("link", { name: "Edytuj ustawienia rutyny: Przegląd budżetu" }));
    expect(await screen.findByRole("dialog", { name: "Edytuj Rutynę" })).toBeInTheDocument();
  });

  it("wyszukuje Grupa działań, otwiera wynik i obsługuje Escape", async () => {
    const user = userEvent.setup();
    renderApp();
    const search = await screen.findByRole("combobox", { name: "Szukaj w projektach, grupach, działaniach, bibliotece i skrzynce" });
    await user.type(search, "Portfolio");
    expect((await screen.findAllByRole("option", { name: /Portfolio v2/ }))[0]).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(search).toHaveValue("Portfolio");
    expect(search).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    await user.click((await screen.findAllByRole("option", { name: /Portfolio v2/ }))[0]!);
    expect(await screen.findByRole("heading", { name: "Portfolio v2" })).toBeInTheDocument();
  });

  it("otwiera wyszukiwanie mobilne z menu Więcej i zamyka je po nawigacji", async () => {
    const user = userEvent.setup();
    sessionStorage.removeItem("command-global-search");
    renderApp("/knowledge");
    const openSearch = async () => {
      await user.click(await screen.findByRole("button", { name: "Otwórz menu Więcej" }));
      await user.click(within(screen.getByRole("dialog", { name: "Więcej" })).getByRole("button", { name: /^Wyszukaj/ }));
      return screen.findByRole("dialog", { name: "Wyszukiwanie globalne" });
    };
    let dialog = await openSearch();
    let search = within(dialog).getByRole("combobox", { name: "Szukaj w projektach, grupach, działaniach, bibliotece i skrzynce" });
    await waitFor(() => expect(search).toHaveFocus());
    expect(within(dialog).queryByRole("listbox", { name: "Wyniki wyszukiwania" })).not.toBeInTheDocument();
    await user.type(search, "x");
    expect(within(dialog).getByRole("status")).toHaveTextContent("Wpisz co najmniej 2 znaki");
    await user.keyboard("{Escape}");
    expect(search).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Wyszukiwanie globalne" })).not.toBeInTheDocument());

    dialog = await openSearch();
    search = within(dialog).getByRole("combobox", { name: "Szukaj w projektach, grupach, działaniach, bibliotece i skrzynce" });
    await waitFor(() => expect(search).toHaveFocus());
    await user.clear(search);
    await user.type(search, "Portfolio");
    expect(await within(dialog).findByRole("listbox", { name: "Wyniki wyszukiwania" })).toBeInTheDocument();
    const goalResult = (await within(dialog).findAllByRole("option")).find((option) => within(option).queryByText("Portfolio v2"));
    expect(goalResult).toBeDefined();
    await user.click(goalResult!);
    expect(await screen.findByRole("heading", { name: "Portfolio v2" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Wyszukiwanie globalne" })).not.toBeInTheDocument();
  });

  it("rozwija wyszukiwanie w nagłówku głównej zakładki i przywraca fokus po zamknięciu", async () => {
    const user = userEvent.setup();
    sessionStorage.removeItem("command-global-search");
    renderApp("/projects");
    const trigger = await screen.findByRole("button", { name: "Otwórz wyszukiwanie" });
    await user.click(trigger);
    const panel = screen.getByRole("search", { name: "Wyszukiwanie globalne" });
    const input = within(panel).getByRole("combobox");
    expect(input).toHaveFocus();
    expect(trigger).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(panel).not.toBeInTheDocument();
    const restoredTrigger = screen.getByRole("button", { name: "Otwórz wyszukiwanie" });
    await waitFor(() => expect(restoredTrigger).toHaveFocus());

    await user.click(restoredTrigger);
    const expanded = screen.getByRole("search", { name: "Wyszukiwanie globalne" });
    await user.type(within(expanded).getByRole("combobox"), "Portfolio");
    await user.click(await within(expanded).findByRole("option", { name: /^Portfolio v2 — Grupy działań$/ }));
    expect(await screen.findByRole("heading", { name: "Portfolio v2", level: 1 })).toBeInTheDocument();
    expect(expanded).not.toBeInTheDocument();
  });

  it("wykonuje intencyjne triage Inboxu do Wiedzy i zachowuje źródło", async () => {
    const user = userEvent.setup();
    renderApp("/knowledge?section=inbox");
    const source = await screen.findByText("postgresql.org › erd.html");
    const item = source.closest("li") as HTMLElement;
    await user.click(within(item).getByRole("link", { name: "https://www.postgresql.org/docs/current/erd.html" }));
    const decision = screen.getByRole("dialog", { name: "Co chcesz z tym zrobić?" });
    await user.click(within(decision).getByText("Zapisz materiał").closest("button")!);
    await user.clear(screen.getByLabelText("Nazwa materiału"));
    await user.type(screen.getByLabelText("Nazwa materiału"), "Dokumentacja PostgreSQL ERD");
    const knowledgeDialog = screen.getByRole("dialog", { name: "Zapisz w Bibliotece" });
    await user.click(within(knowledgeDialog).getByRole("button", { name: "Zapisz materiał" }));
    const receipt = await screen.findByRole("button", {name:"Otwórz"});
    expect(receipt.closest('[role="status"]')).toHaveTextContent("Zapisano");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(within(screen.getByRole("navigation", { name: "Nawigacja mobilna" })).getByRole("link", { name: "Wiedza" }));
    await user.click(await screen.findByRole("tab", { name: "Materiały" }));
    expect(await screen.findByText("Dokumentacja PostgreSQL ERD")).toBeInTheDocument();
    expect(screen.getByText(/Źródło: Skrzynka/)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Dokumentacja PostgreSQL ERD" }));
    expect(await screen.findByRole("link", { name: "Otwórz źródło" })).toBeVisible();
    const details = screen.getByText("Szczegóły", { selector: "summary" });
    expect(details.parentElement).not.toHaveAttribute("open");
    await user.click(details);
    expect(await screen.findByRole("heading", { name: "Pochodzenie" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /https:\/\/www\.postgresql\.org\/docs\/current\/erd\.html.*Otwórz przechwycenie/ })).toBeInTheDocument();
  });

  it("używa górnego wyszukiwania dla zapisanej frazy Biblioteki", async () => {
    renderApp("/knowledge?q=nieistniejący-obiekt");
    expect(await screen.findByRole("combobox", { name: "Szukaj w wiedzy" })).toHaveValue("nieistniejący-obiekt");
    expect(within(screen.getByRole("main")).queryByRole("combobox", { name: "Szukaj w wiedzy" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Brak pasujących wpisów" })).toBeInTheDocument();
  });

  it("na telefonie wyszukuje przez nagłówek w bieżącym Archiwum i zachowuje rodzaj", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(max-width: 767px)", media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      renderApp("/knowledge?visibility=archived&kind=note");
      const panel = await screen.findByRole("search", { name: "Szukaj w Archiwum" });
      const search = within(panel).getByRole("combobox");
      expect(screen.getAllByRole("combobox")).toHaveLength(1);
      expect(search).not.toHaveFocus();
      await user.keyboard("{Control>}k{/Control}");
      expect(search).toHaveFocus();
      await user.type(search, "archiwalna fraza{Enter}");
      expect(search).not.toHaveFocus();
      expect(await screen.findByRole("button", { name: "Usuń frazę: archiwalna fraza" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Filtry wiedzy, aktywne: 1" })).toBeVisible();
      expect(screen.getByRole("tab", { name: "Notatki", selected: true })).toBeVisible();
      expect(screen.queryByRole("link", { name: "Szukaj w Archiwum" })).not.toBeInTheDocument();
      expect(search).toHaveValue("archiwalna fraza");
    } finally { vi.unstubAllGlobals(); }
  });

  it("otwiera mobilny arkusz filtrów grup działań i ujawnia ich stan programowo", async () => {
    const user = userEvent.setup();
    renderApp("/goals");
    await user.click(await screen.findByRole("button", { name: "Filtry grup działań" }));
    const dialog = screen.getByRole("dialog", { name: "Filtry grup działań" });
    expect(within(dialog).getByRole("button", { name: "Aktywne" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(dialog).getByRole("button", { name: "Wstrzymane" }));
    expect(dialog).toHaveAccessibleName("Filtry grup działań");
    expect(within(dialog).getByRole("button", { name: "Wstrzymane" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(dialog).getByRole("button", { name: /^Pokaż/ }));
    expect(screen.queryByRole("dialog", { name: "Filtry grup działań" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filtry grup działań (1)" })).toBeInTheDocument();
  });

  it("zachowuje archiwum po wyczyszczeniu filtrów grup i pozwala wrócić do aktywnych", async () => {
    const user = userEvent.setup();
    renderAppWithRouterControls("/goals?status=archived&groupType=task");
    const empty = await screen.findByText("Brak grup spełniających filtry");
    await user.click(within(empty.parentElement!).getByRole("button", { name: "Wyczyść filtry" }));
    expect(screen.getByTestId("router-location")).toHaveTextContent("/goals?status=archived");
    expect(screen.getByText("Archiwum grup jest puste")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Pokaż aktywne grupy" }));
    expect(screen.getAllByRole("link", { name: /^Otwórz grupę:/ })).toHaveLength(5);
  });

  it("anuluje filtry grup i rozróżnia brak wyników od pustej przestrzeni", async () => {
    const user = userEvent.setup();
    renderAppWithRouterControls("/goals?other=keep");
    const trigger = await screen.findByRole("button", { name: "Filtry grup działań" });
    await user.click(trigger);
    await user.selectOptions(within(screen.getByRole("dialog")).getByLabelText("Typ grupy"), "category");
    await user.keyboard("{Escape}");
    expect(screen.getByTestId("router-location")).toHaveTextContent("/goals?other=keep");
    await user.click(trigger);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText("Typ grupy")).toHaveValue("");
    await user.selectOptions(dialog.getByLabelText("Typ grupy"), "category");
    await user.click(dialog.getByRole("button", { name: "Pokaż wyniki" }));
    const empty = screen.getByText("Brak grup spełniających filtry").parentElement!;
    await user.click(within(empty).getByRole("button", { name: "Wyczyść filtry" }));
    expect(screen.getByTestId("router-location")).toHaveTextContent("/goals?other=keep");
    expect(screen.getAllByRole("link", { name: /^Otwórz grupę:/ })).toHaveLength(5);
  });

  it("anuluje wyczyszczenie zatwierdzonego filtra Skrzynki", async () => {
    const user = userEvent.setup();
    renderApp("/inbox");
    await user.click(await screen.findByRole("button", { name: "Filtry Skrzynki" }));
    await user.selectOptions(screen.getByLabelText("Rodzaj treści"), "voice");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    await user.click(screen.getByRole("button", { name: /Filtry Skrzynki.*1/ }));
    await user.click(screen.getByRole("button", { name: "Wyczyść" }));
    await user.keyboard("{Escape}");
    expect(screen.getByText("Brak pasujących wpisów")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Filtry Skrzynki.*1/ }));
    expect(screen.getByLabelText("Rodzaj treści")).toHaveValue("voice");
  });

  it("pokazuje walidację nowej grupy przy konkretnych polach", async () => {
    const user = userEvent.setup();
    renderApp("/goals");
    await user.click(within(await screen.findByRole("main")).getByRole("button", { name: "Dodaj nową grupę działań" }));
    const dialog = await screen.findByRole("dialog", { name: "Nowa grupa działań" });
    await user.type(within(dialog).getByLabelText("Nazwa grupy"), "   ");
    fireEvent.submit(within(dialog).getByRole("button", { name: "Utwórz grupę" }).closest("form")!);
    expect(within(dialog).getByText("Podaj nazwę grupy.")).toBeInTheDocument();
    expect(within(dialog).queryByText("Opisz obserwowalny rezultat.")).not.toBeInTheDocument();
  });

  it("tworzy element Wiedzy z wieloma powiązanymi grupami", async () => {
    const user = userEvent.setup();
    renderApp("/knowledge");
    await screen.findByRole("heading", { name: "Wiedza" });
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "Dodaj nowy element Wiedzy" }));
    const dialog = await screen.findByRole("dialog", { name: "Dodaj notatkę" });
    await user.type(within(dialog).getByLabelText("Treść"), "Uzgodniony kierunek modelu danych.");
    await user.click(within(dialog).getByText("Szczegóły", { exact: true }));
    await user.type(within(dialog).getByLabelText("Tytuł opcjonalnie"), "Decyzja o modelu danych");
    const goals = within(dialog).getByRole("combobox", { name: "Powiązane Grupy działań" });
    await user.click(goals);
    await user.click(within(within(dialog).getByRole("listbox", { name: "Powiązane Grupy działań" })).getAllByRole("option")[0]!);
    await user.click(goals);
    await user.click(within(within(dialog).getByRole("listbox", { name: "Powiązane Grupy działań" })).getAllByRole("option")[0]!);
    expect(within(dialog).getAllByRole("button", { name: /Usuń powiązanie/ })).toHaveLength(2);
    await user.click(within(dialog).getByRole("button", { name: "Zapisz notatkę" }));
    const created = await screen.findByRole("link", { name: "Decyzja o modelu danych" });
    const stored = JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state;
    const itemId = created.getAttribute("href")!.split("/").at(-1);
    const relations = stored.knowledgeLinks.filter((link: { knowledgeItemId: string }) => link.knowledgeItemId === itemId);
    expect(relations).toHaveLength(2);
    expect(relations.every((link: { goalId?: string; areaId?: string }) => link.goalId && !link.areaId)).toBe(true);
  });

  it("edytuje treść i różnicę relacji Wiedzy w jednym zapisie", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    state.knowledgeLinks.push({ id: "test-budget", knowledgeItemId: "know-3", goalId: "goal-budget", meaning: "material", createdAt: "2026-08-01T08:00:00.000Z" });
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/knowledge/know-3");
    await screen.findByRole("heading", { name: "PostgreSQL: constraints and normalization" });
    await user.click(screen.getByRole("button", { name: "Edytuj" }));
    await user.click(screen.getByRole("button", { name: "Usuń powiązanie: Zbudować spokojny budżet domowy" }));
    const goals = screen.getByRole("combobox", { name: "Powiązane Grupy działań" });
    await user.click(goals);
    await user.click(within(screen.getByRole("listbox", { name: "Powiązane Grupy działań" })).getByRole("option", { name: "FinTrack API" }));
    await user.click(screen.getByRole("button", { name: "Zapisz zmiany" }));
    const summary = screen.getByText(/^Powiązania/, { selector: "summary" });
    await user.click(summary);
    const relations = summary.parentElement!;
    expect(await within(relations).findByRole("link", { name: "FinTrack API" })).toBeInTheDocument();
    expect(within(relations).queryByRole("link", { name: "Zbudować spokojny budżet domowy" })).not.toBeInTheDocument();
  });

  it("dołącza materiał do decyzji jako potwierdzenie", async () => {
    const user = userEvent.setup();
    renderApp("/knowledge/know-2");
    await screen.findByRole("heading", { name: "Typ danych dla kwot pieniężnych" });
    await user.click(screen.getByText("Dodaj potwierdzenie", { selector: "summary" }));
    await user.selectOptions(screen.getByLabelText("Materiał potwierdzający decyzję"), "know-3");
    await user.click(screen.getByRole("button", { name: "Dołącz" }));
    expect(await screen.findByRole("link", { name: "PostgreSQL: constraints and normalization" })).toBeInTheDocument();
  });

  it("łączy jeden element Wiedzy z wieloma Projektami i pokazuje transfer kontekstu", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    state.knowledgeLinks.push({ id: "test-budget", knowledgeItemId: "know-3", goalId: "goal-budget", meaning: "material", createdAt: "2026-08-01T08:00:00.000Z" });
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/knowledge/know-3");
    await screen.findByRole("heading", { name: "PostgreSQL: constraints and normalization" });
    const summary = screen.getByText(/^Powiązania/, { selector: "summary" });
    const panel = summary.parentElement!;
    expect(panel).not.toHaveAttribute("open");
    await user.click(summary);
    expect(within(panel).getByRole("link", { name: /Finanse/ })).toBeInTheDocument();
    await user.click(within(panel).getByText("Połącz wiedzę", { selector: "summary" }));
    await user.selectOptions(within(panel).getByLabelText("Połącz z kolejnym Projektem"), "portfolio-v2");
    await user.click(within(panel).getByRole("button", { name: "Połącz Projekt" }));
    expect(await within(panel).findByRole("link", { name: /Portfolio v2/ })).toBeInTheDocument();
    expect(within(panel).getByText("Łączy 2 Projekty")).toBeInTheDocument();
  });

  it("archiwizuje Wiedzę i pozwala cofnąć zmianę", async () => {
    const user = userEvent.setup();
    renderApp("/knowledge");
    const title = await screen.findByText("Wzorce modelowania transakcji");
    const item = title.closest("li") as HTMLElement;
    await user.click(within(item).getByRole("button", { name: "Więcej opcji: Wzorce modelowania transakcji" }));
    await user.click(within(screen.getByRole("dialog", { name: "Wiedza — więcej opcji" })).getByRole("button", { name: "Archiwizuj" }));
    const notice = await screen.findByText("„Wzorce modelowania transakcji” przeniesiono do Archiwum.");
    await user.click(within(notice.closest("section") as HTMLElement).getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByText("Wzorce modelowania transakcji")).toBeInTheDocument();
  });

  it("wymaga potwierdzenia przed przeniesieniem grupy do Kosza", async () => {
    const user = userEvent.setup();
    renderApp("/goals/fintrack-api");
    await screen.findByRole("heading", { name: "FinTrack API" });
    await user.click(screen.getByText("Opcje grupy"));
    await user.click(screen.getByRole("button", { name: "Przenieś do kosza" }));
    const dialog = screen.getByRole("alertdialog", { name: "Przenieść grupę do Kosza?" });
    expect(dialog).toHaveTextContent("Działania, kryteria, Wiedza i historia postępu pozostaną zachowane.");
    await user.click(within(dialog).getByRole("button", { name: "Anuluj" }));
    expect(screen.queryByRole("alertdialog", { name: "Przenieść grupę do Kosza?" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "FinTrack API" })).toBeInTheDocument();
  });

  it("historyczny zapis Fokusu jest wyłącznie do odczytu", async () => {
    renderApp("/history/focus/session-001");
    expect(await screen.findByRole("heading", { name: "Nie znaleziono historycznego wpisu" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /start|wznów|pauza|checkpoint/i })).not.toBeInTheDocument();
  });

  it("po błędzie pobrania historii pozwala ponowić odczyt tej samej sesji", async () => {
    const repository = localWorkspace.createLocalWorkspaceRepository();
    const factory = vi.spyOn(localWorkspace, "createLocalWorkspaceRepository").mockReturnValue(repository);
    const read = vi.spyOn(repository, "loadLegacyFocusSession")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ id: "session-001", projectId: "old", workItemId: "old-step", startedAt: "2026-06-01T10:00:00Z", scratchpad: "Notatka z sesji" });
    try {
      const user = userEvent.setup();
      renderApp("/history/focus/session-001");
      await screen.findByRole("heading", { name: "Nie udało się wczytać historii" });
      expect(screen.queryByText("Nie znaleziono historycznego wpisu")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
      expect(await screen.findByText("Notatka z sesji")).toBeInTheDocument();
      expect(read).toHaveBeenLastCalledWith("session-001");
    } finally {
      factory.mockRestore();
    }
  });

  it("otwiera szybki zapis skrótem bez utraty kontekstu", async () => {
    const user = userEvent.setup();
    renderApp("/goals/fintrack-api");
    await screen.findByRole("heading", { name: "FinTrack API" });
    await user.keyboard("{Control>}j{/Control}");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Szybki zapis" })).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Co chcesz zapamiętać lub zrobić?"), "Pomysł zapisany przy grupy");
    await user.click(within(dialog).getByRole("button", { name: "Zapisz w Skrzynce" }));
    expect(await screen.findByRole("heading", { name: "FinTrack API" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Zapisano w Skrzynce.");

  });

  it("rozpoznaje komendę /cel i tworzy Grupa działań z jednego pola", async () => {
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: "Start" });
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "Dodaj nowe Działanie na Starcie" }));
    const dialog = await screen.findByRole("dialog");
    const input = within(dialog).getByLabelText("Co chcesz zrobić?");
    await user.type(input, "/cel Uporządkować dokumentację");
    expect(within(dialog).getByRole("heading", { name: "Nowa grupa działań" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Nazwa grupy")).toHaveValue("Uporządkować dokumentację");
    await user.click(within(dialog).getByRole("button", { name: "Utwórz grupę" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Grupa utworzona.");
  });

  it("przechwytuje Wiedzę z tego samego szybkiego formularza do późniejszego przetworzenia", async () => {
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: "Start" });
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "Dodaj nowe Działanie na Starcie" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByText("Zmień", { exact: true }));
    await user.click(within(dialog).getByRole("button", { name: "Do Skrzynki" }));
    await user.type(within(dialog).getByLabelText("Co chcesz zapamiętać lub zrobić?"), "Wzorzec adaptera\nOddziela integrację od domeny.");
    await user.click(within(dialog).getByRole("button", { name: "Zapisz w Skrzynce" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Zapisano w Skrzynce.");
  });

  it("pokazuje kolejkę decyzji i zapis tygodnia tylko w kontekście Tygodnia i Planu", async () => {
    const user = userEvent.setup();
    renderApp("/review");
    expect(await screen.findByRole("heading", { name: "Podsumowanie tygodnia" })).toBeInTheDocument();
    expect(screen.getAllByText("Podsumowanie systemowe").length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: "Wymaga decyzji" })).toBeInTheDocument();
    await user.click(screen.getByText("Pozostałe sprawy"));
    expect(screen.getByRole("link", { name: /Zaległe działania/i })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Sugestie" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zapisz podsumowanie" })).toBeEnabled();
    await user.click(screen.getByText("Podgląd zapisu"));
    expect(screen.getByText(/Treść analizy AI nie jest dopisywana do historii zamknięć/)).toBeInTheDocument();

    expect(screen.queryByRole("tab", { name: "AI" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Historia" }));
    expect(screen.getByRole("heading", { name: "Historia tygodni" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Stan na teraz" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zapisz podsumowanie" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Tydzień" }));
    expect(screen.getByText("Stan przestrzeni na teraz")).toBeInTheDocument();
  });

  it("wybiera zapisany tydzień i jego konkretną rewizję z niezmienioną migawką", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const snapshot = (summary: string, note: string, metric: number, actionId: string): WeeklyReviewSnapshot => ({
      version: 1,
      period: { startDate: "2026-09-21", endDateExclusive: "2026-09-28", timeZone: "Europe/Warsaw" },
      metrics: { completedActions: metric, knowledgeAdded: 0, progressUpdates: 0 },
      summary,
      note,
      plan: { startDate: "2026-09-28", endDateExclusive: "2026-10-05", selectedGoals: [], includeStandalone: false, actions: [{ id: actionId, title: `Krok z rewizji ${metric}`, status: "ready", version: 1 }] }
    });
    const review = (id: string, revision: number, completedAt: string, summary: string, note: string, metric: number): ReviewRecord => ({
      id, type: "weekly", templateVersion: 2, answers: {}, summary, completedAt,
      periodStart: "2026-09-21", periodEndExclusive: "2026-09-28", workspaceTimezone: "Europe/Warsaw", revision,
      snapshot: snapshot(summary, note, metric, `action-${revision}`)
    });
    state.reviews = [
      review("review-1", 1, "2026-09-27T10:00:00.000Z", "Pierwsza rewizja", "Zachować pierwszy kierunek", 1),
      review("review-2", 2, "2026-09-27T11:00:00.000Z", "Druga rewizja", "Zmienić kolejność kroków", 2)
    ];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review?tab=history");
    await screen.findByRole("heading", { name: "Historia tygodni" });
    expect(await screen.findByText("Druga rewizja")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Wybierz tydzień historii" })).toHaveValue("2026-09-21/2026-09-28/Europe/Warsaw");
    expect(screen.getByRole("heading", { name: "Trendy tygodniowe" })).toBeInTheDocument();
    const trendRange = screen.getByRole("combobox", { name: "Zakres trendów tygodniowych" });
    await user.selectOptions(trendRange, "12");
    expect(screen.getAllByRole("row")).toHaveLength(13);
    await user.selectOptions(trendRange, "4");
    const revision = screen.getByRole("combobox", { name: "Wybierz rewizję podsumowania" });
    await user.selectOptions(revision, "review-1");
    expect(screen.getByText("Pierwsza rewizja")).toBeInTheDocument();
    expect(screen.getByText(/1 ukończonych Działań/)).toBeInTheDocument();
    expect(screen.getByText("Zachować pierwszy kierunek")).toBeInTheDocument();
    await user.click(screen.getByText("Zapisany Plan (1)"));
    expect(screen.getByText(/Krok z rewizji 1/)).toBeInTheDocument();
    const exportDisclosure = screen.getByText("Eksportuj tę rewizję do Markdown");
    await user.click(exportDisclosure);
    expect(screen.getByRole("checkbox", { name: "Dołącz zapisany Plan" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Dołącz prywatną decyzję" })).not.toBeChecked();
    expect(screen.getByText(/Analiza AI nie jest częścią migawki/)).toBeInTheDocument();
    await user.selectOptions(revision, "review-2");
    expect(screen.getByText("Druga rewizja")).toBeInTheDocument();
    expect(screen.getByText("Zmienić kolejność kroków")).toBeInTheDocument();
    await user.click(screen.getByText("Zapisany Plan (1)"));
    expect(screen.getByText(/Krok z rewizji 2 · bez terminu/)).toBeInTheDocument();
  });

  it.each([true, false])("przy jawnym ID rewizji nie podstawia nowszego zapisu (starsza rewizja istnieje: %s)", async (exists) => {
    const repository = localWorkspace.createLocalWorkspaceRepository();
    const factory = vi.spyOn(localWorkspace, "createLocalWorkspaceRepository").mockReturnValue(repository);
    const latest: ReviewRecord = {
      id: "latest", type: "weekly", templateVersion: 2, answers: {}, completedAt: "2026-09-27T12:00:00Z",
      periodStart: "2026-09-21", periodEndExclusive: "2026-09-28", revision: 2, summary: "Najnowsza migawka",
      snapshot: {
        version: 1, summary: "Najnowsza migawka", note: "",
        period: { startDate: "2026-09-21", endDateExclusive: "2026-09-28", timeZone: "Europe/Warsaw" },
        metrics: { completedActions: 2, knowledgeAdded: 0, progressUpdates: 0 },
        plan: { startDate: "2026-09-28", endDateExclusive: "2026-10-05", selectedGoals: [], actions: [], includeStandalone: false }
      }
    };
    const older = {
      ...latest, id: "older", revision: 1, summary: "Starsza migawka", completedAt: "2026-09-27T10:00:00Z",
      snapshot: { ...latest.snapshot!, summary: "Starsza migawka" }
    };
    const state = structuredClone(demoState);
    state.reviews = [latest];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const cursor = { id: latest.id, sortValue: latest.completedAt };
    const loadPage = repository.loadPage.bind(repository);
    let finishPage!: (page: { items: ReviewRecord[] }) => void;
    const nextPage = new Promise<{ items: ReviewRecord[] }>((resolve) => { finishPage = resolve; });
    const read = vi.spyOn(repository, "loadPage").mockImplementation(async (query) => {
      if (query.collection !== "reviews") return loadPage(query);
      return query.cursor ? nextPage : { items: [latest], nextCursor: cursor };
    });
    try {
      const user = userEvent.setup();
      renderApp("/review?tab=history&review=older");
      const panel = within(await screen.findByRole("tabpanel", { name: "Historia" }));
      await waitFor(() => expect(read).toHaveBeenCalledWith(expect.objectContaining({ collection: "reviews", cursor })));
      expect(panel.queryByText("Najnowsza migawka")).not.toBeInTheDocument();
      expect(panel.queryByText("Eksportuj tę rewizję do Markdown")).not.toBeInTheDocument();
      finishPage({ items: exists ? [older] : [] });
      if (exists) {
        expect(await panel.findByText("Starsza migawka")).toBeVisible();
        expect(panel.getByLabelText("Wybierz rewizję podsumowania")).toHaveValue("older");
        await user.click(panel.getByText("Eksportuj tę rewizję do Markdown"));
        const createUrl = vi.fn<(file: Blob) => string>().mockReturnValue("blob:test");
        const revokeUrl = vi.fn();
        vi.stubGlobal("URL", class extends URL {
          static createObjectURL = createUrl;
          static revokeObjectURL = revokeUrl;
        });
        let filename: string | undefined;
        const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
          filename = this.download;
        });
        try {
          await user.click(panel.getByRole("button", { name: "Pobierz Markdown" }));
          expect(filename).toBe("podsumowanie-tygodnia-2026-09-21-r1.md");
          const file = createUrl.mock.calls[0]![0];
          const markdown = await file.text();
          expect(markdown).toContain("Starsza migawka");
          expect(markdown).not.toContain("Najnowsza migawka");
          await waitFor(() => expect(revokeUrl).toHaveBeenCalled());
        } finally {
          download.mockRestore();
          vi.unstubAllGlobals();
        }
      } else {
        expect(await panel.findByText("Nie znaleziono wskazanej rewizji.")).toBeVisible();
        expect(panel.queryByText("Eksportuj tę rewizję do Markdown")).not.toBeInTheDocument();
      }
    } finally {
      finishPage({ items: [] });
      factory.mockRestore();
    }
  });

  it("zastępuje trzy zerowe liczniki informacją o pustym tygodniu", async () => {
    localStorage.setItem("command-center-state-v1", JSON.stringify(emptyState));
    renderApp("/review");
    expect(await screen.findByText(/W tym tygodniu nie ukończono/)).toBeVisible();
    expect(screen.queryByRole("group", { name: "Wyniki tego tygodnia" })).toBeNull();
  });

  it("otwiera szczegóły metryki z tym samym tygodniowym licznikiem i pokazuje brak planu uczciwie", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    state.actions[0] = { ...state.actions[0]!, status: "completed", completedAt: new Date().toISOString() };
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review");
    await screen.findByRole("heading", { name: "Podsumowanie tygodnia" });
    expect(screen.getByText("Brak planu na ten tydzień.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Otwórz plan tego tygodnia" })).toHaveAttribute("href", "/review?tab=plan&week=current");
    const completedMetric = screen.getByRole("button", { name: /^Ukończone działania: \d+$/ });
    const displayedCount = Number(completedMetric.getAttribute("aria-label")?.match(/\d+$/)?.[0]);
    await user.click(completedMetric);
    const activity = await screen.findByRole("region", { name: "Ukończone działania" });
    expect(activity).toHaveTextContent(`Wyświetlono ${displayedCount} z ${displayedCount} wpisów`);
    await user.click(within(activity).getByRole("button", { name: "Zamknij" }));
    expect(completedMetric).toHaveFocus();
    expect(completedMetric).toHaveAttribute("aria-expanded", "false");
    await user.click(screen.getByRole("button", { name: "Przejdź do zamknięcia tygodnia" }));
    expect(screen.getByRole("heading", { name: "Zamknięcie tygodnia" })).toHaveFocus();
  });

  it("zachowuje notatkę i wybór grup działań, gdy użytkownik przechodzi z Planu do zamknięcia", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const goal = state.goals.find((candidate) => candidate.status === "active" && candidate.visibility === "active");
    expect(goal).toBeDefined();
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review?tab=summary");
    await screen.findByRole("heading", { name: "Podsumowanie tygodnia" });
    const note = screen.getByLabelText(/Najważniejsza decyzja/);
    await user.type(note, "Najpierw zamknę najważniejszy krok.");
    await user.click(screen.getByRole("tab", { name: "Plan" }));
    await user.click(screen.getByRole("checkbox", { name: goal!.title }));
    await user.click(screen.getByRole("link", { name: "Wróć do podsumowania" }));
    expect(screen.getByLabelText(/Najważniejsza decyzja/)).toHaveValue("Najpierw zamknę najważniejszy krok.");
    await user.click(screen.getByText("Podgląd zapisu"));
    const preview = screen.getByRole("region", { name: "Zamknięcie tygodnia" });
    expect(preview).toHaveTextContent(goal!.title);
    expect(preview).toHaveTextContent("Najpierw zamknę najważniejszy krok.");
  });

  it("zachowuje decyzję w formularzu, gdy przygotowanie zapisu się nie uda", async () => {
    const user = userEvent.setup();
    renderApp("/review");
    const note = await screen.findByLabelText(/Najważniejsza decyzja/);
    await user.type(note, "Zachowaj tę decyzję.");
    const save = screen.getByRole("button", { name: "Zapisz podsumowanie" });
    const setItem = Storage.prototype.setItem;
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key.includes(":weekly-review-note:")) throw new Error("Zapis szkicu niedostępny");
      setItem.call(this, key, value);
    });

    try {
      await user.click(save);
      expect(screen.getByText("Nie udało się przygotować zapisu na tym urządzeniu. Spróbuj ponownie.")).toBeVisible();
      expect(note).toHaveValue("Zachowaj tę decyzję.");
      expect(save).toBeEnabled();
    } finally {
      storage.mockRestore();
    }

    await user.click(save);
    expect(await screen.findByText("Zapisano · rew. 1")).toBeVisible();
    expect(note).toHaveValue("");
  });

  it("układa krok na kolejny tydzień i zapisuje wybrana grupa w Podsumowaniu", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const goal = state.goals.find((candidate) => candidate.status === "active" && candidate.visibility === "active" && state.actions.some((action) => action.goalId === candidate.id && action.status === "ready"));
    const action = state.actions.find((candidate) => candidate.goalId === goal?.id && candidate.status === "ready");
    expect(goal).toBeDefined();
    expect(action).toBeDefined();
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review");
    await user.click(await screen.findByRole("tab", { name: "Plan" }));
    await screen.findByRole("heading", { name: "Rozłóż kroki na kolejny tydzień" });
    await user.click(screen.getByRole("checkbox", { name: goal!.title }));
    const day = screen.getByRole("combobox", { name: `Dzień dla Działania: ${action!.title}` });
    const nextDate = within(day).getAllByRole("option").find((option) => option.getAttribute("value")?.startsWith("20"))?.getAttribute("value");
    expect(nextDate).toBeTruthy();
    await user.selectOptions(day, nextDate!);
    await user.click(screen.getByRole("button", { name: "Zapisz terminy" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Zapisz terminy" })).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Zapisz podsumowanie" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Wróć do podsumowania" }));
    await user.click(screen.getByRole("button", { name: "Zapisz podsumowanie" }));
    await user.click(screen.getByRole("tab", { name: "Historia" }));
    expect(await screen.findByText(`Kierunek: ${goal!.title}`)).toBeInTheDocument();
  });

  it("zachowuje przygotowaną zmianę terminu po usunięciu grupy z priorytetów", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const goal = state.goals.find((candidate) => candidate.status === "active" && candidate.visibility === "active" && state.actions.some((action) => action.goalId === candidate.id && action.status === "ready" && !action.scheduledFor));
    const action = state.actions.find((candidate) => candidate.goalId === goal?.id && candidate.status === "ready" && !candidate.scheduledFor);
    expect(goal).toBeDefined();
    expect(action).toBeDefined();
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review?tab=plan");
    await screen.findByRole("heading", { name: "Rozłóż kroki na kolejny tydzień" });
    const goalCheckbox = screen.getByRole("checkbox", { name: goal!.title });
    await user.click(goalCheckbox);
    const day = screen.getByRole("combobox", { name: `Dzień dla Działania: ${action!.title}` });
    const nextDate = within(day).getAllByRole("option").find((option) => option.getAttribute("value")?.startsWith("20"))?.getAttribute("value");
    expect(nextDate).toBeTruthy();
    await user.selectOptions(day, nextDate!);
    await user.click(screen.getByRole("checkbox", { name: goal!.title }));
    expect(screen.getByText(new RegExp(action!.title))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zapisz terminy" })).toBeEnabled();
    await user.click(screen.getByRole("tab", { name: "Tydzień" }));
    expect(screen.getByRole("button", { name: "Zapisz podsumowanie" })).toBeDisabled();
    expect(screen.getByText("Aby zapisać podsumowanie, zapisz lub cofnij zmiany terminów w Planie.")).toBeVisible();
  });

  it("przeplanowuje otwarte Działanie w bieżącym tygodniu i zachowuje pierwotny Plan", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const now = new Date();
    const current = currentWorkspaceWeek(now, state.workspaceTimezone);
    const next = nextWorkspaceWeek(now, state.workspaceTimezone);
    const base = state.actions.find((action) => action.status === "ready")!;
    const action = { ...base, id: "current-planner-action", title: "Pierwotny krok tygodnia", scheduledFor: current.startDate };
    const nextAction = { ...base, id: "next-planner-action", title: "Krok następnego tygodnia", scheduledFor: next.startDate };
    const undated = { ...base, id: "undated-planner-action", title: "Dodatkowy krok bez terminu", scheduledFor: undefined };
    const closed = { ...base, id: "closed-planner-action", title: "Zamknięty krok tygodnia", status: "cancelled" as const, scheduledFor: current.startDate };
    const archived = { ...base, id: "archived-planner-action", title: "Archiwalny krok tygodnia", archivedAt: now.toISOString(), scheduledFor: current.startDate };
    const archivedDone = { ...archived, id: "archived-completed-plan-action", title: "Wykonany krok w Archiwum", status: "completed" as const, completedAt: now.toISOString() };
    state.actions.push(action, nextAction, undated, closed, archived, archivedDone);
    const originalReview: ReviewRecord = {
      id: "current-planner-baseline", type: "weekly", templateVersion: 3, answers: {}, summary: "Poprzedni tydzień",
      completedAt: now.toISOString(), workspaceTimezone: state.workspaceTimezone, revision: 1,
      snapshot: {
        version: 1,
        period: { startDate: "2026-01-05", endDateExclusive: current.startDate, timeZone: state.workspaceTimezone },
        metrics: { completedActions: 0, knowledgeAdded: 0, progressUpdates: 0 },
        summary: "Poprzedni tydzień", note: "",
        plan: { startDate: current.startDate, endDateExclusive: current.endDateExclusive, selectedGoals: [], includeStandalone: false, actions: [action, archived, { ...archivedDone, status: "ready" }] }
      }
    };
    state.reviews = [originalReview];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review?tab=plan");
    const nextDay = await screen.findByRole("combobox", { name: `Dzień dla Działania: ${nextAction.title}` });
    await user.selectOptions(nextDay, next.endDate);
    await user.click(screen.getByRole("button", { name: "Ten tydzień" }));
    expect(screen.queryByRole("button", { name: "Zapisz terminy" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: `Dzień dla Działania: ${closed.title}` })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: `Dzień dla Działania: ${archived.title}` })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: `Dzień dla Działania: ${undated.title}` })).not.toBeInTheDocument();
    const currentDay = screen.getByRole("combobox", { name: `Dzień dla Działania: ${action.title}` });
    expect(within(currentDay).getAllByRole("option").map((option) => (option as HTMLOptionElement).value)).toEqual(["keep", ...current.dates, "none"]);
    await user.selectOptions(currentDay, current.endDate);
    await user.click(screen.getByRole("button", { name: /^Bez terminu/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: `Dzień dla Działania: ${undated.title}` }), current.endDate);
    await user.click(screen.getByRole("button", { name: "Następny" }));
    expect(nextDay).toHaveValue(next.endDate);
    await user.click(screen.getByRole("button", { name: "Ten tydzień" }));
    await user.click(screen.getByRole("button", { name: "Zapisz terminy" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Zapisz terminy" })).not.toBeInTheDocument());
    const currentAgenda = screen.getByRole("region", { name: "Działania na ten tydzień" });
    const lastDay = within(within(currentAgenda).getByRole("navigation", { name: "Wybór dnia agendy" })).getAllByRole("button").at(-2)!;
    await user.click(lastDay);
    expect(within(currentAgenda).getByRole("link", { name: action.title })).toBeInTheDocument();
    expect(within(currentAgenda).getByRole("link", { name: undated.title })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Tydzień" }));
    expect(await screen.findByText("1 z 3")).toBeInTheDocument();
    await user.click(screen.getByText("Nierozstrzygnięte kroki (2)"));
    expect(screen.getByText(`termin zmieniono na ${current.endDate}`)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Zaplanuj kolejny tydzień" }));
    expect(screen.getByRole("button", { name: "Następny" })).toHaveAttribute("aria-pressed", "true");
    expect(nextDay).toHaveValue(next.endDate);
  });

  it("edytuje Działanie, zmienia stan grupy i wiąże materiał z Działaniem", async () => {
    const user = userEvent.setup();
    renderApp("/goals/fintrack-api");
    await screen.findByRole("heading", { name: "FinTrack API" });
    await user.click(screen.getByText("Opcje grupy"));
    await user.selectOptions(screen.getByLabelText("Stan grupy"), "paused");
    expect(screen.getByRole("option", { name: "Wstrzymany", selected: true })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Więcej opcji: Zaprojektuj encje i relacje dla transakcji" }));
    await user.click(within(screen.getByRole("dialog", { name: "Działanie — więcej opcji" })).getByRole("button", { name: "Edytuj" }));
    const edit = screen.getByRole("dialog", { name: "Edytuj Działanie" });
    await user.clear(within(edit).getByLabelText("Nazwa"));
    await user.type(within(edit).getByLabelText("Nazwa"), "Zaprojektuj model transakcji");
    await user.click(within(edit).getByRole("button", { name: "Zapisz zmiany" }));
    await user.click(await screen.findByRole("link", { name: "Zaprojektuj model transakcji" }));
    await screen.findByRole("heading", { name: "Zaprojektuj model transakcji", level: 1 });
    await user.click(await screen.findByRole("button", { name: "Zmień status: Do zrobienia — Zaprojektuj model transakcji" }));
    const statusDialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
    expect(within(statusDialog).getByText("Wymaga usunięcia przeszkody")).toBeInTheDocument();
    await user.click(within(statusDialog).getByRole("button", { name: /Zablokowane/ }));
    expect(within(statusDialog).getByLabelText("Co blokuje to Działanie?")).toBeInTheDocument();
    await user.click(within(statusDialog).getByRole("button", { name: "Zamknij okno" }));
    const actionKnowledge = await screen.findByRole("region", { name: "Wiedza Działania" });
    await user.click(within(actionKnowledge).getByText("Połącz wiedzę", { selector: "summary" }));
    await user.selectOptions(within(actionKnowledge).getByLabelText("Podepnij Wiedzę do Działania: Zaprojektuj model transakcji"), "know-3");
    await user.click(within(actionKnowledge).getByRole("button", { name: "Połącz" }));
    expect(await within(actionKnowledge).findByText("PostgreSQL: constraints and normalization")).toBeInTheDocument();
    expect(within(actionKnowledge).getByText("Materiały")).toBeVisible();
    const unlink = within(actionKnowledge).getByRole("button", { name: "Odłącz PostgreSQL: constraints and normalization od Działania" });
    unlink.focus();
    await user.keyboard("{Enter}");
    expect(within(actionKnowledge).queryByText("PostgreSQL: constraints and normalization")).not.toBeInTheDocument();
  });
});

it("nie pobiera bieżącej kolejki powrotów w Historii", async () => {
  const page = vi.spyOn(localWorkspace, "pageLocalKnowledge");
  try {
    renderApp("/review?tab=history");
    await screen.findByText(/Pierwsze zapisane podsumowanie/);
    expect(page).not.toHaveBeenCalled();
    expect(screen.queryByText(/Wiedza do powrotu/)).toBeNull();
  } finally { page.mockRestore(); }
});

it("pozwala zapisać tydzień mimo błędu kolejki powrotów", async () => {
  const page = vi.spyOn(localWorkspace, "pageLocalKnowledge").mockImplementation(() => { throw new Error("offline"); });
  try {
    renderApp("/review");
    await screen.findByText(/Nie udało się wczytać Wiedzy/);
    await userEvent.click(screen.getByRole("button", { name: "Zapisz podsumowanie" }));
    expect(await screen.findByText("Zapisano · rew. 1")).toBeVisible();
  } finally { page.mockRestore(); }
});

it("po zapisie notatki zachowuje listę, rozróżnia brak wyników i czyści filtry jednym kliknięciem", async () => {
  const user = userEvent.setup();
  renderApp("/inbox");
  const list = await screen.findByRole("list", {name: "Wpisy Skrzynki"});
  const [, next] = within(list).getAllByRole("link");
  await user.click(within(list).getAllByRole("link")[0]!);
  await user.click(screen.getByRole("button", {name: /Zapisz notatkę/}));
  await user.click(screen.getByRole("button", {name: "Zapisz notatkę"}));
  expect(await screen.findByText("Zapisano notatkę")).toBeVisible();
  await waitFor(() => expect(next).toHaveFocus());
  expect(screen.queryByRole("dialog")).toBeNull();
  await user.click(screen.getByRole("button", {name: "Filtry Skrzynki"}));
  await user.selectOptions(screen.getByLabelText("Rodzaj treści"), "voice");
  await user.click(screen.getByRole("button", {name: "Pokaż wyniki"}));
  expect(screen.getByText("Brak pasujących wpisów")).toBeVisible();
  expect(screen.queryByText("Zapisano notatkę")).toBeNull();
  expect(screen.queryByText("Zapisz do Skrzynki")).toBeNull();
  expect(screen.queryByRole("button", {name:"Uporządkuj wiele"})).toBeNull();
  await user.click(screen.getByRole("button", {name:"Wyczyść filtry"}));
  expect(within(screen.getByRole("list", {name: "Wpisy Skrzynki"})).getAllByRole("link")).toHaveLength(2);
});

it("w serii czeka na decyzję o przejściu do następnego wpisu", async () => {
  const user = userEvent.setup();
  renderApp("/inbox");
  await user.click(await screen.findByRole("button", {name: "Uporządkuj wiele"}));
  await user.click(screen.getByRole("menuitem", {name: "Przejrzyj 3 wpisy"}));
  await user.click(screen.getByRole("button", {name: /Zapisz notatkę/}));
  await user.click(screen.getByRole("button", {name: "Zapisz notatkę"}));
  const continuation = await screen.findByRole("dialog", {name: "Zapisano notatkę"});
  expect(within(continuation).getByRole("button", {name: "Zakończ"})).toBeVisible();
  expect(within(continuation).getByRole("link", {name: "Otwórz wynik"})).toHaveAttribute("href", expect.stringMatching(/^\/knowledge\//));
  await user.click(within(continuation).getByRole("button", {name: "Następny wpis (2)"}));
  const decision = await screen.findByRole("dialog", {name: "Co chcesz z tym zrobić?"});
  await user.click(within(decision).getByRole("button", {name: "Wybierz datę powrotu"}));
  const picker = await screen.findByRole("dialog", {name: "Wybierz datę powrotu"});
  await user.click(within(picker).getByLabelText(/Własna data/));
  await user.keyboard("{Escape}");
  expect(picker).not.toBeInTheDocument();
  const resumed = await screen.findByRole("dialog", {name: "Co chcesz z tym zrobić?"});
  await user.click(within(resumed).getByRole("button", {name: "Odłóż do jutra"}));
  const last = await screen.findByRole("button", {name: "Następny wpis (1)"});
  expect(last).toBeVisible();
  await user.click(screen.getByRole("button", {name: "Zakończ"}));
  expect(within(screen.getByRole("list", {name: "Wpisy Skrzynki"})).getAllByRole("link")).toHaveLength(1);
});

it("przenosi frazę z Wiedzy do wyszukiwania globalnego bez zmiany filtrów", async () => {
  const user = userEvent.setup();
  renderAppWithRouterControls("/knowledge?kind=note");
  const input = (await screen.findAllByRole("combobox", { name: "Szukaj w wiedzy" }))[0]!;
  await user.type(input, "Portfolio");
  await user.click(await screen.findByRole("button", { name: "Szukaj wszędzie" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Wyszukiwanie globalne" }));
  expect(dialog.getByRole("combobox")).toHaveValue("Portfolio");
  await user.click(dialog.getByRole("button", { name: "Zamknij okno" }));
  expect(screen.getByTestId("router-location")).toHaveTextContent("/knowledge?kind=note");
});
