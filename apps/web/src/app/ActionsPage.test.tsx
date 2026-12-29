import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoUser } from "../auth/auth-context";
import DemoAuthProvider from "../auth/DemoAuthProvider";
import { demoState } from "../data/demo";
import { emptyState } from "../data/empty";
import { createLocalWorkspaceRepository } from "../data/localWorkspaceRepository";
import { localDateForTimeZone } from "../domain/activity";
import type { SetActionVisibilityInput } from "../domain/types";
import { App } from "./App";
import { StoreProvider } from "./store";
import { StoreContext, type AppStore } from "./store-context";
import { useStore } from "./useStore";

beforeEach(() => vi.stubGlobal("indexedDB", undefined));
afterEach(() => vi.unstubAllGlobals());
// Route imports can take longer than the default query timeout on a cold run.
configure({ asyncUtilTimeout: 5000 });

function renderApp(path = "/actions?view=open", withHistory = false, interceptStore?: (store: AppStore) => AppStore) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let currentStore: AppStore;
  function StoreProbe({ children }: { children: ReactNode }) {
    currentStore = useStore();
    return <StoreContext.Provider value={interceptStore?.(currentStore) ?? currentStore}>{children}</StoreContext.Provider>;
  }
  function LocationProbe() {
    const location = useLocation();
    return <output data-testid="location-address">{location.pathname}{location.search}{location.hash}</output>;
  }
  function HistoryControls() {
    const navigate = useNavigate();
    return <><button onClick={() => navigate(-1)}>Back test</button><button onClick={() => navigate(1)}>Forward test</button></>;
  }
  const view = render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={queryClient}><DemoAuthProvider><StoreProvider><StoreProbe><App />{withHistory ? <HistoryControls /> : null}<LocationProbe /></StoreProbe></StoreProvider></DemoAuthProvider></QueryClientProvider></MemoryRouter>);
  return { ...view, queryClient, store: () => currentStore };
}

function enableDesktopPreview() {
  matchLayout("(min-width: 1440px)");
}

function matchLayout(query: string) {
  vi.stubGlobal("matchMedia", vi.fn((media: string) => ({
    matches: media === query, media, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn()
  })));
}

describe("lista wszystkich Działań", () => {
  it("pokazuje błąd ukończenia na Starcie tylko raz i umożliwia ponowienie", async () => {
    const user = userEvent.setup();
    const setActionStatus = vi.fn().mockRejectedValueOnce(new Error("Brak połączenia")).mockResolvedValueOnce(undefined);
    renderApp("/", false, store => ({ ...store, setActionStatus }));
    await user.click(await screen.findByRole("button", { name: "Ukończ: Spisać stałe koszty" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Brak połączenia");
    await user.click(within(alert).getByRole("button", { name: "Spróbuj ponownie" }));
    expect(setActionStatus).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("na telefonie rozwija pełną ścieżkę z widoku bezpośredniego", async () => {
    matchLayout("(max-width: 767px)");
    const user = userEvent.setup();
    renderApp("/actions/action-budget-today");
    const trail = within(await screen.findByRole("navigation", { name: "Ścieżka kontekstu" }));
    expect(trail.getByRole("link", { name: /Zbudować spokojny budżet domowy/ })).toBeVisible();
    await user.click(trail.getByRole("button", { name: "Pokaż pełną ścieżkę" }));
    const path = within(screen.getByRole("dialog", { name: "Ścieżka kontekstu" }));
    expect(path.getByRole("link", { name: "Finanse" })).toHaveAttribute("href", "/projects/area-finanse");
    expect(path.getByText("Spisać stałe koszty")).toHaveAttribute("aria-current", "page");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("na telefonie pokazuje tytuł tylko w nagłówku i wraca do listy z filtrami", async () => {
    matchLayout("(max-width: 767px)");
    const user = userEvent.setup();
    const address = "/actions?view=overdue&project=area-finanse";
    renderApp(address);
    await user.click(await screen.findByRole("link", { name: "Pobrać historię transakcji" }));
    const trail = within(await screen.findByRole("navigation", { name: "Ścieżka kontekstu" }));
    expect(screen.getByRole("heading", { name: "Pobrać historię transakcji" })).toBeVisible();
    expect(trail.queryByText("Pobrać historię transakcji")).toBeNull();
    expect(trail.queryByRole("button")).toBeNull();
    await user.click(trail.getByRole("link", { name: "Działania" }));
    expect(screen.getByTestId("location-address").textContent).toBe(address);
  });

  it("filtruje przed limitem i przenosi fokus po obniżeniu priorytetu", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const areaId = state.areas[0]!.id;
    state.actions = Array.from({ length: 41 }, (_, i) => ({
      id: String(i), title: "Test " + i, status: "ready", version: 1, position: i, areaId,
      detail: "", isNext: false, pinnedToToday: false, checklist: [],
      priority: i === 40 ? "high" : "normal", scheduledFor: i < 35 ? "2025-01-01" : undefined
    }));
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const app = renderApp("/actions?priority=high&schedule=unscheduled&project=" + areaId);
    await user.click(await screen.findByRole("button", { name: "Opcje działania: Test 40" }));
    expect(screen.queryByText("Test 39")).toBeNull();
    await user.click(screen.getByRole("menuitemradio", { name: "Priorytet: Normalny" }));
    await waitFor(() => expect(document.querySelector("[data-actions-empty]")).toHaveFocus());
    expect(app.store().state.actions.find(a => a.id === "40")).toMatchObject({ priority: "normal", status: "ready" });
    await user.click(screen.getByRole("button", { name: "Filtry Działań, aktywne: 3" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.click(dialog.getByText("Wyczyść"));
    await user.click(dialog.getByText("Pokaż wyniki"));
    expect(screen.getByTestId("location-address")).toHaveTextContent(/^\/actions$/);
  });

  it("archiwizuje z klawiatury, stronicuje po odświeżeniu i przywraca ze szczegółów", async () => {
    vi.stubGlobal("innerWidth", 390);
    const user = userEvent.setup();
    const state = structuredClone(emptyState);
    const action = {
      id: "archive-this", title: "Działanie do odłożenia", detail: "Zachowany opis", version: 1, status: "ready" as const,
      priority: "high" as const, position: 0, isNext: false, pinnedToToday: true, scheduledFor: "2020-06-11",
      checklist: [{ id: "kept", title: "Zachowany krok", completed: true }]
    };
    state.actions = [action, { ...action, id: "active-neighbor", title: "Bieżący sąsiad", priority: "normal" },
      ...Array.from({ length: 31 }, (_, index) => ({
        ...action, id: `older-${String(index).padStart(2, "0")}`, title: `Starsze Działanie ${index}`, archivedAt: "2020-01-01T10:00:00Z"
      }))];
    state.knowledge = [{ id: "archive-material", title: "Powiązany materiał", type: "resource", detail: "" }];
    state.knowledgeLinks = [{ id: "archive-material-link", knowledgeItemId: "archive-material", actionId: action.id, meaning: "material", createdAt: "2020-06-11T12:00:00Z" }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const list = renderApp();
    const menu = await screen.findByRole("button", { name: "Opcje działania: Działanie do odłożenia" });
    menu.focus();
    await user.keyboard("{Enter}");
    const archive = screen.getByRole("menuitem", { name: "Archiwizuj" });
    archive.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Zarchiwizowano Działanie.");
    expect(screen.queryByRole("link", { name: action.title })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bieżący sąsiad" }).closest("section")).toHaveFocus();
    await user.click(screen.getByRole("link", { name: "Archiwum Działań" }));
    expect(await screen.findByRole("heading", { name: "Archiwum Działań" })).toBeVisible();
    expect(screen.getByTestId("location-address")).toHaveTextContent("/actions?view=archived");
    list.unmount();

    const archiveView = renderApp("/actions?view=archived");
    expect(await screen.findByRole("link", { name: action.title })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Starsze Działanie 0" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pokaż więcej" }));
    const last = await screen.findByRole("link", { name: "Starsze Działanie 0" });
    await user.click(within(last.closest("li")!).getByRole("button", { name: "Przywróć: Starsze Działanie 0" }));
    await screen.findByText("Przywrócono Działanie.");
    expect(screen.queryByRole("link", { name: "Starsze Działanie 0" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: action.title }));
    expect(await screen.findByRole("heading", { name: action.title })).toBeVisible();
    archiveView.unmount();

    renderApp("/actions/archive-this");
    expect(await screen.findByText("W Archiwum")).toBeVisible();
    expect(screen.getByText("Zachowany opis")).toBeVisible();
    expect(screen.getByText("Wysoki priorytet")).toBeVisible();
    expect(screen.getByRole("link", { name: /Powiązany materiał/ })).toHaveAttribute("href", "/knowledge/archive-material");
    expect(screen.queryByRole("button", { name: /Odłącz Powiązany materiał/ })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Zachowany krok" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Edytuj" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Przywróć" }));
    await screen.findByText("Przywrócono Działanie.");
    expect(screen.getByText(/Termin przed przywróceniem/)).toBeVisible();
    expect(screen.queryByText("W Archiwum")).not.toBeInTheDocument();
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    const restored = await repository.loadAction(action.id);
    expect(restored).toMatchObject({ status: "ready", priority: "high", pinnedToToday: false, version: 3, previousScheduledFor: action.scheduledFor });
    expect(restored?.archivedAt).toBeUndefined();
    expect(restored?.scheduledFor).toBeUndefined();
  });

  it.each(["grupy", "Projektu"])("zachowuje ukończone Działanie w historii %s po archiwizacji", async (context) => {
    vi.stubGlobal("innerWidth", 390);
    const user = userEvent.setup();
    const state = structuredClone(emptyState);
    const project = { ...demoState.areas[0]!, id: "archive-history-project", visibility: "active" as const };
    const group = { ...demoState.goals[0]!, id: "archive-history-group", areaId: project.id, visibility: "active" as const };
    const action = {
      id: "archive-history-action", title: "Działanie w historii", detail: "", version: 1, status: "completed" as const,
      goalId: group.id, areaId: project.id, completedAt: new Date().toISOString(),
      position: 0, isNext: false, pinnedToToday: false, checklist: []
    };
    state.areas = [project];
    state.goals = [group];
    state.actions = [action];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const app = renderApp(context === "grupy" ? `/goals/${group.id}` : `/projects/${project.id}?view=actions&actions=history`);
    if (context === "grupy") await user.click(await screen.findByText("Historia Działań"));
    const linkName = context === "grupy" ? action.title : `Otwórz Działanie: ${action.title}`;
    expect(await screen.findByRole("link", { name: linkName })).toBeVisible();

    await act(async () => {
      await app.store().setActionVisibility({ actionId: action.id, expectedVersion: 1, visibility: "archived", commandId: crypto.randomUUID() });
    });

    const row = screen.getByRole("link", { name: linkName }).closest<HTMLElement>("[data-action-id]")!;
    expect(row).toBeVisible();
    expect(row.querySelector(".action-list-row-status")).toBeNull();
    expect(within(row).queryByRole("button", { name: /Edytuj|Więcej opcji/i })).not.toBeInTheDocument();
  });

  it.each(["konflikt wersji", "utrata odpowiedzi"])("ponawia archiwizację po błędzie: %s", async (failure) => {
    const conflict = failure === "konflikt wersji";
    const state = structuredClone(emptyState);
    const action = {
      id: "archive-retry-action", title: "Działanie do ponowienia", detail: "", version: 1, status: "ready" as const,
      position: 0, isNext: false, pinnedToToday: false, checklist: []
    };
    state.actions = [action];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const attempts: SetActionVisibilityInput[] = [];
    const app = renderApp(`/actions/${action.id}`, false, (store) => ({
      ...store,
      async setActionVisibility(input) {
        attempts.push(input);
        if (attempts.length === 1) {
          if (conflict) await store.updateAction(action.id, { detail: "Równoległa edycja" });
          else {
            await store.setActionVisibility(input);
            throw new Error("Nie odebrano odpowiedzi.");
          }
        }
        return store.setActionVisibility(input);
      }
    }));

    fireEvent.click(await screen.findByLabelText("Więcej opcji Działania"));
    fireEvent.click(screen.getByText("Archiwizuj", { selector: "button" }));
    fireEvent.click(await screen.findByText("Spróbuj ponownie", { selector: ".inline-mutation-error button" }));

    await screen.findByText("Zarchiwizowano Działanie.");
    expect(attempts.map(({ expectedVersion }) => expectedVersion)).toEqual(conflict ? [1, 2] : [1, 1]);
    expect(new Set(attempts.map(({ commandId }) => commandId)).size).toBe(conflict ? 2 : 1);
    expect(app.store().state.actions[0]).toMatchObject({ archivedAt: expect.any(String), version: conflict ? 3 : 2 });
  });

  it("ustawia priorytet z dalszej strony, zachowuje go po odświeżeniu i przywraca Normalny w szczegółach", async () => {
    vi.stubGlobal("innerWidth", 390);
    const user = userEvent.setup();
    const state = structuredClone(emptyState);
    const today = localDateForTimeZone(new Date(), state.workspaceTimezone);
    state.actions = Array.from({ length: 32 }, (_, index) => {
      const number = String(index).padStart(2, "0");
      return {
        id: `priority-${number}`, title: `Krok ${number}`, detail: "", version: 1, status: "ready",
        position: index, isNext: false, pinnedToToday: false, scheduledFor: today, checklist: []
      };
    });
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const actionId = "priority-31";
    const list = renderApp();
    await screen.findByRole("link", { name: "Krok 00" });
    expect(screen.queryByRole("link", { name: "Krok 31" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pokaż więcej" }));
    await user.click(await screen.findByRole("button", { name: "Opcje działania: Krok 31" }));
    expect(screen.getByRole("menuitemradio", { name: "Priorytet: Normalny" })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: "Priorytet: Wysoki" }));
    await waitFor(() => expect(document.querySelector(".actions-list-row")?.getAttribute("data-action-id")).toBe(actionId));
    expect(within(screen.getByRole("link", { name: "Krok 31" }).closest("section")!).getByText("Wysoki priorytet")).toBeInTheDocument();
    const repository = createLocalWorkspaceRepository({ indexedDb: undefined, storage: localStorage });
    await waitFor(async () => expect(await repository.loadAction(actionId)).toMatchObject({ priority: "high", pinnedToToday: false }));
    list.unmount();

    const start = renderApp("/");
    const promoted = await screen.findByRole("link", { name: "Krok 31" });
    expect(promoted.closest("li")).toBe(screen.getByRole("region", { name: "Na dziś" }).querySelector("li"));
    expect(within(promoted.closest("li")!).getByText("Wysoki priorytet")).toBeInTheDocument();
    await user.click(promoted);
    await user.click(await screen.findByLabelText("Więcej opcji Działania"));
    expect(screen.getByRole("button", { name: "Priorytet: Wysoki" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Priorytet: Normalny" }));
    await waitFor(() => expect(screen.queryByText("Wysoki priorytet")).not.toBeInTheDocument());
    await waitFor(async () => expect(await repository.loadAction(actionId)).toMatchObject({ priority: "normal", scheduledFor: today, pinnedToToday: false, version: 3 }));
    start.unmount();

    renderApp();
    await screen.findByRole("link", { name: "Krok 00" });
    expect(document.querySelector(".actions-list-row")?.getAttribute("data-action-id")).toBe("priority-00");
    expect(screen.queryByRole("link", { name: "Krok 31" })).not.toBeInTheDocument();
  });

  it("pokazuje ostatni priorytet po konflikcie i pozwala ponowić zmianę", async () => {
    const state = structuredClone(emptyState);
    state.actions = [{ id: "retry-priority", title: "Krok do zmiany", detail: "", version: 1, status: "ready", position: 0, isNext: false, pinnedToToday: false, checklist: [] }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const attempts = vi.fn().mockRejectedValueOnce(new Error("action_version_conflict")).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderApp("/actions?view=open", false, (store) => ({
      ...store,
      updateAction: async (...args) => { await attempts(...args); await store.updateAction(...args); }
    }));
    await user.click(await screen.findByRole("button", { name: "Opcje działania: Krok do zmiany" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Priorytet: Wysoki" }));
    const row = screen.getByRole("link", { name: "Krok do zmiany" }).closest("section")!;
    expect(await within(row).findByRole("alert")).toHaveTextContent("Działanie zmieniło się w międzyczasie.");
    expect(within(row).queryByText("Wysoki priorytet")).not.toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Spróbuj ponownie" }));
    expect(await within(screen.getByRole("region", { name: "Bez terminu" })).findByText("Wysoki priorytet")).toBeInTheDocument();
    expect(attempts.mock.calls).toEqual([
      ["retry-priority", { priority: "high" }, 1],
      ["retry-priority", { priority: "high" }, undefined]
    ]);
  });

  it("otwiera Moje widoki ikoną filtrów i obsługuje wybór oraz zapis w tym samym oknie", async () => {
    vi.stubGlobal("innerWidth", 390);
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const createdAt = "2026-08-01T08:00:00.000Z";
    state.savedActionViews = [{ id: "overdue-view", name: "Moje zaległe", filters: { view: "open", schedule: "overdue" }, filterVersion: 1, position: 0, version: 1, createdAt, updatedAt: createdAt }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const app = renderApp();
    const filter = await screen.findByRole("button", { name: "Filtry Działań" });
    expect(filter).toHaveTextContent(/^$/);
    expect(filter.parentElement).toBe(screen.getByRole("group", { name: "Szybkie widoki Działań" }).parentElement);
    expect(screen.queryByRole("region", { name: "Moje widoki" })).not.toBeInTheDocument();

    await user.click(filter);
    const dialogName = { name: "Filtry Działań" };
    const savedViews = () => within(screen.getByRole("dialog", dialogName)).getByRole("region", { name: "Moje widoki" });
    await user.click(within(savedViews()).getByRole("button", { name: "Moje zaległe" }));
    expect(screen.queryByRole("dialog", dialogName)).not.toBeInTheDocument();
    expect(filter).toHaveFocus();
    expect(screen.getByTestId("location-address")).toHaveTextContent(/schedule=overdue/);

    await user.click(filter);
    const save = within(savedViews()).getByRole("button", { name: "Zapisz obecny widok" });
    await user.click(save);
    const editor = () => within(savedViews()).getByRole("form", { name: "Zapisz widok Działań" });
    expect(within(editor()).getByLabelText("Nazwa widoku")).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(save).toHaveFocus());

    await user.selectOptions(within(screen.getByRole("dialog", dialogName)).getByRole("combobox", { name: "Status Działań" }), "ready");
    await user.click(screen.getByRole("button", { name: "Tylko wysoki priorytet" }));
    await user.click(save);
    await user.type(within(editor()).getByLabelText("Nazwa widoku"), "Drugi widok");
    await user.click(within(editor()).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(save).toHaveFocus());
    expect(app.store().state.savedActionViews).toContainEqual(expect.objectContaining({
      name: "Drugi widok", filters: expect.objectContaining({ priority: "high", view: "ready", schedule: "overdue" })
    }));

    await user.click(within(savedViews()).getByRole("button", { name: "Drugi widok" }));
    expect(filter).toHaveFocus();
    expect(screen.getByTestId("location-address")).toHaveTextContent(/view=ready/);
  });

  it("pokazuje zapisane Działanie od razu, zachowując wcześniej widoczny wiersz", async () => {
    const user = userEvent.setup();
    const app = renderApp();
    const oldTitle = await screen.findByRole("link", { name: "Spisać stałe koszty" });
    await user.click(screen.getByRole("button", { name: "Dodaj nowe Działanie" }));
    const dialog = await screen.findByRole("dialog", { name: "Nowe Działanie" });
    await user.type(within(dialog).getByLabelText("Co chcesz zrobić?"), "Krok bez odświeżania strony");
    await user.type(within(dialog).getByLabelText("Opis"), "Treść nowego kroku");
    await user.click(within(dialog).getByRole("button", { name: "Dodaj Działanie" }));
    expect(await screen.findByRole("link", { name: "Krok bez odświeżania strony" })).toBeInTheDocument();
    expect(app.store().state.actions.find((action) => action.title === "Krok bez odświeżania strony")?.priority).toBe("normal");
    expect(screen.getByRole("link", { name: "Spisać stałe koszty" })).toBe(oldTitle);
  });

  it("odświeża listę po zmianie statusu bez usuwania wczytanych wierszy", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderApp();
    const title = await screen.findByRole("link", { name: "Spisać stałe koszty" });
    const states: string[] = [];
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.query.queryKey[0] === "workspace-page" && event.query.queryKey[1] === "actions") states.push(event.query.state.status);
    });
    try {
      const trigger = screen.getByRole("button", { name: "Ukończ: Spisać stałe koszty" });
      trigger.focus();
      await user.keyboard("{Shift>}{Enter}{/Shift}");
      const dialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
      expect(dialog.parentElement).toHaveClass("action-status-menu-backdrop");
      await user.click(within(dialog).getByRole("button", { name: /W toku/ }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(await screen.findByRole("button", { name: "Ukończ: Spisać stałe koszty", description: /Status: W toku\./ })).toBeInTheDocument();
      expect(title.isConnected).toBe(true);
      expect(screen.getByRole("link", { name: "Spisać stałe koszty" })).toBe(title);
      expect(states.length).toBeGreaterThan(0);
      expect(states).not.toContain("pending");
    } finally { unsubscribe(); }
  });

  it("pokazuje samodzielne Działanie i zachowuje sprzeczne filtry", async () => {
    const state = structuredClone(demoState);
    state.actions.push({ id: "standalone", version: 1, title: "Samodzielny krok", detail: "Bez kontekstu", status: "ready", position: 9, isNext: false, pinnedToToday: false, checklist: [] });
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp();
    expect(await screen.findByRole("heading", { name: "Działania" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Samodzielny krok" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filtry Działań" }));
    await user.selectOptions(screen.getByLabelText("Filtr Projektu"), "area-finanse");
    await user.selectOptions(screen.getByLabelText("Filtr grupy"), "");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(await screen.findByRole("link", { name: "Spisać stałe koszty" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Samodzielny krok" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filtry Działań, aktywne: 1" }));
    await user.selectOptions(screen.getByLabelText("Filtr grupy"), "goal-budget");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(await screen.findByText("Projekt i grupa muszą pasować jednocześnie.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filtry Działań, aktywne: 2" }));
    await user.selectOptions(screen.getByLabelText("Filtr Projektu"), "");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(await screen.findByRole("link", { name: "Spisać stałe koszty" })).toBeInTheDocument();
  });

  it("oddziela status od filtra terminu", async () => {
    const state = structuredClone(demoState);
    state.actions = [
      { ...state.actions[1]!, id: "today", title: "Krok na dziś", scheduledFor: undefined, pinnedToToday: true },
      { ...state.actions[1]!, id: "none", title: "Krok bez terminu", scheduledFor: undefined },
      { ...state.actions[1]!, id: "blocked", title: "Krok zablokowany", status: "blocked", scheduledFor: undefined },
      { ...state.actions[1]!, id: "done", title: "Krok ukończony", status: "completed", completedAt: "2026-09-22T08:00:00.000Z" },
      { ...state.actions[1]!, id: "cancelled", title: "Krok anulowany", status: "cancelled", scheduledFor: undefined },
      { ...state.actions[1]!, id: "skipped", title: "Krok pominięty", status: "skipped", scheduledFor: undefined },
    ];
    state.workspaceTimezone = "Europe/Warsaw";
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp();

    const quickViews = screen.getByRole("group", { name: "Szybkie widoki Działań" });
    expect(within(quickViews).getByRole("button", { name: "Otwarte" })).toHaveAttribute("aria-pressed", "true");
    expect(within(quickViews).getByRole("button", { name: "Na dziś lub przypięte" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filtry Działań" }));
    for (const label of ["Do zrobienia", "W toku", "W trakcie testowania", "Zablokowane", "Ukończone", "Anulowane", "Pominięte"]) {
      expect(within(screen.getByLabelText("Status Działań")).getByRole("option", { name: label })).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "Bez terminu" }));
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(screen.getByTestId("location-address")).toHaveTextContent("schedule=unscheduled");
    expect(await screen.findByRole("link", { name: "Krok bez terminu" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Krok na dziś" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filtry Działań, aktywne: 1" }));
    expect(screen.getByRole("group", { name: "Termin Działań" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Status Działań"), "blocked");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(screen.getByTestId("location-address")).toHaveTextContent("view=blocked");
    expect(await screen.findByRole("link", { name: "Krok zablokowany" })).toBeInTheDocument();
    expect(screen.getByTestId("location-address")).toHaveTextContent("schedule=unscheduled");

    await user.click(screen.getByRole("button", { name: "Filtry Działań, aktywne: 2" }));
    await user.selectOptions(screen.getByLabelText("Status Działań"), "cancelled");
    await user.click(screen.getByRole("button", { name: "Pokaż wyniki" }));
    expect(screen.getByTestId("location-address")).toHaveTextContent("view=cancelled");
    expect(await screen.findByRole("link", { name: "Krok anulowany" })).toBeInTheDocument();
  });

  it("liczy status jako filtr, pokazuje go po zwinięciu i czyści bez usuwania innych parametrów", async () => {
    const user = userEvent.setup();
    renderApp("/actions?view=completed&project=area-finanse&goal=goal-budget&highlight=action-budget-upcoming&other=keep");
    const filterToggle = await screen.findByRole("button", { name: "Filtry Działań, aktywne: 3" });
    expect(screen.getByLabelText("Aktywne filtry")).toHaveTextContent("Ukończone");
    expect(screen.getByLabelText("Aktywne filtry")).toHaveTextContent("Finanse");
    expect(screen.getByLabelText("Aktywne filtry")).toHaveTextContent("Zbudować spokojny budżet domowy");
    await user.click(filterToggle);
    await user.click(within(screen.getByRole("dialog", { name: "Filtry Działań" })).getByRole("button", { name: "Pokaż wyniki" }));
    expect(screen.getByLabelText("Aktywne filtry")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Wyczyść filtry" }));
    expect(screen.getByTestId("location-address")).toHaveTextContent("/actions?highlight=action-budget-upcoming&other=keep");
    expect(screen.queryByLabelText("Aktywne filtry")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filtry Działań" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Otwarte" })).toHaveAttribute("aria-pressed", "true");
  });

  it("odtwarza etykietę filtra statusu przy adresie bezpośrednim oraz Wstecz/Dalej", async () => {
    const user = userEvent.setup();
    renderApp("/actions?view=completed&highlight=action-budget-overdue", true);
    expect(await screen.findByRole("button", { name: "Filtry Działań, aktywne: 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Aktywne filtry")).toHaveTextContent("Ukończone");

    await user.click(screen.getByRole("button", { name: "Filtry Działań, aktywne: 1" }));
    await user.selectOptions(screen.getByLabelText("Status Działań"), "blocked");
    await user.click(within(screen.getByRole("dialog", { name: "Filtry Działań" })).getByRole("button", { name: "Pokaż wyniki" }));
    expect(screen.getByTestId("location-address")).toHaveTextContent("view=blocked&highlight=action-budget-overdue");
    expect(screen.getByLabelText("Aktywne filtry")).toHaveTextContent("Zablokowane");
    await user.click(screen.getByRole("button", { name: "Back test" }));
    await screen.findByText("Ukończone", { selector: ".actions-active-filters .badge" });
    expect(screen.getByTestId("location-address")).toHaveTextContent("view=completed&highlight=action-budget-overdue");
    await user.click(screen.getByRole("button", { name: "Forward test" }));
    await screen.findByText("Zablokowane", { selector: ".actions-active-filters .badge" });
    expect(screen.getByTestId("location-address")).toHaveTextContent("view=blocked&highlight=action-budget-overdue");
  });

  it("zapamiętuje połączenie filtrów i daje pierwszeństwo filtrom z adresu", async () => {
    const user = userEvent.setup();
    const initial = renderApp("/actions");
    await user.click(await screen.findByRole("button", { name: "Filtry Działań" }));
    const panel = within(screen.getByRole("dialog", { name: "Filtry Działań" }));
    await user.selectOptions(panel.getByLabelText("Status Działań"), "testing");
    await user.click(panel.getByRole("button", { name: "Bez terminu" }));
    await user.selectOptions(panel.getByLabelText("Filtr Projektu"), "area-finanse");
    await user.click(panel.getByRole("button", { name: "Pokaż wyniki" }));
    initial.unmount();

    const directLink = renderApp("/actions?view=today");
    expect(await screen.findByRole("button", { name: "Filtry Działań, aktywne: 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Aktywne filtry")).toHaveTextContent("Na dziś");
    directLink.unmount();

    const restored = renderApp("/actions");
    await user.click(await screen.findByRole("button", { name: "Filtry Działań, aktywne: 3" }));
    const restoredPanel = within(screen.getByRole("dialog", { name: "Filtry Działań" }));
    expect(restoredPanel.getByLabelText("Status Działań")).toHaveValue("testing");
    expect(restoredPanel.getByRole("button", { name: "Bez terminu", pressed: true })).toBeInTheDocument();
    expect(restoredPanel.getByLabelText("Filtr Projektu")).toHaveValue("area-finanse");
    await user.click(restoredPanel.getByRole("button", { name: "Wyczyść" }));
    await user.click(restoredPanel.getByRole("button", { name: "Pokaż wyniki" }));
    restored.unmount();

    renderApp("/actions");
    expect(await screen.findByRole("button", { name: "Filtry Działań" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Aktywne filtry")).not.toBeInTheDocument();
  });

  it("od razu zwalnia miejsce po odhaczeniu i przywraca wiersz po błędzie zapisu", async () => {
    const user = userEvent.setup();
    let reject!: (error: Error) => void;
    const save = new Promise<void>((_, fail) => { reject = fail; });
    renderApp("/actions", false, store => ({ ...store, setActionStatus: () => save }));
    const name = "Ukończ: Spisać stałe koszty";
    const next = await screen.findByRole("link", { name: "Pobrać historię transakcji" });
    await user.click(screen.getByRole("button", { name }));
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(next).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Ładowanie Działań" })).not.toBeInTheDocument();
    await act(async () => reject(new Error("Brak połączenia")));
    expect(await screen.findByRole("button", { name })).toBeEnabled();
  });

  it("nie przywraca ukończonego wiersza ze starej strony podczas odświeżania przestrzeni", async () => {
    const user = userEvent.setup();
    let finishSave!: () => void;
    const save = new Promise<void>(resolve => { finishSave = resolve; });
    const { queryClient } = renderApp("/actions", false, store => ({
      ...store,
      // The refreshed workspace can omit completed actions before the open page is refetched.
      state: { ...store.state, actions: store.state.actions.filter(action => action.status !== "completed") },
      setActionStatus: async (...args) => {
        await store.setActionStatus(...args);
        await save;
      }
    }));
    const name = "Ukończ: Spisać stałe koszty";
    await user.click(await screen.findByRole("button", { name }));
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    await act(async () => finishSave());
    const undo = await screen.findByRole("button", { name: "Cofnij" });
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["workspace-page", "actions"] }); });
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    await user.click(undo);
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["workspace-page", "actions"] }); });
    expect(await screen.findByRole("button", { name })).toBeEnabled();
  });

  it("ukończenie korzysta z istniejącej komendy i usuwa wiersz z Otwarte", async () => {
    const user = userEvent.setup();
    renderApp();
    const row = (await screen.findByRole("link", { name: "Spisać stałe koszty" })).closest("section") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Ukończ: Spisać stałe koszty" }));
    expect(await screen.findByText("Działanie ukończone.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Zmień status Działania" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Spisać stałe koszty" })).not.toBeInTheDocument();
  });

  it.each(["ukończenie", "zmiana statusu"])("utrzymuje miejsce na pogrupowanej liście po usunięciu wiersza: %s", async (operation) => {
    const state = structuredClone(emptyState);
    const action = { version: 1, detail: "", status: "ready" as const, position: 0, isNext: false, checklist: [] };
    state.actions = [
      { ...action, id: "action-a", title: "Poprzedni krok", pinnedToToday: false },
      { ...action, id: "action-b", title: "Wybrany krok", pinnedToToday: false },
      { ...action, id: "action-c", title: "Przypięty krok", pinnedToToday: true },
    ];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp();

    const trigger = await screen.findByRole("button", { name: "Ukończ: Wybrany krok" });
    const previousRow = screen.getByRole("link", { name: "Poprzedni krok" }).closest<HTMLElement>("[data-action-id]")!;
    const focusPrevious = vi.spyOn(previousRow, "focus");
    trigger.focus();
    if (operation === "ukończenie") {
      await user.keyboard("{Enter}");
    } else {
      await user.keyboard("{Shift>}{Enter}{/Shift}");
      const dialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
      await user.click(within(dialog).getByRole("button", { name: /Anulowane/ }));
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
    }

    await waitFor(() => expect(trigger).not.toBeInTheDocument());
    await waitFor(() => expect(previousRow).toHaveFocus(), { timeout: 1000 });
    expect(focusPrevious).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("kończy Działanie przez ikonę statusu i pozwala je przywrócić", async () => {
    const user = userEvent.setup();
    renderApp("/actions?view=overdue");
    const link = await screen.findByRole("link", { name: "Pobrać historię transakcji" });
    const row = link.closest("section") as HTMLElement;

    expect(within(row).queryByText("Do zrobienia")).not.toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Ukończ: Pobrać historię transakcji" }));
    expect(await screen.findByText("Działanie ukończone.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pobrać historię transakcji" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("link", { name: "Pobrać historię transakcji" })).toBeInTheDocument();
  });

  it("pokazuje tylko najnowszą zmianę statusu i cofa ją z komunikatu", async () => {
    const user = userEvent.setup();
    const { store } = renderApp();
    await user.click(await screen.findByRole("button", { name: "Ukończ: Spisać stałe koszty" }));
    expect(await screen.findByText("Działanie ukończone.")).toBeInTheDocument();

    const secondTitle = "Pobrać historię transakcji";
    (await screen.findByRole("button", { name: `Ukończ: ${secondTitle}` })).focus();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    const dialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
    await user.click(within(dialog).getByRole("button", { name: /Anulowane/ }));
    expect(await screen.findByText("Status zmieniono na „Anulowane”.")).toBeInTheDocument();
    expect(screen.queryByText("Działanie ukończone.")).not.toBeInTheDocument();

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("link", { name: secondTitle })).toBeInTheDocument();
    expect(store().state.actions.find((action) => action.title === "Spisać stałe koszty")?.status).toBe("completed");
  });

  it("przypina istniejące działanie z wiersza bez zmiany terminu i pozwala cofnąć obie zmiany", async () => {
    const user = userEvent.setup();
    const { store } = renderApp("/actions?view=overdue");
    const title = "Pobrać historię transakcji";
    const readAction = () => store().state.actions.find((action) => action.title === title);
    await user.click(await screen.findByRole("button", { name: `Przypnij do Startu: ${title}` }));
    const pinNotice = await screen.findByText("Działanie przypięte do Startu.");
    expect(readAction()).toMatchObject({ pinnedToToday: true, scheduledFor: "2026-08-01" });
    await user.click(within(pinNotice.closest("[role=status]") as HTMLElement).getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("button", { name: `Przypnij do Startu: ${title}` })).toBeInTheDocument();
    expect(readAction()).toMatchObject({ pinnedToToday: false, scheduledFor: "2026-08-01" });

    await user.click(screen.getByRole("button", { name: `Przypnij do Startu: ${title}` }));
    await user.click(await screen.findByRole("button", { name: `Odepnij od Startu: ${title}` }));
    const unpinNotice = await screen.findByText("Działanie odpięte od Startu.");
    await user.click(within(unpinNotice.closest("[role=status]") as HTMLElement).getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("button", { name: `Odepnij od Startu: ${title}` })).toBeInTheDocument();
    expect(readAction()).toMatchObject({ pinnedToToday: true, scheduledFor: "2026-08-01" });
  });

  it("pokazuje przypięte działanie z przyszłym terminem w szybkim widoku Na dziś", async () => {
    const state = structuredClone(demoState);
    state.actions = [{ ...state.actions[1]!, title: "Przypięte na później", pinnedToToday: true, scheduledFor: "2099-01-15" }];
    state.recurringActionTemplates = [];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole("button", { name: "Na dziś lub przypięte" }));
    const link = await screen.findByRole("link", { name: "Przypięte na później" });
    const row = link.closest("[data-action-id]") as HTMLElement;
    expect(row.closest("[data-schedule-group]")).toBeNull();
    expect(row.querySelector(".action-schedule")).toHaveTextContent("15 sty");
  });

  it("zachowuje fokus przy przenoszeniu przypinanego działania pomiędzy grupami", async () => {
    const state = structuredClone(demoState);
    const title = "Działanie bez terminu";
    state.actions = [{ ...state.actions[1]!, title, pinnedToToday: false, scheduledFor: undefined }];
    state.recurringActionTemplates = [];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp();

    const withoutDate = await screen.findByRole("region", { name: "Bez terminu" });
    within(withoutDate).getByRole("button", { name: `Przypnij do Startu: ${title}` }).focus();
    await user.keyboard("{Enter}");
    const today = await screen.findByRole("region", { name: "Przypięte do Startu" });
    await waitFor(() => expect(within(today).getByRole("button", { name: `Odepnij od Startu: ${title}` })).toHaveFocus());

    await user.keyboard("{Enter}");
    const restored = await screen.findByRole("region", { name: "Bez terminu" });
    await waitFor(() => expect(within(restored).getByRole("button", { name: `Przypnij do Startu: ${title}` })).toHaveFocus());
  });

  it("zmienia terminy zaznaczonych działań i ponawia wyłącznie niezapisane zmiany", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const action = state.actions[1]!;
    state.actions = [
      { ...action, id: "first", title: "Pierwsze zaległe", pinnedToToday: true },
      { ...action, id: "retry", title: "Drugie zaległe" },
      { ...action, id: "untouched", title: "Niezaznaczone" },
      { ...action, id: "blocked", title: "Zablokowane zaległe", status: "blocked", blocker: "Czekam na odpowiedź" },
    ];
    state.recurringActionTemplates = [];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const update = vi.fn((store: AppStore, id: string, changes: Parameters<AppStore["updateAction"]>[1], version?: number) => store.updateAction(id, changes, version));
    update.mockImplementationOnce((store, id, changes, version) => store.updateAction(id, changes, version))
      .mockRejectedValueOnce(new Error("Zapis chwilowo niedostępny."));
    const { store } = renderApp("/actions?schedule=overdue", false, (current) => ({ ...current, updateAction: (...args) => update(current, ...args) }));
    await user.click(await screen.findByRole("button", { name: "Zaznacz działania" }));
    expect(screen.getByRole("checkbox", { name: "Zaznacz: Zablokowane zaległe" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Zaznacz: Pierwsze zaległe" }));
    await user.click(screen.getByRole("checkbox", { name: "Zaznacz: Drugie zaległe" }));
    await user.click(screen.getByRole("button", { name: "Zmień termin" }));
    const dialog = screen.getByRole("dialog", { name: "Zmień termin zaległych działań" });
    fireEvent.change(within(dialog).getByLabelText("Nowy termin"), { target: { value: "2099-01-15" } });
    await user.click(within(dialog).getByRole("button", { name: "Zapisz termin" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Udało się zapisać 1 z 2 zmian.");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Drugie zaległe — Zapis chwilowo niedostępny.");
    await user.click(within(dialog).getByRole("button", { name: "Zapisz termin" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(update.mock.calls.map(([, id]) => id)).toEqual(["first", "retry", "retry"]);
    expect(store().state.actions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "first", scheduledFor: "2099-01-15", pinnedToToday: true }),
      expect.objectContaining({ id: "retry", scheduledFor: "2099-01-15" }),
      expect.objectContaining({ id: "untouched", scheduledFor: action.scheduledFor }),
      expect.objectContaining({ id: "blocked", scheduledFor: action.scheduledFor, status: "blocked" }),
    ]));
  });

  it("pomija tylko zaznaczone zaległe wystąpienie bez zmiany innych terminów rutyny", async () => {
    const user = userEvent.setup();
    const state = structuredClone(demoState);
    const action = state.actions[1]!;
    const recurringTemplateId = state.recurringActionTemplates[0]!.id;
    state.recurringActionTemplates[0]!.status = "paused";
    state.actions = [
      { ...action, id: "past", title: "Zaległe wystąpienie", recurringTemplateId, occurrenceDate: "2026-08-01" },
      { ...action, id: "past-other", title: "Zaległe wystąpienie", recurringTemplateId, occurrenceDate: "2026-08-02" },
      { ...action, id: "future", title: "Przyszłe wystąpienie", recurringTemplateId, occurrenceDate: "2099-01-15", scheduledFor: "2099-01-15" },
      { ...action, id: "future-moved", title: "Przyszłe wystąpienie przeniesione", recurringTemplateId, occurrenceDate: "2099-01-22" },
      { ...action, id: "single", title: "Jednorazowe zaległe" },
    ];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const { store } = renderApp("/actions?view=overdue");
    await user.click(await screen.findByRole("button", { name: "Zaznacz działania" }));
    expect(screen.getByRole("button", { name: "Ukończ: Zaległe wystąpienie, wystąpienie rutyny z 1 sierpnia 2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ukończ: Zaległe wystąpienie, wystąpienie rutyny z 2 sierpnia 2026" })).toBeInTheDocument();
    const firstOccurrence = screen.getByRole("checkbox", { name: "Zaznacz: Zaległe wystąpienie, wystąpienie rutyny z 1 sierpnia 2026" });
    const otherOccurrence = screen.getByRole("checkbox", { name: "Zaznacz: Zaległe wystąpienie, wystąpienie rutyny z 2 sierpnia 2026" });
    await user.click(firstOccurrence);
    expect(otherOccurrence).not.toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Zaznacz: Jednorazowe zaległe" }));
    await user.click(screen.getByRole("checkbox", { name: "Zaznacz: Przyszłe wystąpienie przeniesione, wystąpienie rutyny z 22 stycznia 2099" }));
    await user.click(screen.getByRole("button", { name: "Pomiń wystąpienia" }));
    const dialog = screen.getByRole("dialog", { name: "Pomiń zaległe wystąpienia rutyn" });
    expect(within(dialog).getByText("Zaznaczono 1 wystąpienie rutyny.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Pomiń wystąpienia" }));
    expect(await screen.findByText("Pominięto 1 wystąpienie rutyny.")).toBeInTheDocument();
    expect(firstOccurrence).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Zaznacz: Jednorazowe zaległe" })).toBeChecked();
    expect(store().state.actions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "past", status: "skipped" }),
      expect.objectContaining({ id: "past-other", status: "ready" }),
      expect.objectContaining({ id: "future", status: "ready", scheduledFor: "2099-01-15" }),
      expect.objectContaining({ id: "future-moved", status: "ready", scheduledFor: action.scheduledFor }),
      expect.objectContaining({ id: "single", status: "ready", scheduledFor: action.scheduledFor }),
    ]));
    expect(store().state.recurringActionTemplates).toEqual(state.recurringActionTemplates);
  });

  it("otwiera menu po przytrzymaniu wiersza i zwija je po wyborze statusu", async () => {
    const state = structuredClone(demoState);
    state.actions = [{ ...state.actions[1]!, id: "late-pinned", title: "Zaległy przypięty krok", pinnedToToday: true, scheduledFor: "2026-08-01" }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    localStorage.removeItem(`command-status-discovered:${demoUser.id}`);
    renderApp("/actions?view=overdue");
    const title = await screen.findByRole("link", { name: "Zaległy przypięty krok" });
    const hint = screen.getByText(/Kliknij kółko, aby ukończyć/);
    expect(hint).toBeVisible();
    const row = title.closest("section") as HTMLElement;
    expect(within(row).queryByRole("button", { name: "Więcej opcji: Zaległy przypięty krok" })).not.toBeInTheDocument();
    await user.pointer({ keys: "[MouseLeft>]", target: title });
    const dialog = await screen.findByRole("dialog", { name: "Zmień status Działania" });
    expect(hint).not.toBeInTheDocument();
    expect(dialog.parentElement).toHaveClass("action-status-menu-backdrop");
    const options = within(dialog).getByRole("group", { name: "Nowy status Działania" });
    expect(within(dialog).getByRole("heading", { name: "Zmień status Działania" })).toBeVisible();
    expect(within(dialog).getByText("Zaległy przypięty krok")).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Zamknij okno" })).toBeEnabled();
    const currentOption = within(options).getByRole("button", { pressed: true });
    expect(currentOption).toHaveTextContent("Aktualny");
    await user.pointer("[/MouseLeft]");
    expect(screen.getByTestId("location-address")).toHaveTextContent("/actions?view=overdue");
    expect(screen.queryByText("Działanie ukończone.")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /W trakcie testowania/ }));
    await waitFor(() => expect(dialog.parentElement).toHaveClass("action-status-menu-closing"));
    expect(currentOption).toHaveTextContent("Aktualny");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const trigger = await screen.findByRole("button", { name: "Ukończ: Zaległy przypięty krok", description: /Status: W trakcie testowania\./ });
    trigger.focus();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    const reopened = await screen.findByRole("dialog", { name: "Zmień status Działania" });
    expect(within(reopened).getByRole("button", { pressed: true })).toHaveTextContent("W trakcie testowania");
  });

  it("przywraca ukończone Działanie po kliknięciu ikony", async () => {
    const state = structuredClone(demoState);
    state.actions = [{ ...state.actions[1]!, status: "completed", completedAt: "2026-08-01T08:00:00.000Z" }];
    const title = state.actions[0]!.title;
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp("/actions?view=completed");
    await user.click(await screen.findByRole("button", { name: `Przywróć: ${title}` }));
    expect(await screen.findByText("Status zmieniono na „Do zrobienia”.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: title })).not.toBeInTheDocument();
  });

  it("anuluje pojedyncze Działanie, zachowuje rekord i pozwala je cofnąć", async () => {
    const state = structuredClone(demoState);
    state.actions = [{ ...state.actions[1]!, id: "late-cancel", title: "Anulowany krok", scheduledFor: "2026-08-01" }];
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    const user = userEvent.setup();
    renderApp("/actions?view=overdue");
    const row = (await screen.findByRole("link", { name: "Anulowany krok" })).closest("section") as HTMLElement;
    within(row).getByRole("button", { name: "Ukończ: Anulowany krok" }).focus();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    const dialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
    await user.click(within(dialog).getByRole("button", { name: /Anulowane/ }));
    expect(await screen.findByText("Status zmieniono na „Anulowane”.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Anulowany krok" })).not.toBeInTheDocument();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("link", { name: "Anulowany krok" })).toBeInTheDocument();
  });

  it("odnajduje highlight spoza pierwszej strony bez ręcznego paginowania", async () => {
    const state = structuredClone(demoState);
    state.actions = Array.from({ length: 31 }, (_, index) => ({ ...state.actions[1]!, id: `late-${index}`, title: `Zaległy ${index}`, scheduledFor: "2026-08-01", position: index }));
    localStorage.setItem("command-center-state-v1", JSON.stringify(state));
    renderApp("/actions?view=overdue&highlight=late-30");
    const link = await screen.findByRole("link", { name: "Zaległy 30" });
    const row = link.closest("section");
    await waitFor(() => expect(row).toHaveClass("navigation-card-highlight"));
    link.focus();
    expect(row).not.toHaveClass("navigation-card-highlight");
    expect(link).toHaveFocus();
  });

  it.each(["", "&highlight=action-budget-overdue"])("wraca ze szczegółu bez ponownego podświetlenia %s", async (suffix) => {
    const address = "/actions?view=overdue" + suffix;
    const user = userEvent.setup();
    renderApp(address);
    await user.click(await screen.findByRole("link", { name: "Pobrać historię transakcji" }));
    expect(await screen.findByRole("heading", { name: "Pobrać historię transakcji" }, { timeout: 5000 })).toBeInTheDocument();
    const contextNavigation = document.querySelector<HTMLElement>(".context-navigation")!;
    expect(within(contextNavigation).getByRole("link", { name: "Działania" })).toHaveAttribute("href", address);
    await user.click(within(contextNavigation).getByRole("link", { name: "Działania" }));
    expect(await screen.findByRole("heading", { name: "Działania" })).toBeInTheDocument();
    expect(screen.getByTestId("location-address")).toHaveTextContent(address);
    const row = (await screen.findByRole("link", { name: "Pobrać historię transakcji" })).closest("section");
    await waitFor(() => expect(row).toHaveFocus());
    expect(row).not.toHaveClass("navigation-card-highlight");
  });

  it("otwiera podgląd na desktopie bez opuszczania listy i przywraca fokus po Escape", async () => {
    enableDesktopPreview();
    const user = userEvent.setup();
    renderApp("/actions?view=overdue&project=area-finanse&other=keep");
    const title = await screen.findByRole("link", { name: "Pobrać historię transakcji" });
    const trigger = screen.getByRole("button", { name: "Podejrzyj działanie: Pobrać historię transakcji" });
    await user.click(trigger);

    const preview = await screen.findByRole("complementary", { name: "Pobrać historię transakcji" });
    expect(within(preview).getByText("Ostatnie trzy miesiące")).toBeInTheDocument();
    expect(within(preview).getByRole("heading", { name: "Pobrać historię transakcji" })).toHaveFocus();
    expect(screen.getByTestId("location-address")).toHaveTextContent("/actions?view=overdue&project=area-finanse&other=keep&preview=action-budget-overdue");
    expect(title).toHaveAttribute("href", "/actions/action-budget-overdue");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "Pobrać historię transakcji" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(screen.getByTestId("location-address")).toHaveTextContent("/actions?view=overdue&project=area-finanse&other=keep");
  });

  it("wraca z pełnego widoku do listy z wybranym podglądem i filtrami", async () => {
    enableDesktopPreview();
    const user = userEvent.setup();
    renderApp("/actions?view=overdue&project=area-finanse");
    await user.click(await screen.findByRole("button", { name: "Podejrzyj działanie: Pobrać historię transakcji" }));
    const preview = await screen.findByRole("complementary", { name: "Pobrać historię transakcji" });
    await user.click(within(preview).getByRole("link", { name: "Otwórz pełny widok" }));
    const contextNavigation = await screen.findByRole("navigation", { name: "Ścieżka kontekstu" });
    await user.click(within(contextNavigation).getByRole("link", { name: "Działania" }));
    expect(await screen.findByRole("complementary", { name: "Pobrać historię transakcji" })).toBeInTheDocument();
    expect(screen.getByTestId("location-address")).toHaveTextContent("/actions?view=overdue&project=area-finanse&preview=action-budget-overdue");
  });

  it("zmienia status w podglądzie i zamyka tylko dialog przy pierwszym Escape", async () => {
    enableDesktopPreview();
    const user = userEvent.setup();
    renderApp("/actions?view=overdue");
    await user.click(await screen.findByRole("button", { name: "Podejrzyj działanie: Pobrać historię transakcji" }));
    const preview = await screen.findByRole("complementary", { name: "Pobrać historię transakcji" });
    await user.click(within(preview).getByRole("button", { name: "Zmień status: Do zrobienia — Pobrać historię transakcji" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Zmień status Działania" })).not.toBeInTheDocument();
    expect(preview).toBeInTheDocument();

    await user.click(within(preview).getByRole("button", { name: "Zmień status: Do zrobienia — Pobrać historię transakcji" }));
    const dialog = screen.getByRole("dialog", { name: "Zmień status Działania" });
    await user.click(within(dialog).getByRole("button", { name: /W trakcie testowania/ }));
    expect(await within(preview).findByRole("button", { name: "Zmień status: W trakcie testowania — Pobrać historię transakcji" })).toBeInTheDocument();
    expect(screen.getByTestId("location-address")).toHaveTextContent("view=overdue&preview=action-budget-overdue");
  });

  it("ukończenie z podglądu usuwa wiersz z Otwarte i pozwala cofnąć zmianę", async () => {
    enableDesktopPreview();
    const user = userEvent.setup();
    renderApp("/actions?view=overdue");
    await user.click(await screen.findByRole("button", { name: "Podejrzyj działanie: Pobrać historię transakcji" }));
    const preview = await screen.findByRole("complementary", { name: "Pobrać historię transakcji" });
    expect(within(preview).queryByRole("button", { name: "Ukończ Działanie" })).toBeNull();
    await user.click(within(preview).getByRole("button", { name: /^Zmień status:/ }));
    await user.click(await screen.findByRole("button", { name: /^Ukończone/ }));
    expect(await screen.findByText("Działanie ukończone.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pobrać historię transakcji" })).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Pobrać historię transakcji" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("location-address")).not.toHaveTextContent("preview="));
    await user.click(screen.getByRole("button", { name: "Cofnij" }));
    expect(await screen.findByRole("link", { name: "Pobrać historię transakcji" })).toBeInTheDocument();
  });
});
