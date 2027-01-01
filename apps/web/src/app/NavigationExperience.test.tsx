import * as localPages from "../data/localWorkspaceRepository";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import DemoAuthProvider from "../auth/DemoAuthProvider";
import { emptyState } from "../data/empty";
import type { AppState } from "../domain/types";
import { App } from "./App";
import { StoreProvider } from "./store";
import { StoreContext } from "./store-context";
import { useStore } from "./useStore";
import * as discovery from "../data/knowledgeDiscovery";

// Lazy route imports can exceed the default one-second query timeout on a cold run.
configure({ asyncUtilTimeout: 5000 });

function renderApp(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={queryClient}><DemoAuthProvider><StoreProvider><App /></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
}

function seedNavigationState() {
  const state = structuredClone(emptyState);
  state.areas = [{ id: "nav-project", name: "Projekt Nawigacji", description: "", visibility: "active", createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }];
  state.goals = [{ id: "nav-goal", title: "Grupa działań Nawigacji", outcome: "Gotowy kontekst", kind: "custom", status: "active", visibility: "active", priority: "normal", areaId: "nav-project", createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }];
  state.actions = [{ id: "nav-action", version: 1, title: "Wykonać krok", detail: "", goalId: "nav-goal", areaId: "nav-project", status: "ready", position: 0, isNext: true, pinnedToToday: false, checklist: [], createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }];
  state.knowledge = [{ id: "nav-knowledge", type: "note", title: "Wiedza Nawigacji", detail: "" }];
  state.knowledgeLinks = [{ id: "nav-link", knowledgeItemId: "nav-knowledge", actionId: "nav-action", meaning: "reference", createdAt: "2026-08-01T08:00:00.000Z" }];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
}

describe("spójna nawigacja kontekstowa", () => {
  it("zachowuje nierozwiązaną grupę i szkic po błędzie, a ponowienie wskazuje ten sam krok", async () => {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.actions[0]!.isNext = false;
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const calls = vi.fn().mockRejectedValueOnce(new Error("next_action_changed"));
    function FailOnce() {
      const store = useStore();
      return <StoreContext.Provider value={{ ...store, setNextAction: async (...args) => {
        await calls(...args);
        return store.setNextAction(...args);
      } }}><App /></StoreContext.Provider>;
    }
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/review"]}><QueryClientProvider client={new QueryClient()}><DemoAuthProvider><StoreProvider><FailOnce /></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
    const note = await screen.findByLabelText(/Najważniejsza decyzja/);
    await user.type(note, "Ważne");
    await user.click(screen.getByLabelText(/Wybierz krok dla grupy/));
    await user.click(screen.getByText("Ustaw jako następne"));
    const group = screen.getByText("Ustaw jako następne").closest(".weekly-decision")!;
    await user.click(await within(group as HTMLElement).findByText("Spróbuj ponownie"));
    await waitFor(() => expect(group).not.toBeInTheDocument());
    expect(calls.mock.calls).toEqual([["nav-goal", "nav-action", true], ["nav-goal", "nav-action", true]]);
    expect(note).toHaveValue("Ważne");
  });

  it.each(["late", "error"])("nie blokuje Startu podczas odczytu źródła (%s)", async mode => {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.knowledgeLinks = [];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    let finish!: (items: AppState["knowledge"]) => void;
    const slow = new Promise<AppState["knowledge"]>(resolve => { finish = resolve; });
    const read = vi.spyOn(discovery, "findKnowledgeSuggestions").mockImplementation(() =>
      mode === "late" ? slow : Promise.reject(new Error("test")));
    try {
      const user = userEvent.setup();
      renderApp("/");
      await user.click(await screen.findByRole("button", { name: "Ukończ: Wykonać krok" }));
      expect(read).toHaveBeenCalled();
      await screen.findByText("Działanie ukończone.");
      finish([{ id: "late", type: "resource", title: "Spóźniony", detail: "" }]);
      await slow;
      expect(screen.queryByText("Spóźniony")).toBeNull();
      expect(screen.queryByText("Najważniejsze teraz")).toBeNull();
    } finally { read.mockRestore(); }
  });

  it("zachowuje skupienie i checklistę po powrocie z Wiedzy", async () => {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.actions[0]!.checklist = [{ id: "check", title: "Test checklisty", completed: false }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp("/projects/nav-project?view=actions");
    await user.click(await screen.findByRole("link", { name: /Wykonać krok/ }));
    await user.click(await screen.findByLabelText("Więcej opcji Działania"));
    await user.click(screen.getByText("Skupienie"));
    expect(screen.queryByText("Połącz wiedzę")).toBeNull();
    await user.click(screen.getByLabelText("Test checklisty"));
    await user.click(screen.getByText("Wiedza Nawigacji"));
    await screen.findByRole("heading", { name: "Wiedza Nawigacji" });
    await user.click(screen.getByRole("link", { name: /Działanie: Wykonać krok/ }));
    await user.click(await screen.findByLabelText("Wyjdź ze skupienia"));
    await waitFor(() => expect(screen.getByText("Skupienie")).toHaveFocus());
    expect(screen.getByLabelText("Test checklisty")).toBeChecked();
    expect(screen.getByRole("button", { name: /Zmień status: Do zrobienia/ })).toBeVisible();
  });

  it("otwiera jedyny aktywny Materiał i po powrocie pokazuje go tylko w ostatniej pracy", async () => {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.knowledge = [{ id: "resource", type: "resource", title: "Testowy artykuł", detail: "Źródło" },
      { id: "hidden", type: "resource", title: "Ukryty", detail: "", archivedAt: "2026-10-10" }];
    state.knowledgeLinks = state.knowledge.map(item => ({ id: item.id, knowledgeItemId: item.id, areaId: "nav-project", meaning: "material", createdAt: "" }));
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp("/");
    await user.click(await screen.findByRole("link", { name: /Z tego projektu.*Testowy artykuł/ }));
    await screen.findByRole("heading", { name: "Testowy artykuł" });
    await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Start" }));
    await screen.findByText("Ostatnio otwierane");
    expect(screen.getAllByText("Testowy artykuł")).toHaveLength(1);
  });

  it("wyróżnia jedno bezpośrednie źródło i usuwa je po zmianie kroku", async () => {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.knowledge.push({ id: "other", type: "resource", title: "Nowy artykuł", detail: "", updatedAt: "2026-12-01" });
    state.knowledgeLinks.push({ id: "other-link", knowledgeItemId: "other", areaId: "nav-project", meaning: "material", createdAt: "" });
    state.actions.push({ ...state.actions[0]!, id: "second", title: "Drugi", isNext: false, pinnedToToday: true, areaId: undefined, goalId: undefined });
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp("/");
    await screen.findByText("Najważniejsze teraz");
    expect(document.querySelector(".start-source")).toBeNull();
    await user.click(screen.getByText("Najważniejsze teraz").closest("li")!.querySelector("button")!);
    const link = await screen.findByRole("link", { name: /Do tego Działania.*Wiedza Nawigacji/ });
    expect(link).toHaveAttribute("href", "/knowledge/nav-knowledge");
    await user.click(screen.getByText("Cofnij"));
    await waitFor(() => expect(document.querySelector(".start-source")).toBeNull());
  });

  it("rozwija wszystkie grupy w Podsumowaniu i przywraca fokus na siódmej", async () => {
    const user = userEvent.setup();
    const state = structuredClone(emptyState);
    state.goals = Array.from({ length: 9 }, (_, i) => ({
      id: String(i + 1), title: `Temat ${i + 1}`, status: "active", visibility: "active", priority: "normal", kind: "custom", outcome: ""
    }));
    state.actions = [{ id: "step", goalId: "7", title: "Test", status: "ready", isNext: false, pinnedToToday: false, position: 0, version: 1, checklist: [], detail: "" }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review");
    const toggle = await screen.findByRole("button", { name: /9 grup działań/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.keyboard(" ");
    const links = within(screen.getByRole("region", { name: "Wymaga decyzji" })).getAllByRole("link");
    expect(links.map(link => link.getAttribute("href"))).toEqual(state.goals.map(goal => "/goals/" + goal.id));
    expect(links[6]).toHaveAccessibleName(/Temat 7.*Wybierz następne/);
    await user.click(links[6]!);
    await screen.findByRole("heading", { name: "Temat 7" });
    await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Podsumowanie tygodnia" }));
    const restored = await screen.findByRole("link", { name: /Temat 7.*Wybierz następne/ });
    await waitFor(() => expect(restored).toHaveFocus());
    const note = screen.getByLabelText(/Najważniejsza decyzja/);
    await user.type(note, "Zostaje");
    await user.click(screen.getByLabelText("Wybierz krok dla grupy Temat 7"));
    await user.dblClick(screen.getByRole("button", { name: "Ustaw jako następne" }));
    await waitFor(() => expect(screen.getByRole("link", { name: /Temat 8/ })).toHaveFocus());
    await user.click(screen.getByLabelText("Wybierz krok dla grupy Temat 8"));
    await user.type(screen.getByLabelText("Nowe Działanie"), "Utworzony");
    await user.click(screen.getByRole("button", { name: "Dodaj i ustaw jako następne" }));
    await screen.findByRole("button", { name: /7 grup działań/ });
    expect(note).toHaveValue("Zostaje");
    await waitFor(() => expect(JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state.actions).toMatchObject([
      { id: "step", isNext: true }, { goalId: "8", title: "Utworzony", isNext: true }
    ]));
  });

  it("prowadzi wprost do jedynej pustej grupy z Podsumowania", async () => {
    const state = structuredClone(emptyState);
    state.goals = [{ id: "one", title: "Jedyna", status: "active", visibility: "active", priority: "normal", kind: "custom", outcome: "" }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/review");
    expect(await screen.findByRole("link", { name: /Jedyna.*Dodaj pierwszy krok/ })).toHaveAttribute("href", "/goals/one");
  });

  it.each(["status", "dodawanie"])("ukrywa górny pasek przy przewijaniu i utrzymuje dolną nawigację: %s", async (flow) => {
    seedNavigationState();
    const media = vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query === "(max-width: 767px)", media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList));
    const height = vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(3000);
    let pageScroll = 0;
    const position = vi.spyOn(window, "scrollY", "get").mockImplementation(() => document.body.style.position === "fixed" ? 0 : pageScroll);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    const user = userEvent.setup();
    const { container, unmount } = renderApp("/actions?view=open");
    try {
      const trigger = await screen.findByRole("button", { name: "Ukończ: Wykonać krok" }, { timeout: 5000 });
      const shell = container.querySelector(".app-shell");
      const bottomNav = screen.getByRole("navigation", { name: "Nawigacja mobilna" });
      expect(bottomNav).not.toHaveAttribute("data-compact");
      pageScroll = 400;
      fireEvent.scroll(window);
      expect(shell).toHaveClass("mobile-header-hidden");
      expect(bottomNav).toHaveAttribute("data-compact", "true");
      expect(within(bottomNav).getByRole("link", { name: "Działania" })).toBeVisible();
      expect(within(bottomNav).getByRole("link", { name: "Wiedza" })).toBeVisible();

      if (flow === "status") {
        trigger.focus();
        await user.keyboard("{Shift>}{Enter}{/Shift}");
      } else {
        await user.click(screen.getByRole("button", { name: "Dodaj nowe Działanie" }));
      }
      const dialog = await screen.findByRole("dialog", { name: flow === "status" ? "Zmień status Działania" : "Nowe Działanie" });
      expect(document.documentElement.style.overflow).toBe("hidden");
      expect(window.scrollY).toBe(flow === "status" ? 400 : 0);
      fireEvent.scroll(window);
      expect(shell).toHaveClass("mobile-header-hidden");
      expect(bottomNav).toHaveAttribute("data-compact", "true");

      if (flow === "status") {
        fireEvent.keyDown(dialog, { key: "Escape" });
        expect(within(dialog).getByRole("button", { name: "Zamknij okno" })).toBeDisabled();
      } else {
        await user.click(within(dialog).getByRole("button", { name: "Zamknij okno" }));
      }
      fireEvent.scroll(window);
      expect(shell).toHaveClass("mobile-header-hidden");
      await waitFor(() => expect(document.querySelector("[data-modal-backdrop]")).not.toBeInTheDocument());
      pageScroll = 370;
      fireEvent.scroll(window);
      await waitFor(() => expect(shell).not.toHaveClass("mobile-header-hidden"));
      expect(bottomNav).not.toHaveAttribute("data-compact");
    } finally {
      unmount();
      media.mockRestore();
      height.mockRestore();
      position.mockRestore();
      scrollTo.mockRestore();
    }
  });

  it("pokazuje podgląd podczas przeciągania i zmienia kartę dopiero po puszczeniu", async () => {
    seedNavigationState();
    renderApp("/review");
    await screen.findByRole("tab", { name: "Tydzień", selected: true });
    const nav = screen.getByRole("navigation", { name: "Nawigacja mobilna" });
    vi.spyOn(nav, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 350, 64));
    const projects = within(nav).getByRole("link", { name: "Projekty" });
    const more = within(nav).getByRole("button", { name: "Otwórz menu Więcej" });
    const drag = () => {
      fireEvent.touchStart(more, { touches: [{ clientX: 315, clientY: 32 }] });
      fireEvent.touchMove(more, { touches: [{ clientX: 105, clientY: 32 }] });
    };
    drag();
    expect(projects).toHaveAttribute("data-preview");
    expect(more).toHaveAttribute("aria-current", "page");
    fireEvent.touchCancel(more);
    expect(projects).not.toHaveAttribute("data-preview");
    drag();
    fireEvent.touchEnd(more, { changedTouches: [{ clientX: 105, clientY: 32 }] });
    await waitFor(() => expect(within(screen.getByRole("navigation", { name: "Nawigacja mobilna" }))
      .getByRole("link", { name: "Projekty" })).toHaveAttribute("aria-current", "page"));
  });

  it("otwiera Przegląd AI z menu Więcej i utrzymuje zaznaczenie po otwarciu ustawień AI", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/review");
    await screen.findByRole("tab", { name: "Tydzień", selected: true });
    const bottomNav = () => within(screen.getByRole("navigation", { name: "Nawigacja mobilna" }));
    expect(bottomNav().getByRole("button", { name: "Otwórz menu Więcej" })).toHaveAttribute("aria-current", "page");
    expect(bottomNav().queryByRole("link", { name: "Przegląd AI" })).not.toBeInTheDocument();
    await user.click(bottomNav().getByRole("button", { name: "Otwórz menu Więcej" }));
    await user.click(within(screen.getByRole("dialog", { name: "Więcej" })).getByRole("link", { name: /^Przegląd AI/ }));
    await screen.findByRole("heading", { name: "Przegląd AI", level: 1 });
    const moreButton = bottomNav().getByRole("button", { name: "Otwórz menu Więcej" });
    expect(screen.queryByRole("tablist", { name: "Widoki podsumowania tygodnia" })).not.toBeInTheDocument();
    expect(moreButton).toHaveAttribute("aria-current", "page");
    await user.click(moreButton);
    const more = screen.getByRole("dialog", { name: "Więcej" });
    expect(within(more).getByRole("link", { name: /^Przegląd AI/, current: "page" })).toBeVisible();
    await user.keyboard("{Escape}");

    await user.click(screen.getByLabelText("Więcej opcji"));
    await user.click(screen.getByRole("button", { name: "Ustawienia AI" }));
    const dialog = screen.getByRole("dialog", { name: "Ustawienia AI" });
    expect(within(dialog).getByRole("combobox", { name: "Zakres danych analizowanych przez AI" })).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "Zamknij okno" }));
    expect(moreButton).toHaveAttribute("aria-current", "page");
  });

  it("zachowuje ten sam górny pasek podczas zmiany widoków podsumowania", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/review?tab=plan");
    await screen.findByRole("heading", { name: "Podsumowanie tygodnia" });
    const search = screen.getByRole("button", { name: "Otwórz wyszukiwanie" });
    const add = screen.getByRole("button", { name: "Dodaj" });

    for (const name of ["Tydzień", "Plan", "Historia"]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(screen.getByRole("tab", { name, selected: true })).toBeVisible();
      expect(screen.getByRole("button", { name: "Otwórz wyszukiwanie" })).toBe(search);
      expect(screen.getByRole("button", { name: "Dodaj" })).toBe(add);
    }

    await user.click(search);
    expect(within(screen.getByRole("search", { name: "Wyszukiwanie globalne" })).getByRole("combobox")).toHaveFocus();
  });

  it("utrzymuje Dodaj we wspólnym nagłówku Projektu i pozwala wrócić przez breadcrumbs", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/projects?view=active");
    await user.click(await screen.findByRole("link", { name: "Otwórz projekt Projekt Nawigacji" }));
    await screen.findByRole("heading", { name: "Projekt Nawigacji", level: 1 });

    const heading = within(screen.getByRole("main").querySelector<HTMLElement>(".page-heading")!);
    const add = heading.getByRole("button", { name: "Dodaj w Projekcie Projekt Nawigacji" });
    const breadcrumbs = heading.getByRole("navigation", { name: "Ścieżka kontekstu" });
    const projects = within(breadcrumbs).getByRole("link", { name: "Projekty" });
    expect(projects).toHaveAttribute("href", "/projects?view=active");
    expect(within(breadcrumbs).getByText("Projekt Nawigacji")).toHaveAttribute("aria-current", "page");

    for (const name of ["Grupy działań", "Działania", "Wiedza", "Przegląd"]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(heading.getByRole("button", { name: "Dodaj w Projekcie Projekt Nawigacji" })).toBe(add);
      expect(heading.getByRole("navigation", { name: "Ścieżka kontekstu" })).toBe(breadcrumbs);
    }

    await user.click(projects);
    await screen.findByRole("heading", { name: "Projekty", level: 1 });
    await waitFor(() => expect(screen.getByRole("link", { name: "Otwórz projekt Projekt Nawigacji" }).closest("li")).toHaveFocus());
  });

  it("przenosi pełny kontekst przez Projekt → Grupa działań → Działanie → Wiedza i wraca do źródła", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/projects/nav-project?view=goals");

    await user.click(await screen.findByRole("link", { name: "Otwórz grupę: Grupa działań Nawigacji" }));
    expect(await screen.findByRole("heading", { name: "Grupa działań Nawigacji" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).toHaveTextContent("Projekt Nawigacji");

    await user.click(screen.getByRole("link", { name: "Wykonać krok" }));
    expect(await screen.findByRole("heading", { name: "Wykonać krok" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).toHaveTextContent("Grupa działań Nawigacji");

    expect(screen.getByRole("link", { name: /Wiedza Nawigacji/ })).toBeVisible();
    await user.click(screen.getByRole("link", { name: /Wiedza Nawigacji/ }));
    expect(await screen.findByRole("heading", { name: "Wiedza Nawigacji" })).toBeInTheDocument();
    const breadcrumbs = screen.getByRole("navigation", { name: "Ścieżka kontekstu" });
    expect(within(breadcrumbs).getByLabelText("Pominięte poziomy")).toBeInTheDocument();
    expect(within(breadcrumbs).queryByText("Wiedza: Wiedza Nawigacji")).not.toBeInTheDocument();

    await user.click(within(breadcrumbs).getByRole("link", { name: "Działanie: Wykonać krok" }));
    expect(await screen.findByRole("heading", { name: "Wykonać krok" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Grupa: Grupa działań Nawigacji" }));
    expect(await screen.findByRole("heading", { name: "Grupa działań Nawigacji" })).toBeInTheDocument();
  });

  it("nie zapętla ścieżki przy przejściu Projekt → Wiedza → Projekt → Wiedza", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/projects/nav-project?view=knowledge");

    await user.click(await screen.findByRole("link", { name: "Otwórz Wiedzę: Wiedza Nawigacji" }));
    expect(await screen.findByRole("heading", { name: "Wiedza Nawigacji" })).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: /Projekt Nawigacji.*przez Działanie/ }));
    expect(await screen.findByRole("heading", { name: "Projekt Nawigacji" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Ścieżka kontekstu" }).querySelector(".context-breadcrumbs")).not.toHaveTextContent("Wiedza Nawigacji");
    expect(screen.getByRole("button", { name: "Wiedza: Wiedza Nawigacji" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Wiedza" }));
    await user.click(screen.getByRole("link", { name: "Otwórz Wiedzę: Wiedza Nawigacji" }));
    const trail = screen.getByRole("navigation", { name: "Ścieżka kontekstu" });
    expect(within(trail).getAllByRole("link", { name: "Projekt Nawigacji" })).toHaveLength(1);
    expect(within(trail).getByText("Wiedza Nawigacji")).toHaveAttribute("aria-current", "page");
  });

  it("zamyka puste pole treści po utracie fokusu bez zapisywania pustego szkicu", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/knowledge/nav-knowledge");
    const add = () => screen.findByRole("button", { name: "Dodaj treść…" });
    await user.click(await add());
    const field = screen.getByRole("textbox", { name: "Treść notatki" });
    await user.type(field, "Tymczasowy tekst");
    await user.clear(field);
    await user.tab();
    await user.click(await add());
    expect(screen.getByRole("textbox", { name: "Treść notatki" })).toHaveValue("");
    await user.keyboard("{Escape}");
    expect(await add()).toBeVisible();
  });

  it("po edycji odtwarza dodatkową stronę Biblioteki, filtry, pozycję i fokus", async () => {
    seedNavigationState();
    const state = JSON.parse(localStorage.getItem("command-center-state-v1")!) as AppState;
    for (let index = 0; index < 50; index++) {
      const id = `older-note-${index}`;
      state.knowledge.push({ id, type: "note", title: `Wiedza ${index}`, detail: "", updatedAt: "2026-08-01T08:00:00.000Z" });
      state.knowledgeLinks.push({ id: `link-${id}`, knowledgeItemId: id, areaId: "nav-project", meaning: "reference", createdAt: "2026-08-01T08:00:00.000Z" });
    }
    const target = state.knowledge.find((item) => item.id === "nav-knowledge")!;
    // get_knowledge_item returns null for unused reading fields, including on notes.
    Object.assign(target, { detail: target.title, currentPage: null, totalPages: null, readingLocation: null, revisitOn: null });
    target.updatedAt = "2026-08-02T08:00:00.000Z";
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    const scroll = vi.spyOn(window, "scrollY", "get").mockReturnValue(320);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      renderApp("/knowledge?q=Wiedza&area=nav-project");
      await user.click(await screen.findByRole("button", { name: "Wczytaj więcej" }));
      await user.click(await screen.findByRole("link", { name: "Wiedza Nawigacji" }));
      await user.click(await screen.findByRole("button", { name: "Dodaj treść…" }));
      const content = screen.getByRole("textbox", { name: "Treść notatki" });
      expect(content).toHaveFocus();
      expect(screen.queryByLabelText("Rodzaj")).not.toBeInTheDocument();
      expect(content).toHaveValue("");
      await user.type(content, "Doprecyzowana treść");
      expect(within(content.parentElement!).queryByRole("button")).toBeNull();
      await user.click(screen.getByRole("heading", { name: target.title, level: 1 }));
      await waitFor(() => expect(content).not.toBeInTheDocument());
      expect(screen.getByText("Doprecyzowana treść")).toBeVisible();
      await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Wiedza" }));
      const row = (await screen.findByRole("link", { name: "Wiedza Nawigacji" })).closest("li");
      await waitFor(() => expect(row).toHaveFocus());
      expect(screen.getByRole("button", { name: "Usuń frazę: Wiedza" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Filtry wiedzy, aktywne: 1" })).toBeInTheDocument();
      expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 320 }));
    } finally {
      scroll.mockRestore();
      scrollTo.mockRestore();
    }
  });

  it("przekierowuje stary adres Działania przez replace do nowej trasy", async () => {
    seedNavigationState();
    renderApp("/goals/nav-goal?action=nav-action");
    expect(await screen.findByRole("heading", { name: "Wykonać krok" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).toHaveTextContent("Grupa działań Nawigacji");
  });

  it("pokazuje wyszukiwanie i ścieżkę od grupy do bieżącego Działania", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/actions/nav-action");
    await screen.findByRole("heading", { name: "Wykonać krok", level: 1 });

    const heading = within(screen.getByRole("main").querySelector<HTMLElement>(".page-heading")!);
    const trail = heading.getByRole("navigation", { name: "Ścieżka kontekstu" });
    expect(within(trail).getByRole("link", { name: "Grupa: Grupa działań Nawigacji" })).toHaveAttribute("href", "/goals/nav-goal");
    expect(within(trail).getByText("Wykonać krok")).toHaveAttribute("aria-current", "page");
    expect(heading.getByRole("button", { name: "Edytuj" })).toBeInTheDocument();

    await user.click(heading.getByRole("button", { name: "Otwórz wyszukiwanie" }));
    expect(within(heading.getByRole("search", { name: "Wyszukiwanie globalne" })).getByRole("combobox")).toHaveFocus();
    expect(trail).toBeVisible();
  });

  it("edytuje Działanie i otwiera powód blokady bezpośrednio ze szczegółu", async () => {
    seedNavigationState();
    const seeded = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    seeded.actions[0] = { ...seeded.actions[0], status: "blocked", blocker: "Czekam na decyzję", scheduledFor: "2026-09-18" };
    localStorage.setItem("command-center-state-v1", JSON.stringify(seeded));
    const user = userEvent.setup();
    renderApp("/actions/nav-action");

    expect(await screen.findByRole("heading", { name: "Wykonać krok" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Powód blokady" })).toHaveTextContent("Czekam na decyzję");
    expect(screen.getAllByText("Czekam na decyzję")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Rozwiąż blokadę" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Ukończ" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Edytuj" }));
    const edit = screen.getByRole("dialog", { name: "Edytuj Działanie" });
    await user.clear(within(edit).getByLabelText("Nazwa"));
    await user.type(within(edit).getByLabelText("Nazwa"), "Zmieniony krok");
    await user.type(within(edit).getByLabelText("Opis"), "Nowy opis");
    await user.click(within(edit).getByRole("button", { name: "Zapisz zmiany" }));
    expect(await screen.findByRole("heading", { name: "Zmieniony krok" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edytuj blokadę" }));
    const blocker = screen.getByRole("dialog", { name: "Zmień status Działania" });
    expect(within(blocker).getByLabelText("Co blokuje to Działanie?")).toHaveValue("Czekam na decyzję");
  });

  it("odtwarza fokus karty po powrocie bez dodatkowej ramki", async () => {
    seedNavigationState();
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderApp("/projects/nav-project?view=goals");
    const goalLink = await screen.findByRole("link", { name: "Otwórz grupę: Grupa działań Nawigacji" });
    await user.click(goalLink);
    await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Projekt Nawigacji" }));
    const card = await screen.findByText("Grupa działań Nawigacji");
    await waitFor(() => expect(card.closest("[data-navigation-card-id=\"goal-nav-goal\"]")).toHaveFocus());
    expect(card.closest("[data-navigation-card-id=\"goal-nav-goal\"]")).not.toHaveClass("navigation-card-highlight");
    expect(scrollTo).toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it("rozwija powiązania Wiedzy po powrocie z połączonego Działania", async () => {
    seedNavigationState();
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    try {
      const user = userEvent.setup();
      renderApp("/knowledge/nav-knowledge");
      await screen.findByRole("heading", { name: "Wiedza Nawigacji", level: 1 });
      await user.click(screen.getByText(/^Powiązania/, { selector: "summary" }));
      await user.click(screen.getByRole("link", { name: "Wykonać krok" }));
      await screen.findByRole("heading", { name: "Wykonać krok", level: 1 });
      await user.click(within(screen.getByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Wiedza: Wiedza Nawigacji" }));

      const link = await screen.findByRole("link", { name: "Wykonać krok" });
      expect(link).toBeVisible();
      await waitFor(() => expect(link.closest('[data-navigation-card-id="action-nav-action"]')).toHaveFocus());
    } finally {
      scrollTo.mockRestore();
    }
  });
});

it("zmienia układ z Wiedzy bez zmiany wpisów i łączy książkę raz", async () => {
  const user = userEvent.setup();
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.knowledge.push({ id: "book", title: "Lektura", detail: "", type: "resource", resourceFormat: "book", readingStatus: "reading" });
  state.projectCategories = [{ id: "cat", name: "Kursy", color: "blue", defaultPreset: "study" }];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderApp("/projects/nav-project?view=knowledge");
  const open = async () => {
    await user.click(await screen.findByLabelText(/Opcje Projektu: Projekt Nawigacji/));
    await user.click(screen.getByRole("menuitem", { name: "Ustawienia projektu" }));
    const picker = screen.getByLabelText("Szablon projektu");
    expect(picker).toBeVisible();
    return picker;
  };
  const picker = await open();
  await user.click(screen.getByLabelText("Kursy"));
  expect(picker).toHaveValue("standard");
  await user.selectOptions(picker, "study");
  expect(picker).toHaveAccessibleDescription(/Start: Wiedza/);
  await user.click(screen.getByRole("button", { name: "Anuluj" }));
  expect(screen.queryByText("Połącz książkę")).toBeNull();
  const save = async (value: string) => {
    await user.selectOptions(await open(), value);
    await user.click(screen.getByText("Zapisz Projekt"));
    await waitFor(() => expect(screen.queryByText("Zapisz Projekt")).toBeNull());
  };
  await save("reading");
  expect(await screen.findByText("Dodaj książkę")).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Połącz z projektem" }));
  await user.click(screen.getByText("Połącz książkę"));
  await user.click(screen.getByRole("button", { name: "Połącz" }));
  await screen.findByRole("link", { name: "Otwórz Wiedzę: Lektura" });
  await save("study");
  expect(screen.getByRole("tab", { name: "Wiedza" })).toHaveAttribute("aria-selected", "true");
  await save("standard");
  expect(screen.getByRole("tab", { name: "Przegląd" })).toHaveAttribute("aria-selected", "true");
  const saved: AppState = JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state;
  expect(saved.knowledge).toHaveLength(2);
  expect(saved.knowledge.find(item => item.id === "book")?.readingStatus).toBe("reading");
  expect(saved.knowledgeLinks.filter(link => link.knowledgeItemId === "book")).toHaveLength(1);
  expect(saved.knowledgeLinks.some(link => link.id === "nav-link")).toBe(true);
  expect(saved.actions.map(action => action.id)).toEqual(["nav-action"]);
});

it("otwiera pustą Czytelnię z opcjami dodania i połączenia", async () => {
  const state = structuredClone(emptyState);
  state.areas = [{ id: "empty", name: "Lektury", preset: "reading", visibility: "active", createdAt: "", updatedAt: "" }];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderApp("/projects/empty");
  expect(await screen.findByText("Dodaj książkę")).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Połącz z projektem" }));
  expect(screen.getByText("Połącz książkę")).toBeVisible();
});

it.each([0, 2, 6])("Podsumowanie ogranicza kolejkę do trzech najstarszych z %i powrotów", async count => {
  const state = structuredClone(emptyState);
  state.knowledge = Array.from({ length: count }, (_, i) => ({
    id: String(i), type: "note", title: "Notatka " + i, detail: "Zastosowanie", revisitOn: "2020-01-0" + (count - i)
  }));
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderApp("/review");
  const decision = await screen.findByLabelText(/Najważniejsza decyzja/);
  if (!count) {
    expect(screen.queryByText(/Wiedza do powrotu/)).toBeNull();
    return;
  }
  await user.click(await screen.findByText("Wiedza do powrotu · " + count));
  const rows = () => screen.getAllByRole("link", { name: /^Notatka / });
  expect(rows().map(row => row.getAttribute("href"))).toEqual(state.knowledge.slice().reverse().slice(0, 3).map(item => "/knowledge/" + item.id));
  if (count === 2) {
    await user.type(decision, "Szkic decyzji");
    await user.click(rows()[0]);
    await user.click(within(await screen.findByRole("navigation", { name: "Ścieżka kontekstu" })).getByRole("link", { name: "Podsumowanie tygodnia" }));
    expect(await screen.findByLabelText(/Najważniejsza decyzja/)).toHaveValue("Szkic decyzji");
    await waitFor(() => expect(rows()[0]).toHaveFocus());
    expect(rows()).toHaveLength(2);
  } else {
    await user.click(screen.getByLabelText("Więcej opcji: Notatka 5"));
    await user.click(screen.getByText("Przejrzane"));
    await screen.findByText("Wiedza do powrotu · 5");
    expect(rows()[2]).toHaveAttribute("href", "/knowledge/2");
    await user.click(screen.getByLabelText("Więcej opcji: Notatka 4"));
    await user.click(screen.getByText("Archiwizuj"));
    await user.click(screen.getByText("Archiwizuj"));
    await screen.findByText("Wiedza do powrotu · 4");
    expect(rows()[2]).toHaveAttribute("href", "/knowledge/1");
  }
});

it.each(["projects/nav-project","actions/nav-action","knowledge/nav-knowledge"])("zachowuje skrót %s, kontekst AI dopiero po wyborze",async path => {
  seedNavigationState();
  localStorage.setItem("command-recent:demo-user:demo-workspace",JSON.stringify({path:"/"+path,title:"old"}));
  const user = userEvent.setup();
  renderApp("/");
  expect(await screen.findByRole("link",{name:/Ostatnio otwierane/})).toHaveAttribute("href","/"+path);
  await user.click(within(screen.getByRole("main")).getByText("Plan i podpowiedzi"));
  await user.click(screen.getByText(/Przypomnij kontekst/));
  expect(screen.getByText(/Otwarty krok/).querySelector("a")).toHaveAttribute("href","/actions/nav-action");
  expect(screen.queryByText("Podsumuj")).toBeNull();
  await user.click(screen.getByText("Przypomnij z AI"));
  await user.click(await screen.findByText("Podsumuj"));
  expect(await screen.findByText("Otwórz · Wykonać krok")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(screen.queryByText("Podsumuj")).toBeNull();
  const online = vi.spyOn(navigator,"onLine","get").mockReturnValue(false);
  try {
    fireEvent(window,new Event("offline"));
    expect(screen.queryByText(/Przypomnij kontekst/)).toBeNull();
    expect(screen.getByRole("link",{name:/Ostatnio otwierane/})).toHaveAttribute("href","/"+path);
  } finally { online.mockRestore(); fireEvent(window,new Event("online")); }
});

it("nie proponuje kroku dla niejednoznacznego wpisu",async () => {
  seedNavigationState();
  const state:AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.knowledgeLinks.push({id:"ambiguous",knowledgeItemId:"nav-knowledge",areaId:"other",meaning:"reference",createdAt:""});
  localStorage.setItem("command-center-state-v1",JSON.stringify(state));
  localStorage.setItem("command-recent:demo-user:demo-workspace",JSON.stringify({path:"/knowledge/nav-knowledge",title:"old"}));
  renderApp("/");
  expect(await screen.findByRole("link",{name:/Ostatnio otwierane/})).toBeVisible();
  expect(screen.queryByText(/Przypomnij kontekst/)).toBeNull();
});

it.each(["standard", "study", "reading"] as const)("reads the shelf without book candidates in %s", async preset => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.areas[0]!.preset = preset;
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const read = vi.spyOn(localPages, "pageLocalKnowledge");
  try {
    renderApp("/projects/nav-project?view=knowledge");
    expect(await screen.findByText("Wiedza Nawigacji")).toBeVisible();
    expect(read.mock.calls.filter(([, query]) => query.resourceFormat === "book")).toHaveLength(0);
  } finally { read.mockRestore(); }
});

function renderReading(count: number) {
  const state = structuredClone(emptyState);
  state.areas = [{ id: "shelf", name: "Lektury", preset: "reading", visibility: "active", createdAt: "", updatedAt: "" }];
  for (let i = 0; i < count; i++) {
    const id = "book-" + i;
    const createdAt = new Date(Date.UTC(2026, 9, 1) - i * 86400000).toISOString();
    state.knowledge.push({ id, type: "resource", resourceFormat: "book", title: "Lektura " + i, detail: "", createdAt });
    if (i < 50) state.knowledgeLinks.push({ id: "link-" + i, areaId: "shelf", knowledgeItemId: id, meaning: "material", createdAt });
  }
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderApp("/projects/shelf");
}

it("distinguishes loading, failure and empty results when opening the picker", async () => {
  renderReading(0);
  fireEvent.click(await screen.findByRole("button", { name: "Połącz z projektem" }));
  const open = await screen.findByText("Połącz książkę");
  const read = vi.spyOn(localPages, "pageLocalKnowledge").mockImplementationOnce(() => { throw Error("offline"); });
  try {
    fireEvent.click(open);
    expect(screen.getByText("Ładowanie książek…")).toBeVisible();
    expect(await screen.findByText(/Nie udało się wczytać książek/)).toBeVisible();
    expect(screen.queryByText("Brak dostępnych książek")).toBeNull();
    fireEvent.click(screen.getByText("Spróbuj ponownie"));
    expect(await screen.findByText("Brak dostępnych książek")).toBeVisible();
    expect(read).toHaveBeenCalledTimes(2);
  } finally { read.mockRestore(); }
});

it("retries the next page after 50 linked books and links the last book once", async () => {
  renderReading(51);
  const user = userEvent.setup();
  fireEvent.click(await screen.findByRole("button", { name: "Połącz z projektem" }));
  await user.click(await screen.findByText("Połącz książkę"));
  const next = await screen.findByText("Załaduj starsze");
  expect(screen.queryByText("Brak dostępnych książek")).toBeNull();
  expect(screen.queryByText("Lektura 50")).toBeNull();
  const read = vi.spyOn(localPages, "pageLocalKnowledge").mockImplementationOnce(() => { throw Error("offline"); });
  try {
    await user.click(next);
    await user.click(await screen.findByText("Spróbuj ponownie"));
    expect(await screen.findByText("Lektura 50")).toBeVisible();
    expect(read.mock.calls[1]?.[1].cursor).toEqual(expect.objectContaining({ id: "book-49" }));
    await user.dblClick(screen.getByRole("button", { name: "Połącz" }));
    await screen.findByRole("link", { name: "Otwórz Wiedzę: Lektura 50" });
    fireEvent.click(await screen.findByRole("button", { name: "Połącz z projektem" }));
    await user.click(screen.getByText("Połącz książkę"));
    const more = screen.queryByText("Załaduj starsze");
    if (more) await user.click(more);
    expect(await screen.findByText("Brak dostępnych książek")).toBeVisible();
    const saved: AppState = JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state;
    expect(saved.knowledgeLinks.filter(link => link.knowledgeItemId === "book-50")).toHaveLength(1);
  } finally { read.mockRestore(); }
});

it("odróżnia notatki o tym samym tytule i łączy wybrany identyfikator", async () => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.knowledge.push(
    { id: "first", title: "Raport", type: "note", detail: "Listopad" },
    { id: "second", title: "Raport", type: "note", detail: "Grudzień" }
  );
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderApp("/actions/nav-action");
  await user.click(await screen.findByText("Połącz wiedzę"));
  const picker = screen.getByLabelText("Podepnij Wiedzę do Działania: Wykonać krok");
  expect(within(picker).getByRole("option", { name: /Raport.*Listopad/ })).toBeVisible();
  expect(within(picker).getByRole("option", { name: /Raport.*Grudzień/ })).toBeVisible();
  await user.type(screen.getByRole("searchbox", { name: "Szukaj w wiedzy" }), "grudzień");
  expect(within(picker).queryByRole("option", { name: /Listopad/ })).toBeNull();
  await user.selectOptions(picker, "second");
  await user.click(screen.getByRole("button", { name: "Połącz" }));
  expect(await screen.findByRole("link", { name: /Raport/ })).toHaveAttribute("href", "/knowledge/second");
});

describe("stany kart szczegółów", () => {
  function prepare(change: (state: AppState) => void) {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    change(state);
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  }

  it("pokazuje status przy tytule i oznacza zaległość tylko dla otwartego działania", async () => {
    prepare(state => { state.actions[0]!.scheduledFor = "2020-01-02"; });
    renderApp("/actions/nav-action");
    const title = await screen.findByRole("heading", { name: "Wykonać krok", level: 1 }, { timeout: 5000 });
    const status = within(title.parentElement!).getByRole("button", { name: /^Zmień status:/ });
    expect(screen.getByText("2 stycznia 2020")).toHaveAttribute("datetime", "2020-01-02");
    expect(screen.getByText("Po terminie")).toBeVisible();
    await userEvent.click(status);
    await userEvent.click(await screen.findByRole("button", { name: /^Ukończone/ }));
    await screen.findByText("Działanie ukończone.");
    expect(screen.queryByText("Po terminie")).toBeNull();
  });

  it("wznawia ukończone działanie na pełnej karcie", async () => {
    prepare(state => Object.assign(state.actions[0]!, { status: "completed", completedAt: "2026-08-03T08:00:00.000Z", isNext: false }));
    renderApp("/actions/nav-action");
    await userEvent.click(await screen.findByRole("button", { name: "Wznów działanie" }, { timeout: 5000 }));
    expect(await screen.findByRole("button", { name: /^Zmień status: Do zrobienia/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Ukończ" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^Zmień status: Do zrobienia/ }));
    await userEvent.click(await screen.findByRole("button", { name: /^Ukończone/ }));
    expect(await screen.findByText("Działanie ukończone.")).toBeVisible();
  });

  it.each(["archived", "trashed"] as const)("przywraca projekt ze stanu %s", async visibility => {
    prepare(state => { state.areas[0]!.visibility = visibility; });
    renderApp("/projects/nav-project");
    const restore = await screen.findByRole("button", { name: "Przywróć Projekt" }, { timeout: 5000 });
    await userEvent.click(restore);
    await waitFor(() => expect(restore).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Projekt Nawigacji", level: 1 })).toBeVisible();
  });

  it("pomija powtórzony opis i datę oraz zachowuje ustawienia serii w menu", async () => {
    prepare(state => {
      const first = state.actions[0]!;
      Object.assign(first, { detail: first.title, recurringTemplateId: "series", occurrenceDate: "2099-01-02", scheduledFor: "2099-01-02" });
      state.recurringActionTemplates = [{ id: "series", title: first.title, detail: "", timezone: "Europe/Warsaw",
        startsOn: "2099-01-01", rule: { unit: "day", interval: 1 }, missedPolicy: "skip_missed", status: "active",
        checklist: [], skippedOccurrenceCount: 0, createdAt: "2026-01-01", updatedAt: "2026-01-01" }];
    });
    renderApp("/actions/nav-action");
    await screen.findByRole("heading", { name: "Wykonać krok" });
    expect(screen.queryByRole("heading", { name: "Opis" })).toBeNull();
    expect(screen.getAllByText(/2 stycznia 2099/)).toHaveLength(1);
    expect(screen.getByText("Ustawienia rutyny")).not.toBeVisible();
    await userEvent.click(screen.getByLabelText("Więcej opcji Działania"));
    expect(screen.getByRole("link", { name: "Ustawienia rutyny" })).toHaveAttribute("href", "/routines?editSeries=series&series=series");
  });

  it("blokuje odznaczanie kroków po archiwizacji grupy", async () => {
    prepare(state => {
      state.goals[0]!.visibility = "archived";
      state.actions[0]!.checklist = [{ id: "check", title: "Testowy krok", completed: false }];
    });
    renderApp("/goals/nav-goal");
    await userEvent.click(await screen.findByRole("button", { name: /Checklista/ }));
    expect(screen.getByRole("checkbox", { name: "Testowy krok" })).toBeDisabled();
  });

  it("prowadzi z rutyny do przesuniętego otwartego wystąpienia", async () => {
    prepare(state => {
      const first = state.actions[0]!;
      state.recurringActionTemplates = [{ id: "series", title: "Rutyna testowa", detail: "", timezone: "Europe/Warsaw",
        startsOn: "2099-01-01", rule: { unit: "day", interval: 1 }, missedPolicy: "skip_missed", status: "active",
        checklist: [], skippedOccurrenceCount: 0, createdAt: "2026-01-01", updatedAt: "2026-01-01" }];
      Object.assign(first, { recurringTemplateId: "series", occurrenceDate: "2099-01-02", scheduledFor: "2099-01-04" });
      state.actions.unshift({ ...first, id: "closed", status: "completed", occurrenceDate: "2099-01-01", scheduledFor: "2099-01-01" });
    });
    renderApp("/routines?series=series");
    const link = await screen.findByRole("link", { name: /Otwórz najbliższe wystąpienie/ });
    expect(link).toHaveAttribute("href", "/actions/nav-action");
    expect(link).toBeVisible();
  });

  it.each([0, 1, 2, 5, 12, 22, 30])("pokazuje liczniki grupy dla %i otwartych działań", async count => {
    prepare(state => {
      const first = state.actions[0]!;
      state.actions = Array.from({ length: count }, (_, position) => ({ ...first, id: "step-" + position, position, isNext: position === 0 }));
      state.actions.push({ ...first, isNext: false, status: "completed", completedAt: first.updatedAt });
    });
    renderApp("/goals/nav-goal");
    expect(await screen.findByText(`Otwarte (${count}) · Ukończone (1)`, {}, { timeout: 5000 })).toBeVisible();
  });
});

describe("praca na karcie działania", () => {
  it("automatycznie zapisuje notatkę, odtwarza formatowanie i dodaje krok", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    const app = renderApp("/actions/nav-action");
    await user.click(await screen.findByRole("button", { name: "Dodaj notatkę…" }, { timeout: 5000 }));
    const field = screen.getByRole("textbox", { name: "Notatka robocza" });
    fireEvent.change(field, { target: { value: "**Ważne** https://example.com/test" } });
    const read = () => JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state.actions[0];
    await waitFor(() => expect(read().detail).toContain("**Ważne**"), { timeout: 4000 });
    await user.click(screen.getByRole("button", { name: "Gotowe" }));
    const input = screen.getByRole("textbox", { name: "Dodaj krok" });
    await user.type(input, "Sprawdź dane{Enter}");
    await user.click(await screen.findByRole("checkbox", { name: "Sprawdź dane" }));
    await waitFor(() => expect(read().checklist[0].completed).toBe(true));
    app.unmount();
    renderApp("/actions/nav-action");
    expect(await screen.findByRole("link", { name: "https://example.com/test" })).toHaveAttribute("href", "https://example.com/test");
    expect(screen.getByText("Ważne").tagName).toBe("STRONG");
    expect(screen.getByRole("checkbox", { name: "Sprawdź dane" })).toBeChecked();
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "1");
  });

  it("zachowuje historię zmiany statusu i rozwija szczegóły na żądanie", async () => {
    seedNavigationState();
    const user = userEvent.setup();
    renderApp("/actions/nav-action");
    await user.click(await screen.findByRole("button", { name: /^Zmień status:/ }));
    await user.click(await screen.findByRole("button", { name: /^W toku/ }));
    await screen.findByRole("button", { name: /^Zmień status: W toku/ });
    expect(screen.getByText("Utworzono działanie")).not.toBeVisible();
    await user.click(screen.getByText("Historia aktywności"));
    expect(screen.getByText("Status · Do zrobienia → W toku")).toBeVisible();
    await user.click(screen.getByText("Szczegóły"));
    expect(screen.getByText("Normalny")).toBeVisible();
  });
});

describe("Start po przerwie", () => {
  function prepareWork() {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.actions[0]!.status = "in_progress";
    state.actions[0]!.isNext = false;
    state.actions[0]!.detail = "Opis";
    return state;
  }

  it("przywraca skupienie po otwarciu Wiedzy i zachowuje zmianę notatki", async () => {
    const user = userEvent.setup();
    const state = prepareWork();
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const detail = renderApp("/actions/nav-action?focus=1");
    await user.click(await screen.findByRole("button", { name: "Edytuj notatkę" }));
    await user.type(screen.getByRole("textbox", { name: "Notatka robocza" }), " roboczy");
    await user.click(screen.getByRole("button", { name: "Gotowe" }));
    await screen.findByText("Opis roboczy");
    detail.unmount();
    const knowledge = renderApp("/knowledge/nav-knowledge");
    await screen.findByRole("heading", { name: "Wiedza Nawigacji" });
    knowledge.unmount();
    renderApp("/");
    expect(await screen.findByRole("link", { name: /Ostatnio otwierane.*Wiedza Nawigacji/ })).toHaveAttribute("href", "/knowledge/nav-knowledge");
    await user.click(screen.getByRole("link", { name: /Wznów skupienie/ }));
    await screen.findByText("Opis roboczy");
    expect(screen.getByRole("button", { name: "Wyjdź ze skupienia" })).toBeVisible();
  });

  it("pokazuje wznowienie za piątym wierszem bez drugiej kopii", async () => {
    const state = prepareWork();
    const step = state.actions[0]!;
    step.pinnedToToday = true;
    step.position = 10;
    state.actions.push(...Array.from({ length: 6 }, (_, position) => ({
      ...step, position, id: String(position), title: String(position), status: "ready" as const
    })));
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/");
    await screen.findByText("Kontynuuj");
    expect(screen.getAllByRole("link", { name: "Wykonać krok" })).toHaveLength(1);
  });

  it("bez zapamiętanego wyboru prowadzi do listy, a terminy kontroli pokazuje bez AI", async () => {
    const state = prepareWork();
    const step = state.actions[0]!;
    state.actions.push({ ...step, id: "another" }, { ...step, id: "waiting", status: "blocked", reviewOn: "2020-01-01" });
    state.knowledge[0]!.revisitOn = "2020-01-01";
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/");
    expect(await screen.findByRole("link", { name: /W toku · 2/ })).toHaveAttribute("href", "/actions?view=in_progress");
    expect(await screen.findByRole("link", { name: /Wiedza do powrotu 1/ })).toHaveAttribute("href", "/knowledge?revisit=due");
    expect(screen.getByRole("link", { name: /Blokady 1/ })).toHaveAttribute("href", "/actions?view=waiting");
  });
});

it("awaria powrotów do Wiedzy nie ukrywa blokad i daje się ponowić", async () => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.actions[0]!.status = "blocked";
  state.actions[0]!.reviewOn = "2020-01-01";
  state.knowledge[0]!.revisitOn = "2020-01-01";
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const read = vi.spyOn(localPages, "pageLocalKnowledge").mockImplementationOnce(() => { throw Error("offline"); });
  try {
    renderApp("/");
    const retry = await screen.findByRole("button", { name: "Ponów" });
    expect(screen.getByRole("link", { name: /Blokady 1/ })).toBeVisible();
    fireEvent.click(retry);
    expect(await screen.findByRole("link", { name: /Wiedza do powrotu 1/ })).toBeVisible();
  } finally { read.mockRestore(); }
});

it("zachowuje szkic ze skupienia po natychmiastowym wyjściu i pokazuje obie wersje po konflikcie", async () => {
  seedNavigationState();
  const user = userEvent.setup();
  const detail = renderApp("/actions/nav-action?focus=1");
  await user.click(await screen.findByRole("button", { name: "Dodaj notatkę…" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Notatka robocza" }), { target: { value: "Wersja lokalna" } });
  detail.unmount();
  const key = "command-center-local-workspace-v2";
  const saved = JSON.parse(localStorage.getItem(key)!);
  saved.state.actions[0].version++;
  saved.state.actions[0].detail = "Wersja z drugiego urządzenia";
  localStorage.setItem(key, JSON.stringify(saved));
  renderApp("/actions/nav-action?focus=1");
  expect(await screen.findByDisplayValue("Wersja lokalna")).toBeVisible();
  expect(screen.getByText("Wersja z drugiego urządzenia")).toBeVisible();
  expect(screen.getByRole("button", { name: "Zastąp opis" })).toBeVisible();
});

it("po nieudanym zapisie w skupieniu zachowuje treść i umożliwia ponowienie", async () => {
  seedNavigationState();
  const user = userEvent.setup();
  const attempt = vi.fn().mockRejectedValueOnce(new Error("offline"));
  function FailOnce() {
    const store = useStore();
    return <StoreContext.Provider value={{ ...store, updateAction: async (...args) => {
      await attempt();
      return store.updateAction(...args);
    } }}><App /></StoreContext.Provider>;
  }
  render(<MemoryRouter initialEntries={["/actions/nav-action?focus=1"]}><QueryClientProvider client={new QueryClient()}><DemoAuthProvider><StoreProvider><FailOnce /></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
  await user.click(await screen.findByRole("button", { name: "Dodaj notatkę…" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Notatka robocza" }), { target: { value: "Nie zgub" } });
  await user.click(screen.getByRole("button", { name: "Gotowe" }));
  await screen.findByText("Nie udało się zapisać notatki.");
  expect(screen.getByDisplayValue("Nie zgub")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Zapisz" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(attempt).toHaveBeenCalledTimes(2);
});

describe("szybka zmiana terminu", () => {
  function preparePinnedAction() {
    seedNavigationState();
    const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
    state.actions[0]!.pinnedToToday = true;
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  }
  async function openSchedule(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: "Opcje działania: Wykonać krok" }));
    await user.click(await screen.findByRole("menuitem", { name: "Zmień termin" }));
    return within(await screen.findByRole("dialog", { name: "Zmień termin" }));
  }

  it("przenosi na jutro i cofa datę oraz odpięcie jednym poleceniem", async () => {
    preparePinnedAction();
    const user = userEvent.setup();
    renderApp("/");
    const dialog = await openSchedule(user);
    await user.click(dialog.getByRole("button", { name: "Przenieś na jutro i odepnij" }));
    const read = () => JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state.actions[0];
    await waitFor(() => expect(read()).toMatchObject({ pinnedToToday: false, scheduledFor: expect.any(String), version: 2 }));
    await user.click(await screen.findByRole("button", { name: "Cofnij" }));
    await waitFor(() => expect(read()).toMatchObject({ pinnedToToday: true, version: 3 }));
    expect(read().scheduledFor).toBeUndefined();
  });

  it("zachowuje datę po błędzie i blokuje kolejne kliknięcie podczas zapisu", async () => {
    preparePinnedAction();
    const user = userEvent.setup();
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const attempt = vi.fn().mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(pending);
    function FailOnce() {
      const store = useStore();
      return <StoreContext.Provider value={{ ...store, updateAction: async (...args) => {
        await attempt(...args);
        return store.updateAction(...args);
      } }}><App /></StoreContext.Provider>;
    }
    render(<MemoryRouter initialEntries={["/"]}><QueryClientProvider client={new QueryClient()}><DemoAuthProvider><StoreProvider><FailOnce /></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
    const dialog = await openSchedule(user);
    const date = dialog.getByLabelText("Wybierz datę");
    fireEvent.change(date, { target: { value: "2099-12-01" } });
    const save = dialog.getByRole("button", { name: "Zapisz termin i odepnij" });
    await user.click(save);
    await dialog.findByRole("alert");
    expect(date).toHaveValue("2099-12-01");
    fireEvent.click(save);
    fireEvent.click(save);
    expect(save).toBeDisabled();
    expect(attempt).toHaveBeenCalledTimes(2);
    expect(attempt).toHaveBeenLastCalledWith("nav-action", { scheduledFor: "2099-12-01", pinnedToToday: false }, 1);
    release();
    await screen.findByText("Zmieniono termin i odpięto od Startu.");
  });

  it("zostawia pinezkę na życzenie i pozwala anulować zmianę daty z listy", async () => {
    preparePinnedAction();
    const user = userEvent.setup();
    renderApp("/actions");
    const dialog = await openSchedule(user);
    await user.click(dialog.getByRole("checkbox", { name: /Pozostaw na Starcie/ }));
    await user.click(dialog.getByRole("button", { name: "Jutro" }));
    await screen.findByText("Zmieniono termin.");
    const second = await openSchedule(user);
    fireEvent.change(second.getByLabelText("Wybierz datę"), { target: { value: "2099-12-01" } });
    await user.click(second.getByRole("button", { name: "Anuluj" }));
    const action = JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state.actions[0];
    expect(action).toMatchObject({ pinnedToToday: true, version: 2 });
    expect(action.scheduledFor).not.toBe("2099-12-01");
  });
});

it("wyszukuje ostatnie Działanie po odziedziczonym Projekcie i czyści ukryty wybór", async () => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.areas[0]!.name = "Łódź";
  state.actions = Array.from({length: 60}, (_, position) => ({
    ...state.actions[0]!, id: "step-" + position, position, areaId: undefined, isNext: false,
    goalId: position === 59 ? "nav-goal" : undefined, title: position < 58 ? "Inny " + position : "Krok"
  }));
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderApp("/");
  const open = await screen.findByRole("button", {name: "Przypnij istniejące"});
  const search = () => screen.getByLabelText("Szukaj po tytule, Projekcie lub grupie");
  await user.click(open);
  await user.type(search(), "krok");
  expect(within(screen.getByLabelText("Wybierz istniejące Działanie")).getAllByRole("button")).toHaveLength(2);
  expect(screen.getByRole("button", {name: /Łódź/})).toBeVisible();
  await user.type(search(), "xyz{Enter}");
  expect(screen.getByText("Brak wyników.")).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(open).toHaveFocus());
  await user.click(open);
  await user.type(search(), "LODZ");
  await user.click(screen.getByRole("button", {name: /Krok.*Grupa działań Nawigacji.*Łódź/}));
  await screen.findByRole("button", {name: "Cofnij"});
  await user.click(open);
  await user.type(search(), "lodz");
  expect(screen.queryByRole("button", {name: /Łódź/})).toBeNull();
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("button", {name: "Cofnij"}));
  await user.click(open);
  await user.type(search(), "nawigacji");
  expect(await screen.findByRole("button", {name: /Łódź/})).toBeVisible();
});

it("przekłada wpis na piątek i po cofnięciu odczytuje poprzedni wtorek", async () => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  const original = { id:"entry", kind:"text" as const, content:"Wracam we wtorek", status:"snoozed" as const,
    createdAt:"2026-01-01T10:00:00.000Z", snoozedUntil:"2099-12-01T08:00:00.000Z", resolvedToIds:["nav-action"] };
  state.inbox = [original];
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  const path = "/inbox?status=snoozed";
  const page = renderApp(path);
  const read = () => JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state.inbox[0];
  await user.click(await screen.findByRole("button", {name:/Więcej opcji wpisu/}));
  await user.click(await screen.findByRole("menuitem", {name:"Wybierz datę powrotu"}));
  const input = screen.getByLabelText(/Własna data/);
  fireEvent.change(input, {target:{value:"2000-01-01"}});
  expect(screen.getByRole("button", {name:"Odłóż"})).toBeDisabled();
  fireEvent.change(input, {target:{value:"2099-12-04"}});
  await user.click(screen.getByRole("button", {name:"Odłóż"}));
  await waitFor(() => expect(read().snoozedUntil).toBe("2099-12-04T08:00:00.000Z"));
  await user.click(await screen.findByRole("button", {name:"Cofnij"}));
  await waitFor(() => expect(read()).toMatchObject(original));
  page.unmount();
  renderApp(path);
  expect(await screen.findByText(/Wróci .*2099/)).toBeVisible();
  expect(read()).toMatchObject(original);
});

it("tworzy rodzaj w edytorze, zapamiętuje wyjątek urządzenia i przywraca układ rodzaju", async () => {
  seedNavigationState();
  const user = userEvent.setup();
  renderApp("/projects/nav-project");
  const click = async (name: string) => user.click(await screen.findByRole("button", { name }));
  const edit = async () => {
    await user.click(await screen.findByLabelText(/Opcje Projektu: Projekt Nawigacji/));
    await user.click(screen.getByRole("menuitem", { name: "Ustawienia projektu" }));
  };
  await edit();
  await user.click(screen.getByText("Dostosuj układ"));
  await user.selectOptions(screen.getByLabelText("Główna akcja"), "resource");
  for (let i = 0; i < 3; i++) await click("W górę — Wiedza");
  await click("Zapisz jako szablon");
  await user.type(screen.getByLabelText("Nazwa szablonu"), "Badania");
  await user.click(within(screen.getByRole("dialog", { name: "Utwórz szablon" })).getByRole("button", { name: "Zapisz" }));
  const picker = await screen.findByLabelText("Szablon projektu");
  expect(picker).toHaveValue("standard");
  await user.selectOptions(picker, await screen.findByRole("option", { name: "Badania" }));
  await click("Przywróć ustawienia szablonu");
  await click("Zapisz Projekt");
  expect(await screen.findByRole("button", { name: "Dodaj Materiał" })).toBeVisible();
  expect(screen.getAllByRole("tab")[0]).toHaveAttribute("aria-selected", "true");
  for (const [value, name] of [["actions", "Działania"], ["", "Wiedza"]] as const) {
    await edit();
    await user.click(screen.getByText("Moje preferencje na tym urządzeniu"));
    await user.selectOptions(screen.getByLabelText("Otwieraj na tym urządzeniu"), value);
    await click("Zapisz Projekt");
    await waitFor(() => expect(screen.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true"));
  }
});

it("przypisuje pośrednią Notatkę bezpośrednio bez duplikowania wiersza", async () => {
  seedNavigationState();
  const user = userEvent.setup();
  renderApp("/projects/nav-project?view=knowledge");
  await user.click(await screen.findByRole("button", { name: "Połącz istniejący wpis" }));
  await user.click(await screen.findByRole("button", { name: "Połącz bezpośrednio" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getAllByRole("link", { name: "Otwórz Wiedzę: Wiedza Nawigacji" })).toHaveLength(1);
  const saved: AppState = JSON.parse(localStorage.getItem("command-center-local-workspace-v2")!).state;
  expect(saved.knowledgeLinks).toEqual(expect.arrayContaining([
    expect.objectContaining({ actionId: "nav-action" }), expect.objectContaining({ areaId: "nav-project", meaning: "reference" })
  ]));
});

it("odłącza wyłącznie bezpośrednią relację i zachowuje drugie źródło oraz drugi Projekt", async () => {
  seedNavigationState();
  const user = userEvent.setup();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.areas.push({ ...state.areas[0]!, id: "another", name: "Artykuły" });
  state.knowledgeLinks.push({ id: "another-link", knowledgeItemId: "nav-knowledge", areaId: "another", meaning: "reference", createdAt: "now" });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderApp("/knowledge/nav-knowledge");
  await user.click(await screen.findByText(/^Powiązania/, { selector: "summary" }));
  await user.click(screen.getByRole("button", { name: "Połącz bezpośrednio" }));
  await user.click(await screen.findByRole("button", { name: "Odłącz Projekt: Projekt Nawigacji" }));
  expect(await screen.findByRole("button", { name: "Połącz bezpośrednio" })).toBeVisible();
  expect(screen.getByRole("link", { name: /Projekt Nawigacji.*przez Działanie/ })).toBeVisible();
  expect(screen.getByRole("button", { name: "Odłącz Projekt: Artykuły" })).toBeVisible();
});

it("wyszukuje Decyzję spoza pierwszej strony także przy pełnej stronie powiązanych wpisów", async () => {
  seedNavigationState();
  const user = userEvent.setup();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.areas[0]!.preset = "knowledge";
  for (let i = 0; i < 50; i++) {
    const id = "linked-" + i;
    const createdAt = new Date(Date.UTC(2026, 11, 1) - i * 86400000).toISOString();
    state.knowledge.push({ id, type: "decision", title: "Decyzja " + i, detail: "", createdAt });
    state.knowledgeLinks.push({ id: "link-" + i, knowledgeItemId: id, areaId: "nav-project", meaning: "reference", createdAt });
  }
  state.knowledge.push({ id: "older", type: "decision", title: "Wybór technologii", detail: "", createdAt: "2025-01-01" });
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderApp("/projects/nav-project");
  await user.click(await screen.findByRole("button", { name: "Połącz istniejący wpis" }));
  const modal = within(screen.getByRole("dialog"));
  await user.selectOptions(modal.getByLabelText("Typ wpisu"), "decision");
  expect(await modal.findByRole("button", { name: "Załaduj starsze" })).toBeVisible();
  await user.type(modal.getByRole("searchbox"), "technologii");
  await user.click(await modal.findByRole("button", { name: "Połącz" }));
  expect(await screen.findByRole("link", { name: "Otwórz Wiedzę: Wybór technologii" })).toBeVisible();
});

it("otwiera ukrytą sekcję tylko z linku i zachowuje filtry oraz skróty układu", async () => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.areas[0]!.layout = {
    hidden: ["overview", "goals", "actions"], knowledgeKind: "decision", grouped: true,
    books: true, primary: "book", shortcuts: ["decision"]
  };
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  const user = userEvent.setup();
  renderApp("/projects/nav-project?view=actions");
  expect(await screen.findByRole("link", { name: /Wykonać krok/ })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Wróć do układu projektu" }));
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tabpanel")).toBeNull();
  expect(screen.getByRole("button", { name: "Dodaj książkę" })).toBeVisible();
  expect(await screen.findByText("Brak wpisów tego typu")).toBeVisible();
  await user.click(screen.getByText(/^Filtry ·/));
  await user.selectOptions(screen.getByLabelText("Typ Wiedzy"), "all");
  expect(await screen.findByRole("heading", { name: "Notatka (1)" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Dodaj w Projekcie Projekt Nawigacji" }));
  expect(screen.getByRole("menuitem", { name: "Decyzja" })).toBeVisible();
  await user.click(screen.getByRole("menuitem", { name: "Wszystkie akcje" }));
  expect(screen.getByRole("menuitem", { name: "Działanie" })).toBeVisible();
});

it("pokazuje sam Przegląd z wybranymi blokami w ustalonej kolejności", async () => {
  seedNavigationState();
  const state: AppState = JSON.parse(localStorage.getItem("command-center-state-v1")!);
  state.areas[0]!.layout = { hidden: ["actions", "knowledge", "goals"], overview: ["blocked", "knowledge"] };
  localStorage.setItem("command-center-state-v1", JSON.stringify(state));
  renderApp("/projects/nav-project");
  await screen.findByText("Brak blokad");
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("region", { name: "Następne działanie" })).toBeNull();
  expect(screen.getAllByRole("heading", { level: 2 }).map(node => node.textContent)).toEqual(["Blokady", "Ostatnia Wiedza"]);
});
