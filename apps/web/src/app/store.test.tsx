import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";
import { AuthContext, type AuthContextValue } from "../auth/auth-context";
import { demoState } from "../data/demo";
import { emptyState } from "../data/empty";
import { useStore } from "./useStore";
import { StoreProvider } from "./store";
import { usePersistentDraft } from "../hooks/usePersistentDraft";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

const repository = vi.hoisted(() => ({
  loadCaptureWorkspace: vi.fn(), loadSupabaseState: vi.fn(), captureRemote: vi.fn(), resolveInboxRemote: vi.fn(), startFocusRemote: vi.fn(),
  endFocusRemote: vi.fn(), recordLearningEvidenceRemote: vi.fn(), updateScratchpadRemote: vi.fn(),
  decideAIProposalRemote: vi.fn(), completeReviewRemote: vi.fn(), createProjectRemote: vi.fn(),
  createGoalRemote: vi.fn(), createLearningGoalRemote: vi.fn(), exportWorkspaceRemote: vi.fn(), setEntityVisibilityRemote: vi.fn(),
  setInboxStatusRemote: vi.fn(), releaseDueInboxItemsRemote: vi.fn(), setCommitmentStatusRemote: vi.fn(), setLearningGoalStatusRemote: vi.fn(),
  linkOpenActionRemote: vi.fn(), recordActionResultRemote: vi.fn(), updateActionRemote: vi.fn(), setActionStatusRemote: vi.fn(), undoActionCompletionRemote: vi.fn()
}));
vi.mock("../data/supabaseRepository", () => repository);
const goalReviewRepository = vi.hoisted(() => ({
  getLatestGoalReview: vi.fn(), requestGoalReview: vi.fn(), saveAIReviewSettings: vi.fn(), loadAction: vi.fn(), loadKnowledgeItems: vi.fn()
}));
vi.mock("../data/supabaseWorkspaceRepository", () => ({ createSupabaseWorkspaceRepository: () => goalReviewRepository }));

const auth: AuthContextValue = {
  mode: "supabase",
  user: { id: "user-1", email: "dev@example.com", name: "Dev" },
  loading: false,
  signIn: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), continueInDemo: vi.fn()
};

function renderStore(child: ReactNode, authValue = auth, queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(<QueryClientProvider client={queryClient}><AuthContext.Provider value={authValue}><StoreProvider>{child}</StoreProvider></AuthContext.Provider></QueryClientProvider>);
}

function Probe() {
  const store = useStore();
  const { state } = store;
  return <>
    <span>{state.workspaceId}</span><span>{state.inbox[0]?.content}</span><span>{state.projects.map((item) => item.name).join("|")}</span>
    <span>{state.learningGoals.map((item) => item.title).join("|")}</span>
    <span data-testid="inbox-status">{state.inbox.find((item) => item.id === "in-1")?.status}</span>
    <span data-testid="visibility-status">{state.knowledge.find((item) => item.id === "know-1")?.archivedAt ? "archived" : "active"}</span>
    <span data-testid="commitment-status">{state.projects.find((item) => item.id === "portfolio-v2")?.commitmentStatus}</span>
    <span data-testid="goal-status">{state.learningGoals.find((item) => item.id === "goal-ts-modeling")?.status}</span>
    <span data-testid="ai-status">{state.aiProposal}</span><span data-testid="review-status">{state.reviewCompletedAt ? "reviewed" : "not-reviewed"}</span>{Object.values(store.syncState.errors).map((error) => <span key={error}>{error}</span>)}
    <span data-testid="goal-review-id">{store.aiGoalReview?.reviewId ?? "none"}</span>
    <span data-testid="ai-window-days">{state.aiReviewSettings?.windowDays}</span>
    <button onClick={() => void store.requestGoalReview(false)}>GenerateGoalReview</button>
    <button onClick={() => void store.saveAIReviewSettings({ windowDays: 7, cacheHours: 24 })}>SaveGoalReviewSettings</button>
    <button onClick={() => void store.capture("Nowy zdalny capture").catch(() => undefined)}>Capture</button>
    <button onClick={() => void store.resolveInbox("in-1")}>Resolve</button>
    <button onClick={() => void store.setInboxStatus("in-1", "discarded").catch(() => undefined)}>InboxStatus</button>
    <button onClick={() => void store.setVisibility("knowledge", "know-1", "archived").catch(() => undefined)}>Visibility</button>
    <button onClick={() => void store.setCommitmentStatus("portfolio-v2", "released").catch(() => undefined)}>Commitment</button>
    <button onClick={() => void store.setLearningGoalStatus("goal-ts-modeling", "abandoned", "Zmiana kierunku").catch(() => undefined)}>GoalStatus</button>
    <button onClick={() => void store.createProject({ title: "Remote Project", outcome: "Outcome", technology: "React", firstWorkItemTitle: "Work", firstWorkItemDescription: "Detail", wipOverrideReason: "Świadomy wyjątek testowy" }).catch(() => undefined)}>Project</button>
    <button onClick={() => void store.createGoal({ title: "Early Goal", outcome: "Outcome" }).catch(() => undefined)}>UnifiedGoal</button>
    <button onClick={() => void store.createLearningGoal({ title: "Remote Goal", criterion: "Criterion", skill: "Skill" }).catch(() => undefined)}>Goal</button>
    <button onClick={() => void store.setAIProposal("approved")}>AI</button>
    <button onClick={() => void store.completeReview("Decision")}>Review</button>
    <button onClick={() => void store.exportData().catch(() => undefined)}>Export</button>
    <button onClick={() => void store.reload()}>Reload</button>
  </>;
}

function DirtyDraftProbe() {
  const store = useStore();
  const draft = usePersistentDraft("goal-edit", { text: "" }, 60_000, { targetId: "goal-1" });
  return <><input aria-label="Treść lokalnego szkicu" value={draft.value.text} onChange={(event) => draft.setValue({ text: event.target.value })} /><button onClick={() => void store.reload().catch(() => undefined)}>Odśwież</button></>;
}

function ActivePageProbe({ load }: { load: () => Promise<string> }) {
  useQuery({ queryKey: ["workspace-page", "inbox", "test"], queryFn: load });
  return null;
}

function ActionResultProbe() {
  const store = useStore();
  const [outcome, setOutcome] = useState("");
  return <>
    <span>{store.state.workspaceId}</span>
    <span data-testid="result-outcome">{outcome}</span>
    <span data-testid="result-link">{store.state.knowledgeLinks.find((link) => link.actionId === "completed-outside-page" && link.meaning === "result")?.knowledgeItemId}</span>
    <span data-testid="result-progress">{store.state.progressEntries.find((entry) => entry.actionId === "completed-outside-page")?.content}</span>
    <span data-testid="result-action-status">{store.state.actions.find((action) => action.id === "completed-outside-page")?.status}</span>
    <button onClick={() => void store.recordActionResult("completed-outside-page", { kind: "new", title: "Rezultat działania", detail: "Opis ze szkicu" }).then(setOutcome, (error: Error) => setOutcome(error.message))}>SaveResult</button>
    <button onClick={() => void store.reload().catch(() => undefined)}>RefreshResultWorkspace</button>
  </>;
}

describe("StoreProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.loadSupabaseState.mockReset();
    repository.releaseDueInboxItemsRemote.mockReset();
    repository.loadSupabaseState.mockResolvedValue({ ...structuredClone(demoState), workspaceId: "workspace-1", aiProposalId: "proposal-1" });
    repository.captureRemote.mockImplementation(async (_workspace: string, content: string) => ({ id: "server-item", kind: "text", content, createdAt: "2026-08-01T08:00:00Z", status: "unprocessed" }));
    repository.startFocusRemote.mockResolvedValue({ id: "server-session", startedAt: Date.now() });
    repository.exportWorkspaceRemote.mockResolvedValue({ format: "export" });
    repository.releaseDueInboxItemsRemote.mockResolvedValue(undefined);
    goalReviewRepository.getLatestGoalReview.mockReset().mockResolvedValue({ review: null, freshness: "none", checkedAt: "2026-09-25T10:00:00Z" });
    goalReviewRepository.requestGoalReview.mockReset();
    goalReviewRepository.saveAIReviewSettings.mockReset().mockResolvedValue({ windowDays: 7, cacheHours: 24 });
    goalReviewRepository.loadAction.mockReset();
    goalReviewRepository.loadKnowledgeItems.mockReset();
    repository.recordActionResultRemote.mockReset().mockResolvedValue(undefined);
  });

  it.each([30_000, 0])("chroni pełne dane przy powrocie z /capture (staleTime %i)", async (staleTime) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime } } });
    const full = {
      ...structuredClone(emptyState), workspaceId: "workspace-1", actions: demoState.actions.slice(0, 3),
      areas: Array.from({ length: 7 }, (_, index) => ({ ...demoState.areas[0], id: String(index) })),
      knowledgeLinks: [{ ...demoState.knowledgeLinks[1], areaId: "6" }]
    };
    const delayed = deferred<typeof full>();
    repository.loadSupabaseState.mockResolvedValueOnce(full).mockReturnValueOnce(delayed.promise);
    repository.loadCaptureWorkspace.mockResolvedValue({ ...emptyState, workspaceId: full.workspaceId });
    const frames: string[] = [];
    function Counts() {
      const { state } = useStore();
      const counts = [state.actions.length, state.areas.length, state.knowledgeLinks[0]?.areaId].join("/");
      frames.push(counts);
      return <span>{counts}</span>;
    }
    const tree = (captureOnly: boolean) => <QueryClientProvider client={client}><AuthContext.Provider value={auth}>
      <StoreProvider captureOnly={captureOnly}>{captureOnly ? <span>capture</span> : <Counts />}</StoreProvider>
    </AuthContext.Provider></QueryClientProvider>;
    const view = render(tree(false));
    await screen.findByText("3/7/6");
    frames.length = 0;
    view.rerender(tree(true));
    await screen.findByText("capture");
    view.rerender(tree(false));
    expect(screen.getByText("3/7/6")).toBeVisible();
    expect(new Set(frames)).toEqual(new Set(["3/7/6"]));
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(staleTime ? 1 : 2));
    delayed.resolve({ ...full });
    await waitFor(() => expect(client.isFetching()).toBe(0));
  });

  it("po bezpośrednim /capture czeka na pełny odczyt, pozwala ponowić i pokazuje puste konto", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    const workspace = { ...emptyState, workspaceId: "empty" };
    repository.loadCaptureWorkspace.mockResolvedValue(workspace);
    repository.loadSupabaseState.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ...workspace });
    const tree = (captureOnly: boolean) => <QueryClientProvider client={client}><AuthContext.Provider value={auth}>
      <StoreProvider captureOnly={captureOnly}><Probe /></StoreProvider>
    </AuthContext.Provider></QueryClientProvider>;
    const view = render(tree(true));
    await screen.findByText("empty");
    expect(repository.loadSupabaseState).not.toHaveBeenCalled();
    view.rerender(tree(false));
    expect(screen.queryByText("empty")).toBeNull();
    await screen.findByRole("alert");
    await userEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
    await screen.findByText("empty");
    expect(screen.getByTestId("inbox-status")).toBeEmptyDOMElement();
  });

  it("po zapisie w /capture odświeża świeżą Skrzynkę i zachowuje jeden wpis", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    const key = ["workspace-page", "inbox", "supabase", "workspace-1"];
    const workspace = { ...emptyState, workspaceId: "workspace-1" };
    const receipt = { ...demoState.inbox[0], id: "server-item", content: "Nowy zdalny capture" };
    repository.loadSupabaseState.mockResolvedValueOnce(workspace).mockResolvedValueOnce({ ...workspace, inbox: [receipt] });
    repository.captureRemote.mockResolvedValueOnce(receipt);
    const tree = (captureOnly: boolean) => <QueryClientProvider client={client}><AuthContext.Provider value={auth}>
      <StoreProvider captureOnly={captureOnly}><Probe /></StoreProvider>
    </AuthContext.Provider></QueryClientProvider>;
    const view = render(tree(false));
    await screen.findByText("workspace-1");
    client.setQueryData(key, []);
    view.rerender(tree(true));
    await userEvent.click(screen.getByText("Capture"));
    await screen.findByText(receipt.content);
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    view.rerender(tree(false));
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2));
    expect(repository.captureRemote).toHaveBeenCalledTimes(1);
    expect(screen.getByText(receipt.content)).toBeVisible();
  });

  it.each(["ready", "completed"])("sprawdza cel %s i wpis spoza pierwszych stron przy łączeniu", async status => {
    goalReviewRepository.loadAction.mockResolvedValue({ ...demoState.actions[0], id: "older-action", areaId: undefined, goalId: undefined, status });
    goalReviewRepository.loadKnowledgeItems.mockResolvedValue([{ id: "older-note", type: "note", title: "Starsza notatka", detail: "" }]);
    repository.linkOpenActionRemote.mockImplementation(async (_, id) => id);
    function Picker() {
      const { state, linkKnowledge } = useStore();
      const [result, setResult] = useState("");
      return <><span>{state.workspaceId}</span><button onClick={() => void linkKnowledge("older-note", { actionId: "older-action" }, "material", true)
        .then(() => setResult("linked")).catch(error => setResult(error.message))}>Link</button><span>{result}</span></>;
    }
    renderStore(<Picker />);
    await screen.findByText("workspace-1");
    await userEvent.click(screen.getByText("Link"));
    await screen.findByText(status === "ready" ? "linked" : "action_not_found");
    expect(goalReviewRepository.loadAction).toHaveBeenCalledWith("older-action", "workspace-1");
    expect(repository.linkOpenActionRemote).toHaveBeenCalledTimes(status === "ready" ? 1 : 0);
  });

  it("archives Knowledge outside the initial Workspace page", async () => {
    repository.setEntityVisibilityRemote.mockResolvedValue(undefined);
    goalReviewRepository.loadKnowledgeItems.mockResolvedValue([{ id: "older-note", type: "note", title: "Starsza notatka", detail: "Treść" }]);
    function ArchiveOlderNote() {
      const { state, setVisibility } = useStore();
      return <><span>{state.workspaceId}</span><button onClick={() => void setVisibility("knowledge", "older-note", "archived").catch(() => undefined)}>Archive older note</button></>;
    }
    renderStore(<ArchiveOlderNote />);
    await screen.findByText("workspace-1");
    await userEvent.click(screen.getByRole("button", { name: "Archive older note" }));
    await waitFor(() => expect(repository.setEntityVisibilityRemote).toHaveBeenCalledWith("older-note", "archived"), { timeout: 500 });
  });

  it("zapisuje rezultat ukończonego Działania spoza strony danych Workspace", async () => {
    goalReviewRepository.loadAction.mockResolvedValue({ ...demoState.actions[0], id: "completed-outside-page", status: "completed", completedAt: "2026-11-08T17:55:41Z" });
    const user = userEvent.setup();
    renderStore(<ActionResultProbe />);
    await screen.findByText("workspace-1");

    await user.click(screen.getByRole("button", { name: "SaveResult" }));

    await waitFor(() => expect(repository.recordActionResultRemote).toHaveBeenCalledWith("workspace-1", "completed-outside-page", { kind: "new", title: "Rezultat działania", detail: "Opis ze szkicu" }, expect.any(String), expect.any(String), expect.any(String)));
    expect(goalReviewRepository.loadAction).toHaveBeenCalledWith("completed-outside-page");
    expect(screen.getByTestId("result-link")).not.toBeEmptyDOMElement();
    expect(screen.getByTestId("result-progress")).toHaveTextContent("Rezultat: Rezultat działania");
    expect(screen.getByTestId("result-action-status")).toHaveTextContent("completed");
    expect(screen.getByTestId("result-outcome")).not.toHaveTextContent("action_not_found");
  });

  it("aktualizuje przypisanie historycznego Działania i jego szczegóły po zapisie", async () => {
    const action = { ...demoState.actions[0]!, id: "historical-edit", status: "completed", version: 7 };
    const changes = { areaId: null, goalId: null };
    goalReviewRepository.loadAction.mockResolvedValue(action);
    repository.updateActionRemote.mockResolvedValue(undefined);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function HistoricalEditor() {
      const { updateAction } = useStore();
      return <button onClick={() => void updateAction(action.id, changes, action.version)}>Zdejmij przypisanie</button>;
    }
    renderStore(<HistoricalEditor />, auth, client);
    await userEvent.setup().click(await screen.findByRole("button", { name: "Zdejmij przypisanie" }));
    await waitFor(() => expect(client.getQueryData(["workspace-action", "supabase", "workspace-1", action.id])).toMatchObject({
      id: action.id, status: "completed", version: 8, areaId: undefined, goalId: undefined,
    }));
    expect(goalReviewRepository.loadAction).toHaveBeenCalledWith(action.id, "workspace-1");
    expect(repository.updateActionRemote).toHaveBeenCalledWith(action.id, 7, changes);
  });

  it.each([
    ["cancelled", false],
    ["completed", false],
    ["completed", true],
  ] as const)("cofa status %s po wypadnięciu Działania z migawki Workspace (samodzielne: %s)", async (status, standalone) => {
    const fixture = demoState.actions[0]!;
    const original = {
      ...fixture,
      id: "action-outside-snapshot",
      goalId: standalone ? undefined : fixture.goalId,
      isNext: !standalone && fixture.isNext,
      status: "ready" as const,
      version: 7,
    };
    const changed = { ...original, status, version: 8 };
    const restored = { ...original, version: 9 };
    let remoteAction: typeof original | typeof changed = original;
    const undoCompletion = { actionId: original.id, goalId: original.goalId, expectedVersion: 8, restoreStatus: original.status, restoreIsNext: original.isNext, commandId: "undo-completion" };
    repository.loadSupabaseState.mockImplementation(async () => ({
      ...structuredClone(demoState),
      workspaceId: "workspace-1",
      actions: remoteAction.status === "ready" ? [remoteAction] : [],
    }));
    // The detail RPC returns JSON null for an unassigned group.
    goalReviewRepository.loadAction.mockImplementation(async () => ({ ...remoteAction, goalId: remoteAction.goalId ?? null }));
    repository.setActionStatusRemote.mockImplementation(async (_id, _version, nextStatus) => {
      remoteAction = nextStatus === status ? changed : restored;
    });
    repository.undoActionCompletionRemote.mockImplementation(async () => { remoteAction = restored; });

    function StatusEditor() {
      const store = useStore();
      const [outcome, setOutcome] = useState("");
      return <>
        <output data-testid="status">{store.state.actions.find((item) => item.id === original.id)?.status ?? "poza migawką"}</output>
        <output data-testid="undo-outcome">{outcome}</output>
        <button onClick={() => void store.setActionStatus(original.id, status, undefined, original.version)}>Zmień status</button>
        <button onClick={() => void store.reload()}>Odśwież</button>
        <button onClick={() => {
          const undo = status === "completed" ? store.undoActionCompletion(undoCompletion) : store.setActionStatus(original.id, "ready", undefined, 8, null);
          void undo.then(() => setOutcome("cofnięto"), (error: Error) => setOutcome(error.message));
        }}>Cofnij status</button>
      </>;
    }

    const user = userEvent.setup();
    renderStore(<StatusEditor />);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("ready"));
    await user.click(screen.getByRole("button", { name: "Zmień status" }));
    await waitFor(() => expect(repository.setActionStatusRemote).toHaveBeenCalledWith(original.id, 7, status, undefined));
    await user.click(screen.getByRole("button", { name: "Odśwież" }));
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("poza migawką"));

    await user.click(screen.getByRole("button", { name: "Cofnij status" }));
    await waitFor(() => expect(screen.getByTestId("undo-outcome")).toHaveTextContent("cofnięto"));
    expect(screen.getByTestId("status")).toHaveTextContent("ready");
    expect(goalReviewRepository.loadAction).toHaveBeenCalledWith(original.id, "workspace-1");
    if (status === "completed") expect(repository.undoActionCompletionRemote).toHaveBeenCalledWith(undoCompletion);
    else expect(repository.setActionStatusRemote).toHaveBeenLastCalledWith(original.id, 8, "ready", undefined, null);
  });

  it("utrzymuje zapis rezultatu podczas odświeżenia strony bez tego Działania", async () => {
    goalReviewRepository.loadAction.mockResolvedValue({ ...demoState.actions[0], id: "completed-outside-page", status: "completed" });
    const save = deferred<void>();
    repository.recordActionResultRemote.mockReturnValue(save.promise);
    const user = userEvent.setup();
    renderStore(<ActionResultProbe />);
    await screen.findByText("workspace-1");
    await user.click(screen.getByRole("button", { name: "SaveResult" }));
    await waitFor(() => expect(repository.recordActionResultRemote).toHaveBeenCalledTimes(1));
    const resultId = screen.getByTestId("result-link").textContent;
    const reads = repository.loadSupabaseState.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "RefreshResultWorkspace" }));

    await waitFor(() => expect(repository.loadSupabaseState.mock.calls.length).toBeGreaterThan(reads));
    expect(screen.getByTestId("result-link")).toHaveTextContent(resultId!);
    expect(screen.getByTestId("result-progress")).toHaveTextContent("Rezultat: Rezultat działania");
    save.resolve();
    await waitFor(() => expect(screen.getByTestId("result-outcome")).toHaveTextContent(resultId!));
    expect(repository.recordActionResultRemote).toHaveBeenCalledTimes(1);
  });

  it("wycofuje rezultat po błędzie zapisu bez cofania ukończenia Działania", async () => {
    goalReviewRepository.loadAction.mockResolvedValue({ ...demoState.actions[0], id: "completed-outside-page", status: "completed" });
    repository.recordActionResultRemote.mockRejectedValue(new Error("result_save_failed"));
    const user = userEvent.setup();
    renderStore(<ActionResultProbe />);
    await screen.findByText("workspace-1");

    await user.click(screen.getByRole("button", { name: "SaveResult" }));

    await waitFor(() => expect(screen.getByTestId("result-outcome")).toHaveTextContent("result_save_failed"));
    expect(screen.getByTestId("result-link")).toBeEmptyDOMElement();
    expect(screen.getByTestId("result-progress")).toBeEmptyDOMElement();
    expect(screen.getByTestId("result-action-status")).toHaveTextContent("completed");
  });

  it("odrzuca rezultat niedostępnego Działania bez wysyłania zapisu", async () => {
    goalReviewRepository.loadAction.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderStore(<ActionResultProbe />);
    await screen.findByText("workspace-1");

    await user.click(screen.getByRole("button", { name: "SaveResult" }));

    await waitFor(() => expect(screen.getByTestId("result-outcome")).toHaveTextContent("action_not_found"));
    expect(goalReviewRepository.loadAction).toHaveBeenCalledWith("completed-outside-page");
    expect(repository.recordActionResultRemote).not.toHaveBeenCalled();
    expect(screen.getByTestId("result-link")).toBeEmptyDOMElement();
  });

  it("ładuje prywatny Workspace i zapisuje capture przez repozytorium", async () => {
    const user = userEvent.setup();
    renderStore(<Probe />);
    expect(await screen.findByText("workspace-1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Capture" }));
    await waitFor(() => expect(repository.captureRemote).toHaveBeenCalledWith("workspace-1", "Nowy zdalny capture", "text", expect.any(String)));
    expect(await screen.findByText("Nowy zdalny capture")).toBeInTheDocument();
  });

  it("wykonuje zdalne komendy projektu, grupy, Inboxu, Focus, AI, Review i eksportu", async () => {
    const user = userEvent.setup();
    renderStore(<Probe />);
    await screen.findByText("workspace-1");
    for (const name of ["Resolve", "InboxStatus", "Visibility", "Commitment", "GoalStatus", "Project", "Goal", "AI", "Review", "Export", "Reload"]) await user.click(screen.getByRole("button", { name }));
    await waitFor(() => {
      expect(repository.resolveInboxRemote).toHaveBeenCalledWith("in-1");
      expect(repository.setInboxStatusRemote).toHaveBeenCalledWith("in-1", "discarded", undefined, undefined);
      expect(repository.setEntityVisibilityRemote).toHaveBeenCalledWith("know-1", "archived");
      expect(repository.setCommitmentStatusRemote).toHaveBeenCalledWith("portfolio-v2", "released");
      expect(repository.setLearningGoalStatusRemote).toHaveBeenCalledWith("goal-ts-modeling", "abandoned", "Zmiana kierunku");
      expect(repository.createProjectRemote).toHaveBeenCalled();
      expect(repository.createLearningGoalRemote).toHaveBeenCalled();
      expect(repository.decideAIProposalRemote).toHaveBeenCalledWith("proposal-1", "approved");
      expect(repository.completeReviewRemote).toHaveBeenCalledWith("workspace-1", "Decision", {}, 1, undefined, undefined);
      expect(repository.exportWorkspaceRemote).toHaveBeenCalledWith("workspace-1");
    });
  });

  it("wycofuje optymistyczny projekt i pokazuje błąd po odrzuceniu komendy", async () => {
    repository.createProjectRemote.mockRejectedValueOnce(new Error("wip_limit_reached"));
    const user = userEvent.setup();
    renderStore(<Probe />);
    await screen.findByText("workspace-1");
    await user.click(screen.getByRole("button", { name: "Project" }));
    await waitFor(() => expect(screen.getByText("wip_limit_reached")).toBeInTheDocument());
    expect(screen.queryByText(/Remote Project/)).not.toBeInTheDocument();
  });

  it("odświeża brakujący kontekst Workspace przed utworzeniem grupy", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(["workspace-state", "user-1"], structuredClone(emptyState));
    const user = userEvent.setup();
    renderStore(<Probe />, auth, queryClient);

    await user.click(screen.getByRole("button", { name: "UnifiedGoal" }));

    await waitFor(() => expect(repository.createGoalRemote).toHaveBeenCalledWith(
      "workspace-1",
      expect.any(String),
      undefined,
      expect.objectContaining({ title: "Early Goal", outcome: "Outcome" }),
      [],
      expect.any(String),
      []
    ));
    expect(screen.queryByText("Brak aktywnej przestrzeni pracy.")).not.toBeInTheDocument();
  });

  it("wycofuje optymistyczne zmiany Capture, Inboxu, AI i Review po błędach synchronizacji", async () => {
    const user = userEvent.setup();
    renderStore(<Probe />);
    await screen.findByText("workspace-1");

    repository.captureRemote.mockRejectedValueOnce(new Error("capture_failed"));
    await user.click(screen.getByRole("button", { name: "Capture" }));
    await screen.findByText("capture_failed");
    expect(screen.queryByText("Nowy zdalny capture")).not.toBeInTheDocument();

    repository.resolveInboxRemote.mockRejectedValueOnce(new Error("resolve_failed"));
    await user.click(screen.getByRole("button", { name: "Resolve" }));
    await screen.findByText("resolve_failed");
    expect(screen.getByTestId("inbox-status")).toHaveTextContent("unprocessed");

    repository.decideAIProposalRemote.mockRejectedValueOnce(new Error("ai_failed"));
    await user.click(screen.getByRole("button", { name: "AI" }));
    await screen.findByText("ai_failed");
    expect(screen.getByTestId("ai-status")).toHaveTextContent("pending");

    repository.completeReviewRemote.mockRejectedValueOnce(new Error("review_failed"));
    await user.click(screen.getByRole("button", { name: "Review" }));
    await screen.findByText("review_failed");
    expect(screen.getByTestId("review-status")).toHaveTextContent("not-reviewed");
  });

  it("wycofuje odwracalne statusy po błędzie repozytorium", async () => {
    repository.setInboxStatusRemote.mockRejectedValueOnce(new Error("inbox_status_failed"));
    repository.setEntityVisibilityRemote.mockRejectedValueOnce(new Error("visibility_failed"));
    repository.setCommitmentStatusRemote.mockRejectedValueOnce(new Error("commitment_failed"));
    repository.setLearningGoalStatusRemote.mockRejectedValueOnce(new Error("goal_status_failed"));
    const user = userEvent.setup();
    renderStore(<Probe />);
    await screen.findByText("workspace-1");

    await user.click(screen.getByRole("button", { name: "InboxStatus" }));
    await waitFor(() => expect(screen.getByTestId("inbox-status")).toHaveTextContent("unprocessed"));
    await user.click(screen.getByRole("button", { name: "Visibility" }));
    await waitFor(() => expect(screen.getByTestId("visibility-status")).toHaveTextContent("active"));
    await user.click(screen.getByRole("button", { name: "Commitment" }));
    await waitFor(() => expect(screen.getByTestId("commitment-status")).toHaveTextContent("active"));
    await user.click(screen.getByRole("button", { name: "GoalStatus" }));
    await waitFor(() => expect(screen.getByTestId("goal-status")).toHaveTextContent("shaped"));
  });

  it("pokazuje ekran odzyskiwalnego błędu ładowania Workspace", async () => {
    repository.loadSupabaseState.mockRejectedValue(new Error("Brak połączenia"));
    const user = userEvent.setup();
    renderStore(<Probe />);
    expect(await screen.findByRole("heading", { name: "Nie udało się otworzyć przestrzeni pracy" })).toBeInTheDocument();
    expect(screen.getByText("Brak połączenia")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
    expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2);
  });

  it("odtwarza bezpieczne demo po uszkodzeniu lokalnego cache", async () => {
    localStorage.setItem("command-center-state-v1", "{broken-json");
    renderStore(<Probe />, { ...auth, mode: "demo", user: { id: "demo", email: "demo@example.com", name: "Demo" } });
    expect(screen.getByText(/FinTrack API/)).toBeInTheDocument();
  });

  it("ręczny refresh przed progiem i równoczesne triggery wykonują jeden odczyt", async () => {
    const initial = { ...structuredClone(demoState), workspaceId: "workspace-1" };
    const updated = { ...structuredClone(initial), inbox: [{ ...initial.inbox[0], content: "Zmiana z drugiego klienta" }, ...initial.inbox.slice(1)] };
    const refresh = deferred<typeof updated>();
    repository.loadSupabaseState.mockReset();
    repository.loadSupabaseState.mockResolvedValueOnce(initial).mockImplementationOnce(() => refresh.promise);
    const user = userEvent.setup();
    renderStore(<Probe />);
    await screen.findByText("workspace-1");

    await user.click(screen.getByRole("button", { name: "Reload" }));
    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2));
    refresh.resolve(updated);
    expect(await screen.findByText("Zmiana z drugiego klienta")).toBeInTheDocument();
  });

  it("nie uruchamia automatycznego pełnego refetchu dla wyniku starszego od zapisu", async () => {
    const initial = { ...structuredClone(demoState), workspaceId: "workspace-1" };
    const staleRead = deferred<typeof initial>();
    const pendingCapture = deferred<Awaited<ReturnType<typeof repository.captureRemote>>>();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    repository.loadSupabaseState.mockReset()
      .mockResolvedValueOnce(initial)
      .mockImplementationOnce(() => staleRead.promise)
      .mockResolvedValue(initial);
    repository.captureRemote.mockImplementationOnce(() => pendingCapture.promise);
    const user = userEvent.setup();

    renderStore(<Probe />, auth, queryClient);
    await screen.findByText("workspace-1");
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(1));
    void queryClient.invalidateQueries({ queryKey: ["workspace-state", "user-1"] });
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole("button", { name: "Capture" }));
    await waitFor(() => expect(repository.captureRemote).toHaveBeenCalled());

    staleRead.resolve(structuredClone(initial));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Nowy zdalny capture")).toBeInTheDocument();

    pendingCapture.resolve({ id: "server-item", kind: "text", content: "Nowy zdalny capture", createdAt: "2026-09-13T06:00:00.000Z", status: "unprocessed" });
  });

  it("nie omija limitu odświeżania po zdarzeniu online", async () => {
    renderStore(<Probe />);
    await screen.findByText("workspace-1");
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(1));

    window.dispatchEvent(new Event("online"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.loadSupabaseState).toHaveBeenCalledTimes(1);
  });

  it("nie zapętla automatycznego uwalniania Inboxu po błędzie zapisu", async () => {
    const initial = { ...structuredClone(demoState), workspaceId: "workspace-1" };
    initial.inbox = [{
      id: "due-inbox",
      kind: "text",
      content: "Odłożone przechwycenie",
      createdAt: "2026-09-11T08:00:00.000Z",
      status: "snoozed",
      snoozedUntil: "2026-09-12T08:00:00.000Z"
    }];
    repository.loadSupabaseState.mockResolvedValue(initial);
    repository.releaseDueInboxItemsRemote.mockRejectedValueOnce(new Error("temporary_failure"));

    renderStore(<Probe />);
    await waitFor(() => expect(repository.releaseDueInboxItemsRemote).toHaveBeenCalled(), { timeout: 5_000 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.releaseDueInboxItemsRemote).toHaveBeenCalledTimes(1);
  });

  it("odświeża aktywne zapytanie strony tylko raz przy ręcznym reloadzie", async () => {
    repository.loadSupabaseState.mockImplementation(async () => ({ ...structuredClone(demoState), workspaceId: "workspace-1", aiProposalId: "proposal-1" }));
    const pageRead = vi.fn().mockResolvedValue("page");
    const user = userEvent.setup();
    renderStore(<><Probe /><ActivePageProbe load={pageRead} /></>);
    await screen.findByText("workspace-1");
    await waitFor(() => expect(pageRead).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    pageRead.mockClear();

    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(pageRead).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(pageRead).toHaveBeenCalledTimes(1);
  });

  it("ponawia odczyt po wyścigu read/write i zachowuje zmianę optymistyczną", async () => {
    const initial = { ...structuredClone(demoState), workspaceId: "workspace-1" };
    const staleRead = deferred<typeof initial>();
    const fresh = { ...structuredClone(initial), inbox: [{ id: "server-item", kind: "text" as const, content: "Zapis klienta A", createdAt: "2026-09-08T10:00:00.000Z", status: "unprocessed" as const }, ...initial.inbox] };
    const freshRead = deferred<typeof fresh>();
    const pendingCapture = deferred<Awaited<ReturnType<typeof repository.captureRemote>>>();
    repository.loadSupabaseState.mockReset();
    repository.loadSupabaseState.mockResolvedValueOnce(initial).mockImplementationOnce(() => staleRead.promise).mockImplementationOnce(() => freshRead.promise);
    repository.captureRemote.mockImplementationOnce(() => pendingCapture.promise);
    const user = userEvent.setup();
    renderStore(<Probe />);
    await screen.findByText("workspace-1");

    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole("button", { name: "Capture" }));
    await waitFor(() => expect(repository.captureRemote).toHaveBeenCalled());
    staleRead.resolve(initial);
    expect(await screen.findByText("Nowy zdalny capture")).toBeInTheDocument();
    pendingCapture.resolve({ id: "server-item", kind: "text", content: "Zapis klienta A", createdAt: "2026-09-08T10:00:00.000Z", status: "unprocessed" });
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(3));
    freshRead.resolve(fresh);
    expect(await screen.findByText("Zapis klienta A")).toBeInTheDocument();
    expect(screen.queryByText("Nowy zdalny capture")).not.toBeInTheDocument();
  });

  it("nie narusza treści dirty form podczas ręcznego odświeżenia", async () => {
    const initial = { ...structuredClone(demoState), workspaceId: "workspace-1" };
    const updated = { ...structuredClone(initial), inbox: [{ ...initial.inbox[0], content: "Odświeżone dane" }, ...initial.inbox.slice(1)] };
    repository.loadSupabaseState.mockReset().mockResolvedValueOnce(initial).mockResolvedValueOnce(updated);
    const user = userEvent.setup();
    renderStore(<DirtyDraftProbe />);
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(1));
    const input = screen.getByRole("textbox", { name: "Treść lokalnego szkicu" });
    await user.type(input, "Nie zgubić tego wpisu");
    await user.click(screen.getByRole("button", { name: "Odśwież" }));
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledTimes(2));
    expect(input).toHaveValue("Nie zgubić tego wpisu");
  });

  it("ignoruje spóźnioną odpowiedź poprzedniego Usera po zmianie sesji", async () => {
    const oldRead = deferred<typeof demoState>();
    const nextState = { ...structuredClone(demoState), workspaceId: "workspace-2", inbox: [{ ...demoState.inbox[0], content: "Dane drugiego Usera" }, ...demoState.inbox.slice(1)] };
    repository.loadSupabaseState.mockReset().mockImplementation((userId: string) => userId === "user-1" ? oldRead.promise : Promise.resolve(nextState));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const firstAuth = { ...auth, user: { id: "user-1", email: "one@example.com", name: "One" } };
    const secondAuth = { ...auth, user: { id: "user-2", email: "two@example.com", name: "Two" } };
    const view = renderStore(<Probe />, firstAuth, queryClient);
    await waitFor(() => expect(repository.loadSupabaseState).toHaveBeenCalledWith("user-1"));
    view.rerender(<QueryClientProvider client={queryClient}><AuthContext.Provider value={secondAuth}><StoreProvider><Probe /></StoreProvider></AuthContext.Provider></QueryClientProvider>);
    expect(await screen.findByText("workspace-2")).toBeInTheDocument();
    oldRead.resolve({ ...structuredClone(demoState), workspaceId: "workspace-1", inbox: [{ ...demoState.inbox[0], content: "Stare dane Usera" }, ...demoState.inbox.slice(1)] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText("Stare dane Usera")).not.toBeInTheDocument();
    expect(screen.getByText("Dane drugiego Usera")).toBeInTheDocument();
  });

  it("nie pokazuje wyniku AI ani nie zapisuje ustawień starej sesji po zmianie Usera", async () => {
    const oldGeneration = deferred<{ reviewId: string; windowDays: number }>();
    const oldSettings = deferred<{ windowDays: 7; cacheHours: 24 }>();
    goalReviewRepository.requestGoalReview.mockReturnValue(oldGeneration.promise);
    goalReviewRepository.saveAIReviewSettings.mockReturnValue(oldSettings.promise);
    repository.loadSupabaseState.mockImplementation((userId: string) => Promise.resolve({ ...structuredClone(demoState), workspaceId: userId === "user-1" ? "workspace-1" : "workspace-2" }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const firstAuth = { ...auth, user: { id: "user-1", email: "one@example.com", name: "One" } };
    const secondAuth = { ...auth, user: { id: "user-2", email: "two@example.com", name: "Two" } };
    const view = renderStore(<Probe />, firstAuth, queryClient);
    await screen.findByText("workspace-1");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "GenerateGoalReview" }));
    await user.click(screen.getByRole("button", { name: "SaveGoalReviewSettings" }));
    await waitFor(() => expect(goalReviewRepository.requestGoalReview).toHaveBeenCalledWith("workspace-1", false));
    await waitFor(() => expect(goalReviewRepository.saveAIReviewSettings).toHaveBeenCalledWith("workspace-1", { windowDays: 7, cacheHours: 24 }));
    view.rerender(<QueryClientProvider client={queryClient}><AuthContext.Provider value={secondAuth}><StoreProvider><Probe /></StoreProvider></AuthContext.Provider></QueryClientProvider>);
    await screen.findByText("workspace-2");
    oldGeneration.resolve({ reviewId: "old-private-review", windowDays: 28 });
    oldSettings.resolve({ windowDays: 7, cacheHours: 24 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId("goal-review-id")).toHaveTextContent("none");
    expect(screen.getByTestId("ai-window-days")).toHaveTextContent("28");
  });
});
