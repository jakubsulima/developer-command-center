import { AppLoading } from "../auth/AuthRoot";
import { t } from "../i18n/language";
import { getSupabase } from "../lib/supabase";
import { workspaceWeekBounds } from "../domain/activity";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import { demoState, normalizeDemoWorkspace } from "../data/demo";
import { emptyState } from "../data/empty";
import { createLocalWorkspaceRepository } from "../data/localWorkspaceRepository";
import { executeDomainCommand, type DomainCommand, type InboxTriageIntent } from "../domain/commands";
import { migrateLegacyWorkspaceState } from "../domain/goals";
import { materializeRecurringActions } from "../domain/recurrence";
import { normalizeCapture } from "../domain/capture";
import { releaseDueInboxItems } from "../domain/inbox";
import type { ActionResultInput, AppState, CreateKnowledgeInput, GoalAction, InboxItem, NewLearningGoalInput, NewProjectInput, ProjectPreset } from "../domain/types";
import { StoreContext, type AppStore, type CreatedProjectReference, type WeeklyReviewSaveMetadata } from "./store-context";
import { WorkspaceMutationCoordinator } from "./workspaceMutationCoordinator";
import { WorkspaceDataFreshness, type WorkspaceFreshnessState } from "./workspaceDataFreshness";
import { markStartupPhase, recordStartupTiming } from "../lib/startupMetrics";
import type { AIGoalReview } from "../domain/aiGoalReview";
import { AIGoalReviewError } from "../domain/aiGoalReview";
import type { AIGoalReviewFreshness } from "../domain/aiGoalReview";
import { AppErrorReporter } from "../lib/appErrorReporter";
import type { AIInboxTriageFeedbackRating } from "../domain/aiInboxTriage";
import { decodeAIReviewSettings, type AIReviewSettings } from "../domain/aiReviewSettings";

const STORAGE_KEY = "command-center-state-v1";
const loadRepository = () => import("../data/supabaseRepository");

type MutationScope = { collection: keyof AppState; ids: string[] };

function operationTypeFromMutationKey(key: string) {
  const type = key.split(":", 1)[0]?.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return type || "workspace";
}

function actionMutationLane(actionId: string, goalId?: string) {
  return goalId ? `goal:${goalId}:actions` : `action:${actionId}`;
}

function withActionIfMissing(state: AppState, action?: GoalAction) {
  return action && !state.actions.some((item) => item.id === action.id)
    ? { ...state, actions: [...state.actions, action] }
    : state;
}

function restoreMutationScopes(current: AppState, previous: AppState, scopes: MutationScope[]) {
  let next = current;
  for (const scope of scopes) {
    const ids = new Set(scope.ids);
    const previousItems = previous[scope.collection];
    const currentItems = current[scope.collection];
    if (!Array.isArray(previousItems) || !Array.isArray(currentItems)) continue;
    const previousById = new Map((previousItems as Array<{ id: string }>).map((item) => [item.id, item]));
    const currentIds = new Set((currentItems as Array<{ id: string }>).map((item) => item.id));
    next = {
      ...next,
      [scope.collection]: [
        ...(currentItems as Array<{ id: string }>)
          .filter((item) => !ids.has(item.id) || previousById.has(item.id))
          .map((item) => ids.has(item.id) ? previousById.get(item.id) ?? item : item),
        ...(previousItems as Array<{ id: string }>).filter((item) => ids.has(item.id) && !currentIds.has(item.id))
      ]
    } as AppState;
  }
  return next;
}

function runScopedCommand(
  coordinator: WorkspaceMutationCoordinator<AppState>,
  getState: () => AppState,
  key: string,
  command: Parameters<typeof executeDomainCommand>[1],
  scopes: MutationScope[],
  persist: () => Promise<void>,
  prepare = (state: AppState) => state,
  waitForConfirmation = false
) {
  let previous: AppState;
  let confirmed = false;
  return coordinator.run({
    key,
    apply: () => {
      previous = getState();
      const nextState = executeDomainCommand(prepare(previous), command);
      if (waitForConfirmation) return { nextState: previous, rollback: (current: AppState) => current };
      return {
        nextState,
        rollback: (current) => restoreMutationScopes(current, previous, scopes),
        reapply: (fresh) => executeDomainCommand(prepare(fresh), command)
      };
    },
    persist: waitForConfirmation ? async () => { await persist(); confirmed = true; } : persist,
    reconcile: waitForConfirmation ? async () => {
      if (!confirmed) return;
      return executeDomainCommand(prepare(getState()), command);
    } : undefined
  });
}


function cloneDemoState() {
  return normalizeDemoWorkspace(structuredClone(demoState));
}

function localGoalReviewSourceSignature(state: AppState) {
  return JSON.stringify({
    goals: state.goals.filter((goal) => goal.status === "active" && goal.visibility === "active"),
    criteria: state.goalCriteria,
    actions: state.actions.filter((action) => action.goalId),
    progress: state.progressEntries.slice(0, 250)
  });
}

function loadDemoState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return cloneDemoState();
    const parsed = JSON.parse(saved) as Partial<AppState>;
    const demo = cloneDemoState();
    return normalizeDemoWorkspace({
      ...demo,
      ...parsed,
      knowledge: parsed.knowledge ?? [],
      learningGoals: parsed.learningGoals ?? [],
      reviews: parsed.reviews ?? [],
      aiProposals: parsed.aiProposals ?? [],
      aiExecutions: parsed.aiExecutions ?? [],
      focusSessions: parsed.focusSessions ?? [],
      projects: (parsed.projects ?? demo.projects).map((project) => ({ ...project, commitmentStatus: project.commitmentStatus ?? "active" })),
      aiReviewSettings: decodeAIReviewSettings(parsed.aiReviewSettings)
    });
  } catch {
    return cloneDemoState();
  }
}

export function StoreProvider({ children, captureOnly = false }: { children: ReactNode; captureOnly?: boolean }) {
  const { mode, user } = useAuth();
  const queryClient = useQueryClient();
  const identityKey = `${mode}:${user?.id ?? "anonymous"}`;
  const legacyMigrationRef = useRef(mode === "demo" && Boolean(localStorage.getItem(STORAGE_KEY)));
  const [state, setState] = useState<AppState>(() => mode === "demo" ? loadDemoState() : structuredClone(emptyState));
  const stateRef = useRef(state);
  stateRef.current = state;
  const [localHydrated, setLocalHydrated] = useState(legacyMigrationRef.current);
  const localRepository = useMemo(() => createLocalWorkspaceRepository(), []);
  const mutationCoordinator = useMemo(() => new WorkspaceMutationCoordinator<AppState>({
    getState: () => stateRef.current,
    setState: (next) => {
      stateRef.current = next;
      setState(next);
    },
    onError: (key, error) => AppErrorReporter.report(error, "mutation", { operationType: operationTypeFromMutationKey(key) })
  }), []);
  const [dataFreshness, setDataFreshness] = useState<WorkspaceFreshnessState>({ status: "idle" });
  const freshness = useMemo(() => new WorkspaceDataFreshness({ onChange: setDataFreshness }), []);
  const identityRef = useRef(identityKey);
  const readMetadataRef = useRef(new WeakMap<object, { identityKey: string; writeRevision: number }>());
  const appliedSnapshotsRef = useRef(new WeakSet<object>());
  const syncState = useSyncExternalStore(mutationCoordinator.subscribe, mutationCoordinator.getSyncState, mutationCoordinator.getSyncState);
  const [aiGoalReview, setAIGoalReview] = useState<AIGoalReview>();
  const [aiGoalReviewStatus, setAIGoalReviewStatus] = useState<"idle" | "loading" | "refreshing" | "ready" | "error">("idle");
  const [aiGoalReviewError, setAIGoalReviewError] = useState<{ code: string; message: string }>();
  const [aiGoalReviewFreshness, setAIGoalReviewFreshness] = useState<AIGoalReviewFreshness>("none");
  const [aiGoalReviewCheckedAt, setAIGoalReviewCheckedAt] = useState<string>();
  const [aiGoalReviewReadStatus, setAIGoalReviewReadStatus] = useState<"idle" | "checking" | "checked" | "error">("idle");
  const [aiGoalReviewReadError, setAIGoalReviewReadError] = useState<string>();
  const latestReviewRequestRef = useRef(0);
  const goalReviewGenerationRef = useRef(0);
  const aiReviewSignatureRef = useRef<string | undefined>(undefined);
  const aiReviewSettingsSignatureRef = useRef<string | undefined>(undefined);

  const [loaded, setLoaded] = useState<{ identity: string; full: boolean }>();
  const fullReady = loaded?.identity === identityKey && loaded.full;
  const needsBootstrap = captureOnly && !fullReady;
  const captureQuery = useQuery({
    queryKey: ["workspace-state", user?.id, "capture"],
    enabled: mode === "supabase" && Boolean(user) && needsBootstrap,
    queryFn: async () => (await loadRepository()).loadCaptureWorkspace(user!.id)
  });
  const remoteQuery = useQuery({
    queryKey: ["workspace-state", user?.id],
    enabled: mode === "supabase" && Boolean(user) && !captureOnly,
    // Reconnect refreshes are owned by WorkspaceDataFreshness below. Leaving
    // React Query's default enabled would schedule the same full read twice.
    refetchOnReconnect: false,
    // Query metadata is attached to the returned object in a WeakMap. Keeping
    // the exact object identity prevents structural sharing from reusing an
    // older snapshot with an obsolete write revision.
    structuralSharing: false,
    queryFn: async () => {
      const requestedIdentity = `supabase:${user!.id}`;
      const writeRevision = mutationCoordinator.getWriteRevision();
      const startedAt = performance.now();
      try {
        const repository = await loadRepository();
        const snapshot = await repository.loadSupabaseState(user!.id);
        readMetadataRef.current.set(snapshot as object, { identityKey: requestedIdentity, writeRevision });
        return snapshot;
      } finally {
        recordStartupTiming("supabase-workspace", performance.now() - startedAt);
      }
    }
  });
  const refetchWorkspace = remoteQuery.refetch;

  useEffect(() => {
    if (identityRef.current === identityKey) return;
    identityRef.current = identityKey;
    latestReviewRequestRef.current++;
    goalReviewGenerationRef.current++;
    appliedSnapshotsRef.current = new WeakSet<object>();
    setLoaded(undefined);
    freshness.reset();
    mutationCoordinator.reset();
    const empty = structuredClone(emptyState);
    stateRef.current = empty;
    setState(empty);
    setLocalHydrated(mode === "demo");
    setAIGoalReview(undefined);
    setAIGoalReviewStatus("idle");
    setAIGoalReviewError(undefined);
    setAIGoalReviewFreshness("none");
    setAIGoalReviewCheckedAt(undefined);
    setAIGoalReviewReadStatus("idle");
    setAIGoalReviewReadError(undefined);
    aiReviewSignatureRef.current = undefined;
    aiReviewSettingsSignatureRef.current = undefined;
  }, [freshness, identityKey, mode, mutationCoordinator]);

  // Capture reads carry no collections. Only bootstrap a cold session and
  // keep receipts and any other local changes across subsequent light reads.
  useEffect(() => {
    if (!needsBootstrap || mode !== "supabase" || !captureQuery.data) return;
    const { workspaceId, workspaceTimezone } = captureQuery.data;
    const next = { ...stateRef.current, workspaceId, workspaceTimezone };
    stateRef.current = next;
    setState(next);
    setLoaded({ identity: identityKey, full: false });
    markStartupPhase("workspace-resolved");
  }, [captureQuery.data, identityKey, mode, needsBootstrap]);

  useEffect(() => {
    if (mode === "demo" && localHydrated) markStartupPhase("workspace-resolved");
    if (mode === "supabase" && remoteQuery.data) markStartupPhase("workspace-resolved");
  }, [localHydrated, mode, remoteQuery.data]);

  useEffect(() => {
    if (mode !== "demo") return;
    // The old localStorage payload is a one-time migration source. Prefer it over
    // IndexedDB so an older workspace cannot be overwritten during hydration.
    if (legacyMigrationRef.current) return;
    let active = true;
    void localRepository.load().then((saved) => {
      if (!active) return;
      if (saved) setState(saved);
      setLocalHydrated(true);
    }).catch(() => setLocalHydrated(true));
    return () => { active = false; };
  }, [localRepository, mode]);

  useEffect(() => {
    if (mode !== "demo" || !localHydrated) return;
    void localRepository.save(state)
      .then(() => {
        localStorage.removeItem(STORAGE_KEY);
      })
      .catch((error: unknown) => {
        mutationCoordinator.recordError("workspace", error, t("Nie udało się zapisać lokalnej przestrzeni pracy."));
      });
  }, [localHydrated, localRepository, mode, mutationCoordinator, state]);

  const invalidateActiveWorkspaceQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ai-context"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["knowledge-suggestions"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["workspace-current-plan"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["workspace-page"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["actions-highlight"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["workspace-action"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["knowledge-item"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["knowledge-recent"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["knowledge-actions"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["knowledge-related"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["inbox-item"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["inbox-result"], refetchType: "active" }),
      queryClient.invalidateQueries({ queryKey: ["project-knowledge"], refetchType: "active" })
    ]);
  }, [queryClient]);

  const applyRemoteSnapshot = useCallback((snapshot: AppState, metadata?: { identityKey: string; writeRevision: number }) => {
    if (identityRef.current !== identityKey || (metadata && metadata.identityKey !== identityKey)) return "rejected" as const;
    if (appliedSnapshotsRef.current.has(snapshot as object)) return "already-applied" as const;
    const hydrated = migrateLegacyWorkspaceState(snapshot);
    if (!mutationCoordinator.refresh(hydrated, metadata?.writeRevision)) return "rejected" as const;
    setLoaded({ identity: identityKey, full: true });
    appliedSnapshotsRef.current.add(snapshot as object);
    return "applied" as const;
  }, [identityKey, mutationCoordinator]);

  const refreshWorkspace = useCallback(async (force = false) => {
    const requestedIdentity = identityKey;
    return freshness.request(async () => {
      if (mode === "demo") {
        const saved = await localRepository.load();
        const snapshot = saved ?? stateRef.current;
        mutationCoordinator.refresh(snapshot);
        await invalidateActiveWorkspaceQueries();
        return snapshot;
      }

      let result: Awaited<ReturnType<typeof refetchWorkspace>> | undefined;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (identityRef.current !== requestedIdentity) return undefined;
        const readRevision = mutationCoordinator.getWriteRevision();
        result = await refetchWorkspace();
        if (identityRef.current !== requestedIdentity) return undefined;
        if (result.error) throw result.error;
        const metadata = result.data ? readMetadataRef.current.get(result.data as object) : undefined;
        if (mutationCoordinator.getWriteRevision() !== readRevision || (metadata && metadata.writeRevision !== mutationCoordinator.getWriteRevision())) {
          await mutationCoordinator.whenIdle();
          continue;
        }
        if (!result.data) throw new Error(t("Nie udało się odczytać przestrzeni pracy."));
        const application = applyRemoteSnapshot(result.data, metadata);
        if (application === "rejected") {
          await mutationCoordinator.whenIdle();
          continue;
        }
        if (application === "applied") await invalidateActiveWorkspaceQueries();
        return result.data;
      }
      throw new Error(t("Odświeżanie kolidowało z trwającym zapisem. Spróbuj ponownie."));
    }, force);
  }, [applyRemoteSnapshot, freshness, identityKey, invalidateActiveWorkspaceQueries, localRepository, mode, mutationCoordinator, refetchWorkspace]);

  useEffect(() => {
    if (mode === "demo" && localHydrated) freshness.markSuccessful();
  }, [freshness, localHydrated, mode]);

  useEffect(() => {
    if (!remoteQuery.data) return;
    const metadata = readMetadataRef.current.get(remoteQuery.data as object);
    if (metadata && metadata.identityKey !== identityKey) return;
    // A read that started before a local write is stale. Ignore it; callers
    // that explicitly requested a refresh already perform a bounded retry.
    // Starting another forced refetch from this effect can create an
    // unbounded success/refetch loop when the server payload is unchanged.
    const application = applyRemoteSnapshot(remoteQuery.data, metadata);
    if (application === "rejected") return;
    if (!freshness.isRefreshing()) freshness.markSuccessful(remoteQuery.dataUpdatedAt || Date.now());
    if (application === "applied") void invalidateActiveWorkspaceQueries();
  }, [applyRemoteSnapshot, freshness, identityKey, invalidateActiveWorkspaceQueries, remoteQuery.data, remoteQuery.dataUpdatedAt]);

  useEffect(() => {
    if (captureOnly) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshWorkspace(false).catch(() => undefined);
    };
    const refreshWhenOnline = () => void refreshWorkspace(false).catch(() => undefined);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("online", refreshWhenOnline);
    return () => {
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("online", refreshWhenOnline);
    };
  }, [captureOnly, refreshWorkspace]);

  // Batch post-mutation reads; the coordinator rejects snapshots started before a newer write.
  useEffect(() => {
    if (mode !== "supabase") return;
    let lastRevision = mutationCoordinator.getWriteRevision();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = mutationCoordinator.subscribe(() => {
      const revision = mutationCoordinator.getWriteRevision();
      const snapshot = mutationCoordinator.getSyncState();
      if (revision === lastRevision || snapshot.pendingCount > 0) return;
      lastRevision = revision;
      if (captureOnly) {
        void queryClient.invalidateQueries({ queryKey: ["workspace-state", user?.id], exact: true });
        void queryClient.invalidateQueries({ queryKey: ["workspace-page", "inbox"] });
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { void mutationCoordinator.whenIdle().then(() => refreshWorkspace(true)).catch(() => undefined); }, 150);
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [captureOnly, mode, mutationCoordinator, queryClient, refreshWorkspace, user?.id]);

  const calendarNow = useWorkspaceClock();
  const calendarWeek = workspaceWeekBounds(calendarNow, state.workspaceTimezone).startDate;
  const checkedCalendarKey = useRef<{ identity: string; workspaceId?: string; key: string } | undefined>(undefined);
  useEffect(() => {
    const key = `${identityKey}:${state.workspaceId}:${calendarWeek}:${state.workspaceTimezone}`;
    const previous = checkedCalendarKey.current;
    if (previous?.key === key) return;
    checkedCalendarKey.current = { identity: identityKey, workspaceId: state.workspaceId, key };
    if (!previous || previous.identity !== identityKey || previous.workspaceId !== state.workspaceId) return;
    if (mode === "supabase" && state.workspaceId && state.weeklySummary?.periodStart !== calendarWeek) {
      void refreshWorkspace(true).catch(() => undefined);
    }
  }, [calendarWeek, identityKey, mode, state.workspaceId, state.workspaceTimezone, state.weeklySummary?.periodStart, refreshWorkspace]);

  const aiReviewSignature = useMemo(() => JSON.stringify({
    goals: state.goals.filter((goal) => goal.status === "active" && goal.visibility === "active"),
    criteria: state.goalCriteria,
    actions: state.actions.filter((action) => action.goalId),
    progress: state.progressEntries.slice(0, 250)
  }), [state.actions, state.goalCriteria, state.goals, state.progressEntries]);
  const aiReviewSettingsSignature = useMemo(() => {
    const settings = decodeAIReviewSettings(state.aiReviewSettings);
    return `${settings.windowDays}:${settings.cacheHours}`;
  }, [state.aiReviewSettings]);

  const refreshLatestGoalReview = useCallback(async () => {
    const requestedIdentity = identityKey;
    const workspaceId = stateRef.current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
    if (!workspaceId) return;
    const requestedSettings = decodeAIReviewSettings(stateRef.current.aiReviewSettings);
    const requestedSettingsSignature = `${requestedSettings.windowDays}:${requestedSettings.cacheHours}`;
    const requestedSourceSignature = localGoalReviewSourceSignature(stateRef.current);
    const requestId = ++latestReviewRequestRef.current;
    const generationRevision = goalReviewGenerationRef.current;
    setAIGoalReviewReadStatus("checking");
    setAIGoalReviewReadError(undefined);
    const repositoryPromise = mode === "demo" ? Promise.resolve(localRepository) : import("../data/supabaseWorkspaceRepository").then((module) => module.createSupabaseWorkspaceRepository());
    try {
      const latest = await (await repositoryPromise).getLatestGoalReview(workspaceId);
      const activeWorkspaceId = stateRef.current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
      if (requestId !== latestReviewRequestRef.current || generationRevision !== goalReviewGenerationRef.current || identityRef.current !== requestedIdentity || activeWorkspaceId !== workspaceId) return;
      const sourceSignatureUnchanged = requestedSourceSignature === localGoalReviewSourceSignature(stateRef.current);
      const activeSettings = decodeAIReviewSettings(stateRef.current.aiReviewSettings);
      const settingsSignatureUnchanged = requestedSettingsSignature === `${activeSettings.windowDays}:${activeSettings.cacheHours}`;
      const freshness = latest.freshness === "current" && !settingsSignatureUnchanged
        ? "configuration_changed"
        : latest.freshness === "current" && !sourceSignatureUnchanged ? "source_changed" : latest.freshness;
      setAIGoalReview(latest.review ? { ...latest.review, stale: freshness !== "current" } : undefined);
      aiReviewSignatureRef.current = freshness === "current" && latest.review ? requestedSourceSignature : undefined;
      aiReviewSettingsSignatureRef.current = requestedSettingsSignature;
      setAIGoalReviewFreshness(freshness);
      setAIGoalReviewCheckedAt(latest.checkedAt);
      setAIGoalReviewReadStatus("checked");
      setAIGoalReviewReadError(undefined);
      setAIGoalReviewStatus(latest.review ? "ready" : "idle");
      if (latest.freshness === "current" && (!sourceSignatureUnchanged || !settingsSignatureUnchanged)) void refreshLatestGoalReview();
    } catch (error) {
      if (requestId !== latestReviewRequestRef.current || generationRevision !== goalReviewGenerationRef.current || identityRef.current !== requestedIdentity) return;
      setAIGoalReviewFreshness("unknown");
      setAIGoalReviewReadStatus("error");
      setAIGoalReviewReadError(error instanceof Error ? error.message : t("Nie udało się sprawdzić aktualności."));
      setAIGoalReview((current) => current ? { ...current, stale: true } : current);
    }
  }, [identityKey, localRepository, mode]);

  useEffect(() => {
    if (aiGoalReview && aiReviewSignatureRef.current && aiReviewSignatureRef.current !== aiReviewSignature && !aiGoalReview.stale) {
      setAIGoalReview({ ...aiGoalReview, stale: true });
      setAIGoalReviewFreshness("source_changed");
      void refreshLatestGoalReview();
    }
  }, [aiGoalReview, aiReviewSignature, refreshLatestGoalReview]);

  useEffect(() => {
    if (aiReviewSettingsSignatureRef.current && aiReviewSettingsSignatureRef.current !== aiReviewSettingsSignature) {
      void refreshLatestGoalReview();
    }
  }, [aiReviewSettingsSignature, refreshLatestGoalReview]);

  useEffect(() => {
    if (captureOnly || (!state.workspaceId && mode !== "demo") || aiGoalReviewReadStatus !== "idle") return;
    void refreshLatestGoalReview();
  }, [aiGoalReviewReadStatus, captureOnly, mode, refreshLatestGoalReview, state.workspaceId]);


  const runRemote = useCallback(async (operation: () => Promise<void>, key = "workspace") => {
    mutationCoordinator.clearError(key);
    try {
      await operation();
    } catch (error) {
      mutationCoordinator.recordError(key, error, t("Nie udało się zsynchronizować zmiany."));
      if (key === "workspace") AppErrorReporter.report(error, "mutation", { operationType: "workspace" });
      throw error;
    }
  }, [mutationCoordinator]);

  const ensureWorkspaceState = useCallback(async () => {
    const current = stateRef.current;
    if (mode !== "supabase" || current.workspaceId) return current;

    const refreshed = await remoteQuery.refetch();
    if (refreshed.error) throw refreshed.error;
    if (!refreshed.data?.workspaceId) {
      throw new Error(t("Użytkownik nie ma przypisanej przestrzeni pracy."));
    }

    const hydrated = migrateLegacyWorkspaceState(refreshed.data);
    stateRef.current = hydrated;
    setState(hydrated);
    return hydrated;
  }, [mode, remoteQuery]);

  const resolveActionForMutation = useCallback(async (actionId: string) => {
    const workspace = await ensureWorkspaceState();
    const actionInSnapshot = workspace.actions.find((action) => action.id === actionId);
    // The Workspace snapshot omits some historical actions that are still available by ID.
    const loadedAction = mode === "supabase" && workspace.workspaceId && !actionInSnapshot
      ? await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadAction(actionId, workspace.workspaceId)
      : undefined;
    return { workspaceId: workspace.workspaceId, action: actionInSnapshot ?? loadedAction, loadedAction };
  }, [ensureWorkspaceState, mode]);

  const hydrateInbox = useCallback(async (id:string) => {
    const current = await ensureWorkspaceState();
    if (mode === "demo" || !current.workspaceId || current.inbox.some(i => i.id === id)) return current;
    const source = await (await import("../data/supabaseWorkspaceRepository")).loadSupabaseInboxItem(current.workspaceId,id);
    if (!source || current.workspaceId !== stateRef.current.workspaceId) throw Error(t("Nie udało się otworzyć zapisu."));
    if (stateRef.current.inbox.some(i => i.id === id)) return stateRef.current;
    const hydrated = {...stateRef.current,inbox:[...stateRef.current.inbox,source]};
    stateRef.current = hydrated;
    setState(hydrated);
    return hydrated;
  }, [ensureWorkspaceState,mode]);

  const hydrateKnowledge = useCallback(async (ids: string[]) => {
    const current = await ensureWorkspaceState();
    const missing = [...new Set(ids)].filter((id) => !current.knowledge.some((item) => item.id === id));
    if (mode === "demo" || !missing.length) return current;
    const loaded = await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(missing);
    const hydrated = { ...stateRef.current, knowledge: [...stateRef.current.knowledge, ...loaded.filter((item) => !stateRef.current.knowledge.some((existing) => existing.id === item.id))] };
    stateRef.current = hydrated;
    setState(hydrated);
    return hydrated;
  }, [ensureWorkspaceState, mode]);

  const releaseDueInbox = useCallback(async (now = new Date()) => {
    const previous = stateRef.current;
    const released = releaseDueInboxItems(previous, now);
    if (released === previous) return;
    const affected = previous.inbox.filter((item) => item.status === "snoozed" && item.snoozedUntil && new Date(item.snoozedUntil).getTime() <= now.getTime()).map((item) => item.id);
    await mutationCoordinator.run({
      key: "inbox:release-due",
      apply: () => {
        const base = stateRef.current;
        const next = releaseDueInboxItems(base, now);
        return {
          nextState: next,
          rollback: (current: AppState) => restoreMutationScopes(current, base, [{ collection: "inbox", ids: affected }]),
          reapply: (fresh: AppState) => releaseDueInboxItems(fresh, now)
        };
      },
      persist: async () => {
        if (mode !== "demo" && stateRef.current.workspaceId) await runRemote(async () => { await (await loadRepository()).releaseDueInboxItemsRemote(stateRef.current.workspaceId!); }, "inbox:release-due");
      }
    });
  }, [mode, mutationCoordinator, runRemote]);

  useEffect(() => {
    if (!state.workspaceId) return;
    void releaseDueInbox().catch(() => undefined);
  }, [releaseDueInbox, state.workspaceId]);

  const value = useMemo<AppStore>(() => ({
    state,
    mode,
    loading: mode === "supabase" ? (needsBootstrap ? captureQuery.isPending : remoteQuery.isPending) : !localHydrated,
    syncState,
    dataFreshness,
    aiGoalReview,
    aiGoalReviewStatus,
    aiGoalReviewError,
    aiGoalReviewFreshness,
    aiGoalReviewCheckedAt,
    aiGoalReviewReadStatus,
    aiGoalReviewReadError,
    refreshLatestGoalReview,
    async saveAIReviewSettings(settings: AIReviewSettings) {
      const requestedIdentity = identityRef.current;
      const validated = decodeAIReviewSettings(settings);
      const current = await ensureWorkspaceState();
      if (identityRef.current !== requestedIdentity) return;
      const workspaceId = current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
      if (!workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const repository = mode === "demo" ? localRepository : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository();
      const saved = await repository.saveAIReviewSettings(workspaceId, validated);
      const activeWorkspaceId = stateRef.current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
      if (identityRef.current !== requestedIdentity || activeWorkspaceId !== workspaceId) return;
      const updated = { ...stateRef.current, aiReviewSettings: saved };
      aiReviewSettingsSignatureRef.current = `${saved.windowDays}:${saved.cacheHours}`;
      stateRef.current = updated;
      setState(updated);
      await refreshLatestGoalReview();
    },
    async requestGoalReview(forceRefresh = false) {
      const requestedIdentity = identityRef.current;
      const current = await ensureWorkspaceState();
      if (identityRef.current !== requestedIdentity) return;
      const workspaceId = current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
      if (!workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const generationRevision = ++goalReviewGenerationRef.current;
      setAIGoalReviewStatus(aiGoalReview ? "refreshing" : "loading");
      setAIGoalReviewError(undefined);
      const requestedSourceSignature = localGoalReviewSourceSignature(stateRef.current);
      const requestedSettings = decodeAIReviewSettings(stateRef.current.aiReviewSettings);
      const requestedSettingsSignature = `${requestedSettings.windowDays}:${requestedSettings.cacheHours}`;
      try {
        const repository = mode === "demo" ? localRepository : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository();
        const review = await repository.requestGoalReview(workspaceId, forceRefresh);
        const activeWorkspaceId = stateRef.current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
        if (identityRef.current !== requestedIdentity || activeWorkspaceId !== workspaceId || generationRevision !== goalReviewGenerationRef.current) return;
        const activeSettings = decodeAIReviewSettings(stateRef.current.aiReviewSettings);
        if (`${activeSettings.windowDays}:${activeSettings.cacheHours}` !== requestedSettingsSignature) {
          setAIGoalReviewStatus(aiGoalReview ? "ready" : "idle");
          void refreshLatestGoalReview();
          return;
        }
        const sourceSignatureUnchanged = requestedSourceSignature === localGoalReviewSourceSignature(stateRef.current);
        aiReviewSignatureRef.current = sourceSignatureUnchanged ? requestedSourceSignature : undefined;
        aiReviewSettingsSignatureRef.current = requestedSettingsSignature;
        setAIGoalReview({ ...review, stale: !sourceSignatureUnchanged });
        setAIGoalReviewFreshness(sourceSignatureUnchanged ? "current" : "source_changed");
        setAIGoalReviewCheckedAt(new Date().toISOString());
        setAIGoalReviewReadStatus("checked");
        setAIGoalReviewReadError(undefined);
        setAIGoalReviewStatus("ready");
        if (!sourceSignatureUnchanged) void refreshLatestGoalReview();
      } catch (error) {
        const activeWorkspaceId = stateRef.current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
        if (identityRef.current !== requestedIdentity || activeWorkspaceId !== workspaceId || generationRevision !== goalReviewGenerationRef.current) return;
        const code = error instanceof AIGoalReviewError ? error.code : (error as { code?: string })?.code ?? "PROVIDER_REJECTED";
        const message = error instanceof Error ? error.message : t("Nie udało się wygenerować Przeglądu AI.");
        setAIGoalReviewError({ code, message });
        setAIGoalReviewStatus("error");
      }
    },
    async submitGoalReviewFeedback(recommendationId, rating) {
      if (!aiGoalReview || !state.workspaceId) return;
      const repository = mode === "demo" ? localRepository : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository();
      await repository.submitGoalReviewFeedback(state.workspaceId, aiGoalReview.reviewId, recommendationId, rating);
    },
    async requestInboxTriageProposal(inboxItemId, forceRefresh = false) {
      const current = await ensureWorkspaceState();
      const workspaceId = current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
      if (!workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const repository = mode === "demo" ? localRepository : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository();
      return repository.requestInboxTriageProposal(workspaceId, inboxItemId, forceRefresh);
    },
    async submitInboxTriageFeedback(proposalId, rating: AIInboxTriageFeedbackRating) {
      const current = await ensureWorkspaceState();
      const workspaceId = current.workspaceId ?? (mode === "demo" ? "demo" : undefined);
      if (!workspaceId) return;
      const repository = mode === "demo" ? localRepository : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository();
      await repository.submitInboxTriageFeedback(workspaceId, proposalId, rating);
    },
    async search(query, limit = 20) {
      if (mode === "demo") return localRepository.search(query, limit);
      return (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().search(query, limit);
    },
    async createGoal(input) {
      await hydrateKnowledge(input.materialKnowledgeIds ?? []);
      const goalId = crypto.randomUUID();
      const actionId = input.firstActionTitle?.trim() ? crypto.randomUUID() : undefined;
      const criteria = (input.criteria ?? []).filter((title) => title.trim()).map((title) => ({ id: crypto.randomUUID(), title, completed: false }));
      const materialKnowledgeLinks = [...new Set(input.materialKnowledgeIds ?? [])].map((knowledgeItemId) => ({ id: crypto.randomUUID(), knowledgeItemId }));
      const createdAt = new Date().toISOString();
      const command = {
        type: "create_goal",
        goalId,
        actionId,
        title: input.title,
        outcome: input.outcome,
        groupType: input.groupType,
        firstActionTitle: input.firstActionTitle,
        firstActionDetail: input.firstActionDetail,
        kind: input.kind ?? "custom",
        areaId: input.areaId,
        templateId: input.templateId,
        criteria,
        materialKnowledgeLinks,
        createdAt
      } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal:${goalId}`, command, [
        { collection: "goals", ids: [goalId] },
        { collection: "actions", ids: actionId ? [actionId] : [] },
        { collection: "goalCriteria", ids: criteria.map((item) => item.id) },
        { collection: "knowledgeLinks", ids: materialKnowledgeLinks.map((link) => link.id) }
      ], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).createGoalRemote(stateRef.current.workspaceId!, goalId, actionId, input, criteria, goalId, materialKnowledgeLinks), `goal:${goalId}`);
      });
      return goalId;
    },
    async updateGoal(goalId, changes, requestedVersion) {
      await ensureWorkspaceState();
      let expectedVersion = 1;
      let failed = false;
      await mutationCoordinator.run({
        key: `goal:${goalId}`,
        apply: () => {
          const previous = stateRef.current;
          const previousGoal = previous.goals.find((goal) => goal.id === goalId);
          expectedVersion = requestedVersion ?? previousGoal?.version ?? 1;
          const command = { type: "update_goal", goalId, ...changes, changedAt: new Date().toISOString() } as const;
          return {
            nextState: executeDomainCommand(previous, command),
            rollback: (current: AppState) => restoreMutationScopes(current, previous, [{ collection: "goals", ids: [goalId] }, { collection: "goalCriteria", ids: previous.goalCriteria.filter((criterion) => criterion.goalId === goalId).map((criterion) => criterion.id) }]),
            reapply: (fresh: AppState) => executeDomainCommand(fresh, command)
          };
        },
        persist: async () => {
          if (mode === "demo") return;
          try {
            await runRemote(async () => (await loadRepository()).updateGoalRemote(goalId, expectedVersion, changes), `goal:${goalId}`);
          } catch (error) {
            failed = true;
            throw error;
          }
        },
        reconcile: async () => {
          if (!failed) return undefined;
          const refreshed = await remoteQuery.refetch();
          return refreshed.data ? migrateLegacyWorkspaceState(refreshed.data) : undefined;
        }
      });
    },
    async createAction(input, requestedIdempotencyKey) {
      await hydrateKnowledge(input.materialKnowledgeIds ?? []);
      const id = requestedIdempotencyKey ?? crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const current = stateRef.current;
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const materialKnowledgeLinks = [...new Set(input.materialKnowledgeIds ?? [])].map((knowledgeItemId) => ({ id: crypto.randomUUID(), knowledgeItemId }));
      const command = { type: "create_action", id, ...input, materialKnowledgeLinks, createdAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `action:${id}`, command, [{ collection: "actions", ids: [id] }, { collection: "knowledgeLinks", ids: materialKnowledgeLinks.map((link) => link.id) }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).createActionRemote(stateRef.current.workspaceId!, id, input, materialKnowledgeLinks), `action:${id}`);
      }, undefined, input.weeklyNext);
      return id;
    },
    async updateAction(actionId, changes, requestedVersion) {
      const { workspaceId, action: actionForLane, loadedAction } = await resolveActionForMutation(actionId);
      const detailKey = ["workspace-action", mode, workspaceId, actionId] as const;
      const changesPriority = changes.priority !== undefined;
      const waitForConfirmation = mode === "supabase" && changesPriority;
      let expectedVersion = 1;
      let failed = false;
      let updatedAction: GoalAction | undefined;
      const applyUpdatedAction = (current: AppState) => {
        if (!updatedAction) return current;
        const action = updatedAction;
        return withActionIfMissing({
          ...current,
          actions: current.actions.map((item) => item.id === actionId && item.version <= action.version ? action : item)
        }, loadedAction ? action : undefined);
      };
      const update = mutationCoordinator.run({
        key: actionMutationLane(actionId, actionForLane?.goalId),
        apply: () => {
          const previous = stateRef.current;
          if (identityRef.current !== identityKey || previous.workspaceId !== workspaceId) throw new Error("workspace_access_denied");
          const previousAction = previous.actions.find((action) => action.id === actionId);
          const base = withActionIfMissing(previous, loadedAction);
          expectedVersion = requestedVersion ?? previousAction?.version ?? loadedAction?.version ?? 1;
          if (changesPriority && requestedVersion === undefined && Object.keys(changes).length === 1
            && (previousAction ?? loadedAction)?.priority === changes.priority) {
            return { nextState: previous, rollback: (current) => current };
          }
          const changedAt = new Date().toISOString();
          const nextState = executeDomainCommand(base, { type: "update_action", actionId, expectedVersion, ...changes, changedAt });
          updatedAction = nextState.actions.find((action) => action.id === actionId);
          return {
            nextState: waitForConfirmation ? previous : nextState,
            rollback: (current) => waitForConfirmation ? current : ({
              ...current,
              actions: previousAction
                ? current.actions.map((action) => action.id === actionId ? previousAction : action)
                : current.actions.filter((action) => action.id !== actionId)
            }),
            reapply: (fresh) => waitForConfirmation ? fresh : applyUpdatedAction(fresh)
          };
        },
        persist: async () => {
          if (mode === "demo" || !updatedAction) return;
          try {
            await runRemote(async () => (await loadRepository()).updateActionRemote(actionId, expectedVersion, changes), `action:${actionId}`);
            if (loadedAction && updatedAction && identityRef.current === identityKey) {
              await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
              if (identityRef.current === identityKey) queryClient.setQueryData(detailKey, updatedAction);
            }
          } catch (error) {
            failed = true;
            throw error;
          }
        },
        reconcile: async () => {
          if (!failed) return waitForConfirmation ? applyUpdatedAction(stateRef.current) : undefined;
          if (loadedAction) void queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
          const refreshed = await remoteQuery.refetch();
          return refreshed.data ? migrateLegacyWorkspaceState(refreshed.data) : undefined;
        }
      });
      try {
        await update;
      } finally {
        if (changesPriority && identityRef.current === identityKey && stateRef.current.workspaceId === workspaceId) {
          const actionsPageKey = ["workspace-page", "actions", mode, workspaceId];
          if (mode === "supabase") await queryClient.cancelQueries({ queryKey: actionsPageKey });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: actionsPageKey }),
            queryClient.invalidateQueries({ queryKey: ["actions-highlight", mode, workspaceId, actionId] })
          ]);
        }
      }
    },
    async setActionVisibility(input) {
      const { workspaceId, action } = await resolveActionForMutation(input.actionId);
      if (!action || (mode === "supabase" && !workspaceId)) throw new Error(t("Działanie jest niedostępne."));
      const key = actionMutationLane(input.actionId, action.goalId);
      const detailKey = ["workspace-action", mode, workspaceId, action.id];
      let updated: GoalAction | undefined;
      let savedDemoCommand: Extract<DomainCommand, { type: "set_action_visibility" }> | undefined;
      try {
        await mutationCoordinator.run({
          key,
          apply: () => {
            const previous = stateRef.current;
            if (identityRef.current !== identityKey || previous.workspaceId !== workspaceId) throw new Error(t("Działanie jest niedostępne."));
            return { nextState: previous, rollback: (current) => current };
          },
          persist: async () => {
            if (mode === "demo") {
              const command = { type: "set_action_visibility", ...input, changedAt: new Date().toISOString() } as const;
              const saved = executeDomainCommand(stateRef.current, command);
              await localRepository.save(saved);
              savedDemoCommand = command;
              updated = saved.actions.find((item) => item.id === action.id);
              return;
            }
            await runRemote(async () => {
              updated = await (await loadRepository()).setActionVisibilityRemote(workspaceId!, input);
            }, key);
          },
          reconcile: async () => {
            if (savedDemoCommand) return executeDomainCommand(stateRef.current, savedDemoCommand);
            if (!updated) return undefined;
            await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
            const current = stateRef.current;
            if (identityRef.current !== identityKey || current.workspaceId !== workspaceId) return undefined;
            const latest = current.actions.find((item) => item.id === action.id);
            if (latest && latest.version > updated.version) {
              updated = latest;
              return undefined;
            }
            queryClient.setQueryData(detailKey, updated);
            return {
              ...current,
              actions: [...current.actions.filter((item) => item.id !== action.id), updated]
            };
          }
        });
      } catch (error) {
        if (mode === "supabase" && identityRef.current === identityKey) {
          await refreshWorkspace(true).catch(() => undefined);
        }
        throw error;
      } finally {
        if (identityRef.current === identityKey && stateRef.current.workspaceId === workspaceId) {
          await invalidateActiveWorkspaceQueries();
        }
      }
      if (!updated) throw new Error(t("Działanie jest niedostępne."));
      return updated;
    },
    async setActionStatus(actionId, status, blocker, requestedVersion, reviewOn) {
      const { workspaceId, action: actionForLane } = await resolveActionForMutation(actionId);
      let expectedVersion = requestedVersion ?? 1;
      let persistedReviewOn = reviewOn;
      let failed = false;
      await mutationCoordinator.run({
        key: actionMutationLane(actionId, actionForLane?.goalId),
        apply: () => {
          const previous = stateRef.current;
          if (identityRef.current !== identityKey || previous.workspaceId !== workspaceId) throw new Error("workspace_access_denied");
          const action = previous.actions.find((item) => item.id === actionId) ?? actionForLane;
          expectedVersion = requestedVersion ?? action?.version ?? 1;
          if (status !== "blocked" && action?.reviewOn && reviewOn === undefined) persistedReviewOn = null;
          const command = { type: "set_action_status", actionId, status, blocker, reviewOn, expectedVersion, changedAt: new Date().toISOString() } as const;
          const nextState = executeDomainCommand(withActionIfMissing(previous, action), command);
          const previousProgressIds = new Set(previous.progressEntries.map((entry) => entry.id));
          const optimisticProgressIds = nextState.progressEntries.filter((entry) => !previousProgressIds.has(entry.id)).map((entry) => entry.id);
          const scopes: MutationScope[] = [
            { collection: "actions", ids: [actionId] },
            { collection: "progressEntries", ids: optimisticProgressIds },
          ];
          return {
            nextState,
            rollback: (current) => restoreMutationScopes(current, previous, scopes),
            reapply: (fresh) => {
              const latest = fresh.actions.find((item) => item.id === actionId);
              if (latest && latest.version > command.expectedVersion) return fresh;
              return executeDomainCommand(withActionIfMissing(fresh, action), command);
            }
          };
        },
        persist: async () => {
          if (mode === "demo") return;
          try {
            await runRemote(async () => persistedReviewOn === undefined
              ? (await loadRepository()).setActionStatusRemote(actionId, expectedVersion, status, blocker)
              : (await loadRepository()).setActionStatusRemote(actionId, expectedVersion, status, blocker, persistedReviewOn), `action:${actionId}`);
          } catch (error) {
            failed = true;
            throw error;
          }
        },
        reconcile: async () => {
          if (!failed) return undefined;
          const refreshed = await remoteQuery.refetch();
          return refreshed.data ? migrateLegacyWorkspaceState(refreshed.data) : undefined;
        }
      });
    },
    async undoActionCompletion(input) {
      const { workspaceId, action: actionForLane } = await resolveActionForMutation(input.actionId);
      const key = actionMutationLane(input.actionId, input.goalId);
      const command = {
        type: "undo_action_completion",
        ...input,
        changedAt: new Date().toISOString()
      } as const;
      const affectedProgressIds = [input.commandId];
      let nextState: AppState | undefined;
      let failedRemote = false;
      try {
        await mutationCoordinator.run({
          key,
          apply: () => {
            const previous = stateRef.current;
            if (identityRef.current !== identityKey || previous.workspaceId !== workspaceId) throw new Error("workspace_access_denied");
            const action = previous.actions.find((item) => item.id === input.actionId) ?? actionForLane;
            const appliedState = executeDomainCommand(withActionIfMissing(previous, action), command);
            nextState = appliedState;
            return {
              nextState: appliedState,
              rollback: (latest) => restoreMutationScopes(latest, previous, [
                { collection: "actions", ids: [input.actionId] },
                { collection: "progressEntries", ids: affectedProgressIds }
              ]),
              reapply: (fresh) => {
                const latest = fresh.actions.find((item) => item.id === input.actionId);
                if (latest && latest.version > command.expectedVersion) return fresh;
                return executeDomainCommand(withActionIfMissing(fresh, action), command);
              }
            };
          },
          persist: async () => {
            if (mode === "demo") {
              await localRepository.save(nextState ?? stateRef.current);
              return;
            }
            try {
              await runRemote(async () => (await loadRepository()).undoActionCompletionRemote(input), key);
            } catch (error) {
              failedRemote = true;
              throw error;
            }
          },
          reconcile: async () => {
            if (!failedRemote) return undefined;
            const refreshed = await remoteQuery.refetch();
            return refreshed.data ? migrateLegacyWorkspaceState(refreshed.data) : undefined;
          }
        });
      } catch (error) {
        if (mode !== "demo" && !failedRemote && error instanceof Error && /action_(version|context)_conflict/.test(error.message)) {
          const refreshed = await remoteQuery.refetch();
          if (refreshed.data) applyRemoteSnapshot(refreshed.data, readMetadataRef.current.get(refreshed.data as object));
        }
        throw error;
      }
    },
    async setNextAction(goalId, actionId, onlyIfEmpty = false) {
      const command = { type: "set_next_action", goalId, actionId, onlyIfEmpty } as const;
      const affected = stateRef.current.actions.filter((action) => action.goalId === goalId && (action.isNext || action.id === actionId)).map((action) => action.id);
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal:${goalId}:actions`, command, [{ collection: "actions", ids: affected }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setNextActionRemote(goalId, actionId, onlyIfEmpty), `goal:${goalId}:actions`);
      }, undefined, onlyIfEmpty);
    },
    async addProgress(goalId, kind, content, actionId, knowledgeItemId, idempotencyKey) {
      const id = idempotencyKey ?? crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const command = { type: "add_progress", id, goalId, kind, content, actionId, knowledgeItemId, createdAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `progress:${id}`, command, [{ collection: "progressEntries", ids: [id] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).addProgressRemote(stateRef.current.workspaceId!, id, goalId, kind, content, actionId, knowledgeItemId), `progress:${id}`);
      });
    },
    async saveProjectType(value) {
      const current = await ensureWorkspaceState();
      const key = `project-type:${value.id}`;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, key, { type: "save_project_type", value },
        [{ collection: "projectTypes", ids: [value.id] }], async () => {
          if (mode === "demo") return localRepository.save(stateRef.current);
          await runRemote(async () => (await loadRepository()).saveProjectTypeRemote(current.workspaceId!, value), key);
        });
    },
    async saveProjectCategory(categoryId, name, color, defaultPreset) {
      const current = await ensureWorkspaceState();
      const id = categoryId ?? crypto.randomUUID();
      const command = { type: "save_project_category", id, name, color, defaultPreset } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `category:${id}`, command, [{ collection: "projectCategories", ids: [id] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).saveProjectCategoryRemote(current.workspaceId!, id, name, color, defaultPreset), `category:${id}`);
      });
      return id;
    },
    async deleteProjectCategory(id) {
      const command = { type: "delete_project_category", id } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `category:${id}`, command, [{ collection: "projectCategories", ids: [id] }, { collection: "areas", ids: stateRef.current.areas.filter((area) => area.categoryIds?.includes(id)).map((area) => area.id) }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).deleteProjectCategoryRemote(id), `category:${id}`);
      });
    },
    async createArea(name, description, parentProjectId, categoryIds, preset: ProjectPreset = "standard", projectTypeId, layout) {
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const command = { type: "create_area", id, name, description, parentProjectId, categoryIds, preset, projectTypeId, layout, createdAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `area:${id}`, command, [{ collection: "areas", ids: [id] }], async () => {
        if (mode === "demo") return localRepository.save(stateRef.current);
        await runRemote(async () => (await loadRepository()).createAreaRemote(stateRef.current.workspaceId!, id, name, description, parentProjectId, categoryIds, preset, projectTypeId, layout), `area:${id}`);
      });
      return id;
    },
    async updateArea(areaId, changes) {
      const changedAt = new Date().toISOString();
      const command = { type: "update_area", areaId, ...changes, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `area:${areaId}`, command, [{ collection: "areas", ids: [areaId] }], async () => {
        if (mode === "demo") return localRepository.save(stateRef.current);
        await runRemote(async () => (await loadRepository()).updateAreaRemote(areaId, changes), `area:${areaId}`);
      });
    },
    async createGoalTemplate(name, kind, defaultActions) {
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const command = { type: "create_goal_template", id, name, kind, defaultActions, createdAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal-template:${id}`, command, [{ collection: "goalTemplates", ids: [id] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).createGoalTemplateRemote(stateRef.current.workspaceId!, id, name, kind, defaultActions), `goal-template:${id}`);
      });
      return id;
    },
    async updateGoalTemplate(templateId, changes) {
      const changedAt = new Date().toISOString();
      const command = { type: "update_goal_template", templateId, ...changes, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal-template:${templateId}`, command, [{ collection: "goalTemplates", ids: [templateId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).updateGoalTemplateRemote(templateId, changes), `goal-template:${templateId}`);
      });
    },
    async setGoalStatus(goalId, status, reason) {
      const changedAt = new Date().toISOString();
      const progressId = crypto.randomUUID();
      const progressContent = status === "achieved" ? t("Zadanie ukończone po świadomym potwierdzeniu.") : status === "abandoned" ? t("Zadanie porzucone. Powód: {0}", reason?.trim()) : status === "paused" ? t("Grupa wstrzymana.") : t("Grupa wznowiona.");
      const command = { type: "set_goal_status", goalId, status, reason, progressId, progressContent, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal:${goalId}`, command, [{ collection: "goals", ids: [goalId] }, { collection: "progressEntries", ids: [progressId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setGoalStatusRemote(goalId, status, reason, progressId, progressContent), `goal:${goalId}`);
      });
    },
    async setGoalVisibility(goalId, visibility) {
      const changedAt = new Date().toISOString();
      const command = { type: "set_goal_visibility", goalId, visibility, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal:${goalId}`, command, [{ collection: "goals", ids: [goalId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setGoalVisibilityRemote(goalId, visibility), `goal:${goalId}`);
      });
    },
    async setAreaVisibility(areaId, visibility) {
      const changedAt = new Date().toISOString();
      const command = { type: "set_area_visibility", areaId, visibility, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `area:${areaId}`, command, [{ collection: "areas", ids: [areaId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setAreaVisibilityRemote(areaId, visibility), `area:${areaId}`);
      });
    },
    async setGoalTemplateVisibility(templateId, visibility) {
      const changedAt = new Date().toISOString();
      const command = { type: "set_goal_template_visibility", templateId, visibility, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `goal-template:${templateId}`, command, [{ collection: "goalTemplates", ids: [templateId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setGoalTemplateVisibilityRemote(templateId, visibility), `goal-template:${templateId}`);
      });
    },
    async setRecurringStatus(templateId, status) {
      const changedAt = new Date().toISOString();
      const command = { type: "set_recurring_status", templateId, status, changedAt } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `routine:${templateId}`, command, [{ collection: "recurringActionTemplates", ids: [templateId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setRecurringStatusRemote(templateId, status), `routine:${templateId}`);
      });
    },
    async createRecurringAction(input) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const template = {
        id,
        title: input.title.trim(),
        detail: input.detail?.trim() ?? "",
        goalId: input.goalId,
        areaId: input.areaId,
        timezone: input.timezone ?? "Europe/Warsaw",
        startsOn: input.startsOn,
        rule: input.rule,
        missedPolicy: input.missedPolicy ?? "skip_missed" as const,
        status: "active" as const,
        checklist: (input.checklist ?? []).filter(Boolean).map((title) => ({ title: title.trim() })),
        skippedOccurrenceCount: 0,
        createdAt: now,
        updatedAt: now
      };
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `routine:${id}`, { type: "create_recurring_template", template }, [{ collection: "recurringActionTemplates", ids: [id] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).createRecurringTemplateRemote(stateRef.current.workspaceId!, template), `routine:${id}`);
      });
      return id;
    },
    async updateRecurringAction(templateId, changes, updateFutureActions = true) {
      await ensureWorkspaceState();
      const previous = stateRef.current;
      const changedAt = new Date().toISOString();
      const current = previous.recurringActionTemplates.find((item) => item.id === templateId);
      if (!current) throw new Error(t("Nie znaleziono serii cyklicznej."));
      const normalized = {
        ...changes,
        checklist: changes.checklist?.filter(Boolean).map((title) => ({ title: title.trim() }))
      };
      const command = {
        type: "update_recurring_template",
        templateId,
        changes: normalized,
        updateFutureActions,
        effectiveFrom: changes.startsOn ?? new Date().toISOString().slice(0, 10),
        changedAt
      } as const;
      const affectedActions = updateFutureActions
        ? previous.actions.filter((action) => action.recurringTemplateId === templateId).map((action) => action.id)
        : [];
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `routine:${templateId}`, command, [
        { collection: "recurringActionTemplates", ids: [templateId] },
        { collection: "actions", ids: affectedActions }
      ], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).updateRecurringTemplateRemote(templateId, changes, updateFutureActions, command.effectiveFrom), `routine:${templateId}`);
      });
    },
    async materializeRecurring(today = new Date().toISOString().slice(0, 10)) {
      await ensureWorkspaceState();
      let created: AppState["actions"] = [];
      await mutationCoordinator.run({
        key: "routine:materialize",
        apply: () => {
          const previous = stateRef.current;
          const next = materializeRecurringActions(previous, today);
          created = next.actions.filter((action) => !previous.actions.some((current) => current.id === action.id) && action.recurringTemplateId && action.occurrenceDate);
          const createdIds = new Set(created.map((action) => action.id));
          return {
            nextState: next,
            rollback: (current: AppState) => restoreMutationScopes(current, previous, [{ collection: "actions", ids: [...createdIds] }]),
            reapply: (fresh: AppState) => materializeRecurringActions(fresh, today)
          };
        },
        persist: async () => {
          if (mode === "demo" || !stateRef.current.workspaceId) return;
          await runRemote(async () => {
            const repository = await loadRepository();
            await Promise.all(created.map((action) => repository.materializeRecurringOccurrenceRemote(stateRef.current.workspaceId!, action.recurringTemplateId!, crypto.randomUUID(), action.occurrenceDate!, crypto.randomUUID())));
          }, "routine:materialize");
        }
      });
    },
    async linkKnowledge(knowledgeItemId, target, meaning = "reference", requireOpenAction = false) {
      const existing = stateRef.current.knowledgeLinks.find((link) => link.knowledgeItemId === knowledgeItemId && link.meaning === meaning && Object.entries(target).every(([key, value]) => link[key as keyof typeof link] === value));
      if (existing) return existing.id;
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const loaded = target.actionId ? (await resolveActionForMutation(target.actionId)).loadedAction : undefined;
      let persistedId = id;
      const referencedIds = [knowledgeItemId, ...(target.targetKnowledgeItemId ? [target.targetKnowledgeItemId] : [])];
      const missingIds = referencedIds.filter((itemId) => !current.knowledge.some((item) => item.id === itemId));
      const hydrated = mode === "demo" || !missingIds.length ? [] : await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(missingIds);
      const withHydrated = (base: AppState) => ({
        ...base,
        actions: loaded && !base.actions.some(action => action.id === loaded.id) ? [...base.actions, loaded] : base.actions,
        knowledge: [...base.knowledge, ...hydrated.filter(item => !base.knowledge.some(existing => existing.id === item.id))]
      });
      await mutationCoordinator.run({
        key: `knowledge-link:${id}`,
        apply: () => {
          const previous = stateRef.current;
          const nextState = executeDomainCommand(withHydrated(previous), { type: "link_knowledge", id, knowledgeItemId, ...target, meaning, createdAt, requireOpenAction });
          return {
            nextState,
            rollback: (state: AppState) => restoreMutationScopes(state, previous, [{ collection: "knowledgeLinks", ids: [id] }]),
            reapply: (state: AppState) => executeDomainCommand(withHydrated(state), { type: "link_knowledge", id, knowledgeItemId, ...target, meaning, createdAt, requireOpenAction })
          };
        },
        persist: async () => {
          if (mode === "demo") return;
          await runRemote(async () => {
            const repository = await loadRepository();
            if (requireOpenAction && target.actionId) {
              persistedId = await repository.linkOpenActionRemote(current.workspaceId!, id, knowledgeItemId, target.actionId, meaning);
            } else await repository.linkKnowledgeRemote(current.workspaceId!, id, knowledgeItemId, target, meaning);
          }, `knowledge-link:${id}`);
        }
      });
      if (persistedId !== id) await refreshWorkspace(true);
      return persistedId;
    },
    async triageExistingKnowledge(inboxId, knowledgeId, goalId, projectId) {
      await hydrateInbox(inboxId);
      await hydrateKnowledge([knowledgeId]);
      const command = { type: "triage_existing_knowledge", inboxId, knowledgeId, goalId, projectId, linkId: crypto.randomUUID(), changedAt: new Date().toISOString() } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `inbox:${inboxId}`, command, [{ collection: "inbox", ids: [inboxId] }, { collection: "knowledgeLinks", ids: [command.linkId] }], async () => {
        if (mode === "demo") return;
        const { getSupabase } = await import("../lib/supabase");
        const { error } = await getSupabase().rpc("triage_existing_knowledge", { target_inbox_id: inboxId, target_knowledge_id: knowledgeId, target_goal_id: goalId ?? null, target_project_id: projectId ?? null, target_link_id: command.linkId });
        if (error) throw new Error(t("Nie udało się powiązać istniejącego materiału."));
      });
    },
    async unlinkKnowledge(linkId) {
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `knowledge-link:${linkId}`, { type: "unlink_knowledge", linkId }, [{ collection: "knowledgeLinks", ids: [linkId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).unlinkKnowledgeRemote(linkId), `knowledge-link:${linkId}`);
      });
    },
    async triageInboxIntent(inboxItemId, input) {
      if (input.kind === "knowledge" && input.sourceBookId) await hydrateKnowledge([input.sourceBookId]);
      const decidedAt = new Date().toISOString();
      const intent: InboxTriageIntent = input.kind === "goal" ? {
        ...input, goalId: crypto.randomUUID(), actionId: input.firstActionTitle?.trim() ? crypto.randomUUID() : undefined, criteria: (input.criteria ?? []).map((title) => ({ id: crypto.randomUUID(), title, completed: false }))
      } : input.kind === "action" ? { ...input, actionId: crypto.randomUUID() } : {
        ...input, knowledgeId: crypto.randomUUID(), linkId: input.goalId || input.projectId ? crypto.randomUUID() : undefined, projectLinkId: input.goalId && input.projectId ? crypto.randomUUID() : undefined, sourceLinkId: input.sourceBookId ? crypto.randomUUID() : undefined
      };
      const current = await hydrateInbox(inboxItemId);
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const scopes: MutationScope[] = [{ collection: "inbox", ids: [inboxItemId] }];
      if (intent.kind === "goal") scopes.push({ collection: "goals", ids: [intent.goalId] }, { collection: "actions", ids: intent.actionId ? [intent.actionId] : [] }, { collection: "goalCriteria", ids: (intent.criteria ?? []).map((item) => item.id) });
      if (intent.kind === "action") scopes.push({ collection: "actions", ids: [intent.actionId] });
      if (intent.kind === "knowledge") scopes.push({ collection: "knowledge", ids: [intent.knowledgeId] }, { collection: "knowledgeLinks", ids: [intent.linkId, intent.projectLinkId, intent.sourceLinkId].filter((id): id is string => Boolean(id)) });
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `inbox:${inboxItemId}`, { type: "triage_inbox_intent", inboxItemId, intent, decidedAt }, scopes, async () => {
        // A restored source may yield another object. Key retries by the new destination.
        const key = intent.kind === "action" ? intent.actionId : intent.kind === "goal" ? intent.goalId : intent.knowledgeId;
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).triageInboxIntentRemote(stateRef.current.workspaceId!, inboxItemId, intent, key), `inbox:${inboxItemId}`);
      });
    },
    async createProject(input: NewProjectInput) {
      const id = crypto.randomUUID();
      const reference: CreatedProjectReference = { projectId: id, workItemId: `${id}-work-item` };
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const command = {
        type: "create_project",
        id,
        title: input.title,
        outcome: input.outcome,
        technology: input.technology,
        firstWorkItem: { id: `${id}-work-item`, title: input.firstWorkItemTitle, detail: input.firstWorkItemDescription },
        effortBudgetMinutes: input.effortBudgetMinutes,
        wipOverrideReason: input.wipOverrideReason
      } as const;
      let savedReference = reference;
      await mutationCoordinator.run({
        key: `project:${id}`,
        apply: () => {
          const previous = stateRef.current;
          return {
            nextState: executeDomainCommand(previous, command),
            rollback: (currentState: AppState) => restoreMutationScopes(currentState, previous, [{ collection: "projects", ids: [id] }]),
            reapply: (fresh: AppState) => executeDomainCommand(fresh, command)
          };
        },
        persist: async () => {
          if (mode === "demo") return;
          await runRemote(async () => {
            const repository = await loadRepository();
            const projectId = await repository.createProjectRemote(stateRef.current.workspaceId!, input, id);
            const refreshed = await remoteQuery.refetch();
            const savedProject = refreshed.data?.projects.find((project) => project.id === projectId);
            if (savedProject?.workItems[0]) savedReference = { projectId, workItemId: savedProject.workItems[0].id };
          }, `project:${id}`);
        }
      });
      return savedReference;
    },
    async setCommitmentStatus(projectId, status) {
      await ensureWorkspaceState();
      const command = { type: "set_commitment_status", projectId, status } as const;
      const affected = stateRef.current.projects.filter((project) => project.id === projectId || project.primary || project.commitmentStatus === "active").map((project) => project.id);
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `project:${projectId}:commitment`, command, [{ collection: "projects", ids: affected }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setCommitmentStatusRemote(projectId, status), `project:${projectId}:commitment`);
      });
    },
    setPrimaryCommitment(projectId) {
      setState((current) => executeDomainCommand(current, { type: "set_primary_commitment", projectId }));
    },
    async createLearningGoal(input: NewLearningGoalInput) {
      const id = crypto.randomUUID();
      const goal = { id, title: input.title.trim(), criterion: input.criterion.trim(), status: "shaped" as const, skills: [input.skill.trim()] };
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      await mutationCoordinator.run({
        key: `learning-goal:${id}`,
        apply: () => {
          const previous = stateRef.current;
          return {
            nextState: { ...previous, learningGoals: [...previous.learningGoals, goal] },
            rollback: (currentState: AppState) => restoreMutationScopes(currentState, previous, [{ collection: "learningGoals", ids: [id] }]),
            reapply: (fresh: AppState) => ({ ...fresh, learningGoals: [...fresh.learningGoals, goal] })
          };
        },
        persist: async () => {
          if (mode !== "demo") await runRemote(async () => {
            const repository = await loadRepository();
            await repository.createLearningGoalRemote(stateRef.current.workspaceId!, input, id);
            await remoteQuery.refetch();
          }, `learning-goal:${id}`);
        }
      });
    },
    async setLearningGoalStatus(goalId, status, reason) {
      await ensureWorkspaceState();
      const command = { type: "set_learning_goal_status", goalId, status, reason, changedAt: new Date().toISOString() } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `learning-goal:${goalId}`, command, [{ collection: "learningGoals", ids: [goalId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setLearningGoalStatusRemote(goalId, status, reason), `learning-goal:${goalId}`);
      });
    },
    async capture(content, kind = "text", idempotencyKey) {
      const captureIdentity = identityRef.current;
      const normalized = normalizeCapture(content, kind);
      const trimmed = normalized.content;
      kind = normalized.kind;
      const optimisticId = idempotencyKey ?? crypto.randomUUID();
      let confirmed: InboxItem | undefined;
      const optimisticItem = { id: optimisticId, kind, content: trimmed, createdAt: new Date().toISOString(), status: "unprocessed" as const };
      const current = await ensureWorkspaceState();
      if (identityRef.current !== captureIdentity) throw new Error(t("Sesja zmieniła się podczas zapisu."));
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      await mutationCoordinator.run({
        key: `inbox:${optimisticId}`,
        apply: () => {
          const previous = stateRef.current;
          return {
            nextState: { ...previous, inbox: previous.inbox.some((item) => item.id === optimisticId) ? previous.inbox : [optimisticItem, ...previous.inbox] },
            rollback: (currentState: AppState) => restoreMutationScopes(currentState, previous, [{ collection: "inbox", ids: [optimisticId] }]),
            reapply: (fresh: AppState) => ({ ...fresh, inbox: fresh.inbox.some((item) => item.id === optimisticId) ? fresh.inbox : [optimisticItem, ...fresh.inbox] })
          };
        },
        persist: async () => {
          if (mode !== "demo") await runRemote(async () => { confirmed = await (await loadRepository()).captureRemote(current.workspaceId!, trimmed, kind, optimisticId); }, `inbox:${optimisticId}`);
        }
      });
      if (identityRef.current !== captureIdentity) throw new Error(t("Sesja zmieniła się podczas zapisu."));
      const receipt = confirmed ?? stateRef.current.inbox.find((item) => item.id === optimisticId) ?? optimisticItem;
      const next = { ...stateRef.current, inbox: [receipt, ...stateRef.current.inbox.filter((item) => item.id !== optimisticId && item.id !== receipt.id)] };
      stateRef.current = next;
      setState(next);
      return receipt;
    },
    async undoCapture(id) {
      const current = await ensureWorkspaceState();
      const item = current.inbox.find((entry) => entry.id === id);
      if ((item && item.status !== "unprocessed") || (!item && mode === "demo")) throw new Error(t("Wpis został już zmieniony. Otwórz go w Skrzynce."));
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `inbox:${id}`, { type: "set_inbox_status", inboxItemId: id, status: "discarded", changedAt: new Date().toISOString() }, [{ collection: "inbox", ids: [id] }], async () => {
        if (mode !== "demo") {
          const { error } = await getSupabase().rpc("undo_capture", { target_id: id });
          if (error) throw new Error(t("Wpis został zmieniony lub cofnięcie się nie udało. Otwórz Skrzynkę."));
        }
      });
    },
    async resolveInbox(id) {
      await ensureWorkspaceState();
      try {
        await mutationCoordinator.run({
          key: `inbox:${id}`,
          apply: () => {
            const previous = stateRef.current;
            return {
              nextState: { ...previous, inbox: previous.inbox.map((item) => item.id === id ? { ...item, status: "resolved" } : item) },
              rollback: (currentState: AppState) => restoreMutationScopes(currentState, previous, [{ collection: "inbox", ids: [id] }]),
              reapply: (fresh: AppState) => ({ ...fresh, inbox: fresh.inbox.map((item) => item.id === id ? { ...item, status: "resolved" } : item) })
            };
          },
          persist: async () => {
            if (mode !== "demo") await runRemote(async () => { await (await loadRepository()).resolveInboxRemote(id); }, `inbox:${id}`);
          }
        });
      } catch {
        // The coordinator records the keyed error; this legacy action keeps its void-style API.
      }
    },
    triageInbox(id, target, title, detail, projectId) {
      setState((current) => executeDomainCommand(current, { type: "triage_inbox", inboxItemId: id, target, targetId: crypto.randomUUID(), title, detail, projectId, decidedAt: new Date().toISOString() }));
    },
    async mergeInboxAction(id, actionId, expectedVersion, detail) {
      await hydrateInbox(id);
      const command = {type:"merge_inbox_action",inboxItemId:id,actionId,expectedVersion,detail,changedAt:new Date().toISOString()} as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `action:${actionId}`, command,
        [{collection:"inbox",ids:[id]}, {collection:"actions",ids:[actionId]}], async () => {
          if (mode !== "demo") await runRemote(async () => (await loadRepository()).mergeInboxActionRemote(id,actionId,expectedVersion,detail), `inbox:${id}`);
        });
    },
    async setInboxStatus(id, status, snoozedUntil, linkedActionId) {
      await hydrateInbox(id);
      const command = { type: "set_inbox_status", inboxItemId: id, status, snoozedUntil, linkedActionId, changedAt: new Date().toISOString() } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `inbox:${id}`, command, [{ collection: "inbox", ids: [id] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setInboxStatusRemote(id, status, snoozedUntil, linkedActionId), `inbox:${id}`);
      });
    },
    releaseDueInbox,
    async createKnowledge(input: CreateKnowledgeInput) {
      const id = input.idempotencyKey ?? crypto.randomUUID();
      const relations = (input.relations ?? []).map((relation) => ({ ...relation, id: relation.id ?? crypto.randomUUID() }));
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const relationTargetIds = relations.flatMap((relation) => relation.target.targetKnowledgeItemId ? [relation.target.targetKnowledgeItemId] : []);
      const missingTargetIds = [...new Set(relationTargetIds)].filter((targetId) => !current.knowledge.some((item) => item.id === targetId));
      const hydratedTargets = mode === "demo" || !missingTargetIds.length ? [] : await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(missingTargetIds);
      const withHydrated = (base: AppState) => ({ ...base, knowledge: [...base.knowledge, ...hydratedTargets.filter((item) => !base.knowledge.some((existing) => existing.id === item.id))] });
      const scopes: MutationScope[] = [{ collection: "knowledge", ids: [id] }, { collection: "knowledgeLinks", ids: relations.map((relation) => relation.id!) }];
      const applyCreate = (base: AppState) => {
        const createdAt = new Date().toISOString();
        const created = executeDomainCommand(base, { type: "create_knowledge", id, kind: input.kind, title: input.title, detail: input.detail, sourceUrl: input.sourceUrl, projectId: input.projectId, sourceInboxItemId: input.sourceInboxItemId, resourceFormat: input.resourceFormat, resourceAuthor: input.resourceAuthor, readingStatus: input.readingStatus, createdAt });
        return relations.reduce((next, relation) => executeDomainCommand(next, { type: "link_knowledge", id: relation.id!, knowledgeItemId: id, ...relation.target, meaning: relation.meaning, createdAt }), created);
      };
      await mutationCoordinator.run({
        key: `knowledge:${id}`,
        apply: () => {
          const original = stateRef.current;
          const base = withHydrated(original);
          return {
            nextState: applyCreate(base),
            rollback: (currentState: AppState) => restoreMutationScopes(currentState, original, scopes),
            reapply: (fresh: AppState) => applyCreate(withHydrated(fresh))
          };
        },
        persist: async () => {
          if (mode !== "demo") await runRemote(async () => await (await loadRepository()).createKnowledgeRemote(stateRef.current.workspaceId!, id, input, relations), `knowledge:${id}`);
        }
      });
      await invalidateActiveWorkspaceQueries();
      return id;
    },
    async recordActionResult(actionId: string, result: ActionResultInput) {
      const requestedIdentity = identityKey;
      const current = await ensureWorkspaceState();
      if (mode !== "demo" && !current.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy."));
      const existingLink = current.knowledgeLinks.find((link) => link.actionId === actionId && link.meaning === "result");
      if (existingLink) return existingLink.knowledgeItemId;
      // Completed Actions may be shown by a detail query while absent from
      // the bounded Workspace page, including after the completion refresh.
      const action = current.actions.find((candidate) => candidate.id === actionId)
        ?? (mode === "demo" ? undefined : await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadAction(actionId));
      if (!action) throw new Error("action_not_found");
      const withAction = (base: AppState): AppState => {
        if (identityRef.current !== requestedIdentity || base.workspaceId !== current.workspaceId) throw new Error("workspace_access_denied");
        return base.actions.some((candidate) => candidate.id === actionId) ? base : { ...base, actions: [...base.actions, action] };
      };
      const knowledgeId = result.kind === "existing" ? result.knowledgeItemId : crypto.randomUUID();
      const linkId = crypto.randomUUID();
      const progressId = action.goalId ? crypto.randomUUID() : undefined;
      const createdAt = new Date().toISOString();
      const scopes: MutationScope[] = [{ collection: "knowledge", ids: result.kind === "new" ? [knowledgeId] : [] }, { collection: "knowledgeLinks", ids: [linkId] }, { collection: "progressEntries", ids: progressId ? [progressId] : [] }];
      const command = { type: "record_action_result", actionId, result, knowledgeId, linkId, progressId, createdAt } as const;
      await mutationCoordinator.run({
        key: `action:${actionId}:result`,
        apply: () => {
          const previous = stateRef.current;
          return {
            nextState: executeDomainCommand(withAction(previous), command),
            rollback: (base: AppState) => restoreMutationScopes(base, previous, scopes),
            reapply: (fresh: AppState) => executeDomainCommand(withAction(fresh), command)
          };
        },
        persist: async () => {
          if (mode !== "demo") await runRemote(async () => await (await loadRepository()).recordActionResultRemote(current.workspaceId!, actionId, result, knowledgeId, linkId, progressId), `action:${actionId}:result`);
        }
      });
      return knowledgeId;
    },
    async saveActionView(view, expectedVersion) {
      const command = { type: "save_action_view", view, expectedVersion } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, "saved-action-views", command, [{ collection: "savedActionViews", ids: [view.id] }], async () => {
        if (mode !== "demo") {
          const { error } = await getSupabase().rpc("save_action_view", { target_workspace_id: stateRef.current.workspaceId, target_id: view.id, target_name: view.name, target_filters: view.filters, target_position: view.position, expected_version: expectedVersion });
          if (error) throw new Error(error.message.includes("limit") ? t("Możesz zapisać maksymalnie 5 widoków.") : error.message.includes("conflict") ? t("Widok zmienił się na innym urządzeniu. Odśwież listę.") : t("Nie udało się zapisać widoku. Sprawdź dostępność migracji i spróbuj ponownie."));
        }
      });
    },
    async deleteActionView(id, expectedVersion) {
      const command = { type: "delete_action_view", id, expectedVersion } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, "saved-action-views", command, [{ collection: "savedActionViews", ids: [id] }], async () => {
        if (mode !== "demo") {
          const { error } = await getSupabase().rpc("delete_action_view", { target_id: id, expected_version: expectedVersion });
          if (error) throw new Error(t("Nie udało się usunąć widoku. Odśwież listę i spróbuj ponownie."));
        }
      });
    },
    async updateKnowledge(knowledgeId, changes, requestedVersion) {
      await hydrateKnowledge([knowledgeId]);
      const { goalIds, removeLinkIds, ...knowledgeChanges } = changes;
      const removedIds = new Set(removeLinkIds);
      let expectedVersion = 1;
      let goalLinks: Array<{ id: string; goalId: string }> | undefined;
      let failed = false;
      await mutationCoordinator.run({
        key: `knowledge:${knowledgeId}`,
        apply: () => {
          const previous = stateRef.current;
          const previousItem = previous.knowledge.find((item) => item.id === knowledgeId);
          expectedVersion = requestedVersion ?? previousItem?.version ?? 1;
          const changedAt = new Date().toISOString();
          goalLinks = goalIds === undefined ? undefined : [...new Set(goalIds)].map((goalId) => ({
            id: previous.knowledgeLinks.find((link) => link.knowledgeItemId === knowledgeId && link.goalId === goalId && !removedIds.has(link.id))?.id ?? crypto.randomUUID(),
            goalId
          }));
          const previousGoalLinkIds = goalLinks ? previous.knowledgeLinks.filter((link) => link.knowledgeItemId === knowledgeId && link.goalId).map((link) => link.id) : [];
          const linkIds = [...removedIds, ...previousGoalLinkIds, ...(goalLinks ?? []).map((link) => link.id)];
          const command = { type: "update_knowledge", knowledgeId, expectedVersion, ...knowledgeChanges, goalLinks, removeLinkIds, changedAt } as const;
          return {
            nextState: executeDomainCommand(previous, command),
            rollback: (current: AppState) => restoreMutationScopes(current, previous, [{ collection: "knowledge", ids: [knowledgeId] }, { collection: "knowledgeLinks", ids: linkIds }]),
            reapply: (fresh: AppState) => executeDomainCommand(fresh, command)
          };
        },
        persist: async () => {
          if (mode === "demo") return;
          try {
            await runRemote(async () => (await loadRepository()).updateKnowledgeRemote(knowledgeId, expectedVersion, knowledgeChanges, goalLinks, removeLinkIds), `knowledge:${knowledgeId}`);
          } catch (error) {
            failed = true;
            throw error;
          }
        },
        reconcile: async () => {
          if (!failed) return undefined;
          const refreshed = await remoteQuery.refetch();
          return refreshed.data ? migrateLegacyWorkspaceState(refreshed.data) : undefined;
        }
      });
    },
    async setVisibility(entityType, entityId, visibility) {
      const current = entityType === "knowledge" ? await hydrateKnowledge([entityId]) : await ensureWorkspaceState();
      const item = entityType === "knowledge" ? current.knowledge.find((entry) => entry.id === entityId) : undefined;
      const command = { type: "set_visibility", entityType, entityId, visibility, changedAt: new Date().toISOString() } as const;
      await runScopedCommand(mutationCoordinator, () => stateRef.current, `${entityType}:${entityId}:visibility`, command, [{ collection: entityType === "project" ? "projects" : "knowledge", ids: [entityId] }], async () => {
        if (mode !== "demo") await runRemote(async () => (await loadRepository()).setEntityVisibilityRemote(entityId, visibility), `${entityType}:${entityId}:visibility`);
      }, (base) => item && !base.knowledge.some((entry) => entry.id === entityId) ? { ...base, knowledge: [...base.knowledge, item] } : base);
    },
    async setAIProposal(aiProposal) {
      await ensureWorkspaceState();
      const pendingProposal = stateRef.current.aiProposals.find((proposal) => proposal.status === "pending");
      const proposalId = stateRef.current.aiProposalId;
      const executionId = aiProposal === "approved" ? crypto.randomUUID() : undefined;
      const command = pendingProposal ? {
        type: "decide_ai_proposal",
        proposalId: pendingProposal.id,
        decision: aiProposal === "approved" ? "approved" : "rejected",
        executionId,
        decidedAt: new Date().toISOString()
      } as const : undefined;
      const proposal = pendingProposal;
      if (!command || !proposal || mode === "demo" || !proposalId) {
        setState((current) => command ? executeDomainCommand(current, command) : { ...current, aiProposal });
        return;
      }
      try {
        await mutationCoordinator.run({
          key: `ai-proposal:${proposalId}`,
          apply: () => {
            const previous = stateRef.current;
            return {
              nextState: executeDomainCommand(previous, command),
              rollback: (current: AppState) => ({
                ...restoreMutationScopes(current, previous, [
                  { collection: "aiProposals", ids: [proposal.id] },
                  { collection: "aiExecutions", ids: executionId ? [executionId] : [] }
                ]),
                aiProposal: previous.aiProposal
              }),
              reapply: (fresh: AppState) => executeDomainCommand(fresh, command)
            };
          },
          persist: async () => {
            await runRemote(async () => await (await loadRepository()).decideAIProposalRemote(proposalId, aiProposal), `ai-proposal:${proposalId}`);
          }
        });
      } catch {
        // The coordinator keeps the keyed error visible without leaking a rejected click promise.
      }
    },
    async completeReview(summary = "", type = "weekly", answers = {}, templateVersion = 1, idempotencyKey?: string, metadata?: WeeklyReviewSaveMetadata) {
      const completedAt = new Date().toISOString();
      const reviewId = idempotencyKey ?? crypto.randomUUID();
      const current = await ensureWorkspaceState();
      const revision = metadata ? Math.max(0, ...current.reviews.filter((review) => review.periodStart === metadata.periodStart).map((review) => review.revision ?? 0)) + 1 : undefined;
      const command = { type: "complete_review", reviewId, reviewType: type, templateVersion, answers, summary, completedAt, ...metadata, ...(revision ? { revision } : {}) } as const;
      let remoteReview: unknown;
      try {
        await mutationCoordinator.run({
          key: `review:${reviewId}`,
          apply: () => {
            const previous = stateRef.current;
            return {
              nextState: executeDomainCommand(previous, command),
              rollback: (currentState: AppState) => ({
                ...restoreMutationScopes(currentState, previous, [{ collection: "reviews", ids: [reviewId] }]),
                reviewCompletedAt: previous.reviewCompletedAt
              }),
              reapply: (fresh: AppState) => executeDomainCommand(fresh, command)
            };
          },
          persist: async () => {
            if (mode !== "demo" && current.workspaceId && user) await runRemote(async () => {
              remoteReview = await (await loadRepository()).completeReviewRemote(stateRef.current.workspaceId!, summary, answers, templateVersion, idempotencyKey, metadata);
            }, `review:${reviewId}`);
          },
          reconcile: async () => {
            if (templateVersion < 3 || !remoteReview || typeof remoteReview !== "object") return undefined;
            const persisted = remoteReview as { id?: unknown; revision?: unknown; completed_at?: unknown };
            if (persisted.id !== reviewId || typeof persisted.revision !== "number") return undefined;
            const currentState = stateRef.current;
            return {
              ...currentState,
              reviews: currentState.reviews.map((review) => review.id === reviewId ? {
                ...review,
                revision: persisted.revision as number,
                ...(typeof persisted.completed_at === "string" ? { completedAt: persisted.completed_at } : {})
              } : review)
            };
          }
        });
        return true;
      } catch {
        return false;
      }
    },
    async exportData() {
      if (mode === "demo") {
        return { format: "developer-command-center/export", version: 1, exportedAt: new Date().toISOString(), mode: "demo", state };
      }
      if (!state.workspaceId) throw new Error(t("Brak aktywnej przestrzeni pracy do eksportu."));
      const repository = await loadRepository();
      return repository.exportWorkspaceRemote(state.workspaceId);
    },
    async reload() {
      if (mode === "demo") {
        setState((current) => releaseDueInboxItems(current, new Date()));
        await refreshWorkspace(true);
        return;
      }
      if (stateRef.current.workspaceId) await runRemote(async () => { await (await loadRepository()).releaseDueInboxItemsRemote(stateRef.current.workspaceId!); });
      await refreshWorkspace(true);
    },
    resetDemo() {
      localStorage.removeItem(STORAGE_KEY);
      void localRepository.clear();
      setState(cloneDemoState());
    }
  }), [needsBootstrap, captureQuery.isPending, aiGoalReview, aiGoalReviewCheckedAt, aiGoalReviewError, aiGoalReviewFreshness, aiGoalReviewReadError, aiGoalReviewReadStatus, aiGoalReviewStatus, applyRemoteSnapshot, dataFreshness, ensureWorkspaceState, hydrateInbox, hydrateKnowledge, identityKey, invalidateActiveWorkspaceQueries, localHydrated, localRepository, mode, mutationCoordinator, queryClient, refreshLatestGoalReview, refreshWorkspace, releaseDueInbox, remoteQuery, resolveActionForMutation, runRemote, state, syncState, user]);

  const initialQuery = needsBootstrap ? captureQuery : remoteQuery;
  const ready = fullReady || (needsBootstrap && loaded?.identity === identityKey);
  if ((mode === "supabase" && !ready && !(initialQuery.isError && !initialQuery.data)) || (mode === "demo" && !localHydrated)) {
    return <AppLoading label={t("Ładowanie przestrzeni pracy…")} />;
  }
  if (mode === "supabase" && !ready && initialQuery.isError) {
    const message = initialQuery.error instanceof Error ? initialQuery.error.message : t("Nie udało się załadować przestrzeni pracy.");
    return <div className="workspace-error" role="alert"><span className="loading-mark">!</span><h1>{t("Nie udało się otworzyć przestrzeni pracy")}</h1><p>{message}</p><button className="button button-primary" onClick={() => void initialQuery.refetch()}>{t("Spróbuj ponownie")}</button></div>;
  }
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
