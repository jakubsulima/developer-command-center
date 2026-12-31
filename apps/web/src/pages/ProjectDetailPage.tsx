import { AddMenu } from "../components/AddMenu";
import { knowledgeListExcerpt } from "../domain/knowledgeNote";
import { t } from "../i18n/language";
import { GroupedProjectActions } from "../components/GroupedProjectActions";
import { ProjectActionFilterPicker } from "../components/ProjectActionFilterPicker";
import { WorkspaceListRow } from "../components/WorkspaceListRow";
import { ActionListRow } from "../components/ActionListRow";
import { completeActionWithUndo } from "../components/completeActionWithUndo";
import { useAuth } from "../auth/useAuth";
import { requestAppQuickAdd } from "../components/appQuickAddRequest";
import { CurrentWeekPlanNotice } from "../components/CurrentWeekPlanNotice";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { useCurrentWeekPlan } from "../hooks/useCurrentWeekPlan";
import { AIContextExport } from "../components/AIContextExport";
import { readingPositionLabel } from "../domain/readingProgress";
import { ProjectCategoryPicker } from "../components/ProjectCategoryPicker";
import { ProjectPresetPicker } from "../components/ProjectPresetPicker";
import { DraftStatus } from "../components/DraftStatus";
import { horizontalTabIndex } from "../components/horizontalTabIndex";
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { Archive, ArrowRight, Beaker, BookMarked, BookOpen, CalendarDays, ChevronRight, Circle, CircleCheck, CircleX, Clock3, FileText, Flag, FolderKanban, History, ListChecks, LoaderCircle, MoreHorizontal, Pencil, ShieldAlert, SkipForward, Trash2 } from "lucide-react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { Modal } from "../components/Modal";
import { Button, EmptyState, Panel } from "../components/ui";
import { actionStatusLabels, goalStatusLabels, knowledgeProjectSourceLabels, knowledgeKindLabels, readingStatusLabels } from "../domain/labels";
import { compactTabsVariants } from "../components/ui-variants";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useActionFeedback } from "../components/action-feedback-context";
import { ContextNavigation } from "../components/ContextNavigation";
import { breadcrumbsForPage, locationAddress, type NavigationBreadcrumb } from "../domain/navigation";
import { projectProjection, projectSignal } from "../domain/projectModule";
import { resolveKnowledgeProjectContexts } from "../domain/knowledge";
import { filterableKnowledgeKinds } from "../domain/knowledge-kinds";
import { isProjectTab, tabLabels, primaryLabels, isProjectPreset, normalizeProjectPreset, projectPresets } from "../domain/projectPresets";
import type { KnowledgeItem, ProjectPreset, ReadingStatus } from "../domain/types";
import { ActionStatusDialog, ActionStatusHoldHint, type ActionStatusTarget, type ProjectActionStatus } from "../components/ActionStatusControls";
import { isActionInTodayProjection, localDateForTimeZone } from "../domain/activity";
import { resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { hasActiveActionContext } from "../domain/actionsList";
import { useProjectKnowledgeItems } from "../hooks/useProjectKnowledgeItems";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { actionGroupType, actionGroupTypeLabels } from "../domain/actionGroups";
import { isWaitingAction } from "../domain/blockerReview";
import { isOpenAction } from "../domain/weeklyReview";
import { ProjectOverviewContext } from "../components/ProjectOverview";
import { useLaptopLayout } from "../hooks/useDesktopLayout";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import type { AppShellAddAction } from "../components/AppShell";
import "../components/project-workspace.css";


type ProjectView = "overview" | "goals" | "actions" | "knowledge";
type ProjectHistoryFilter = "current" | "history";
import type { ProjectActionFilter, ProjectLayout, ProjectPrimary } from "../domain/types";
import { projectActionFilterLabels, resolveLayout, validLayout } from "../domain/projectPresets";
type ProjectEditValue = { layout?: ProjectLayout; name: string; description: string; categoryIds: string[]; projectTypeId?: string; preset: ProjectPreset };

function isProjectEditValue(value: unknown): value is ProjectEditValue {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<ProjectEditValue>;
  return validLayout(draft.layout) && typeof draft.name === "string" && typeof draft.description === "string"
    && Array.isArray(draft.categoryIds) && draft.categoryIds.every((id) => typeof id === "string")
    && (draft.projectTypeId === undefined || typeof draft.projectTypeId === "string") && isProjectPreset(draft.preset);
}

function isProjectActionFilter(value: string | null): value is ProjectActionFilter {
  return value !== null && Object.hasOwn(projectActionFilterLabels, value);
}

function readSavedActionFilter(key: string | undefined): ProjectActionFilter | undefined {
  try {
    const value = key ? localStorage.getItem(key) : null;
    if (isProjectActionFilter(value)) return value;
  } catch { /* Storage may be disabled. */ }
  return undefined;
}

export function ProjectDetailPage() {
  const showAllSections = useLaptopLayout();
  const { projectId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { state, loading, mode, linkKnowledge, updateArea, setAreaVisibility, setActionStatus, undoActionCompletion } = useStore();
  const mutation = useKeyedMutation();
  const { notifyActionStatus, notifyUndo, notifySuccess } = useActionFeedback();
  const project = projectProjection(state, projectId ?? "");
  const projectKnowledgeQuery = useProjectKnowledgeItems(projectId ?? "");
  const now = useWorkspaceClock();
  const planRead = useCurrentWeekPlan(now);
  const currentPlan = planRead.plan;
  const signal = project ? projectSignal(state, project.id, now, currentPlan?.snapshot?.plan.selectedGoals.map((goal) => goal.id)) : undefined;

  const [dialog, setDialog] = useState<"existing-material" | "existing-book" | "edit" | "archive" | "trash">();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusTarget, setStatusTarget] = useState<ActionStatusTarget>();
  const tabId = useId();
  const preset = normalizeProjectPreset(project?.preset);
  const custom = state.projectTypes?.find(type => type.id === project?.projectTypeId);
  const layout = resolveLayout(preset, custom, project?.layout);
  const booksOnly = dialog === "existing-book";
  const choosingMaterial = (booksOnly || dialog === "existing-material") && project?.visibility === "active";
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<KnowledgeItem["type"]>();
  const openLibrary = (books = false) => {
    setSearch(""); setKind(undefined); setError("");
    setDialog(books ? "existing-book" : "existing-material");
  };
  const materialsQuery = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, {
    knowledgeVisibility: "active", resourceFormat: booksOnly ? "book" : undefined,
    knowledgeKind: booksOnly ? "resource" : kind, searchText: search.trim()
  }, choosingMaterial);
  const directIds = useMemo(() => new Set(state.knowledgeLinks.filter(link => link.areaId === projectId)
    .map(link => link.knowledgeItemId)), [projectId, state.knowledgeLinks]);
  const availableMaterials = useMemo(() => {
    if (!choosingMaterial || !materialsQuery.data) return [];
    const candidates = new Map(materialsQuery.data.items.map(item => [item.id, item]));
    for (const item of state.knowledge) if (candidates.has(item.id)) candidates.set(item.id, item);
    return [...candidates.values()].filter(item => (!booksOnly || item.resourceFormat === "book")
      && !item.archivedAt && !item.trashedAt && !directIds.has(item.id));
  }, [choosingMaterial, booksOnly, materialsQuery.data, directIds, state.knowledge]);
  const indirectSources = useMemo(() => {
    const linked = new Set(projectKnowledgeQuery.ids);
    const labels = new Map<string, string>();
    for (const item of availableMaterials) {
      if (!linked.has(item.id)) continue;
      const sources = resolveKnowledgeProjectContexts(state, item.id).filter(context => context.projectId === projectId);
      labels.set(item.id, [...new Set(sources.map(context => knowledgeProjectSourceLabels[context.source]))].join(", "));
    }
    return labels;
  }, [availableMaterials, projectId, projectKnowledgeQuery.ids, state]);
  const initialProjectForm = {
    name: project?.name ?? "",
    description: project?.description ?? "",
    categoryIds: project?.categoryIds ?? [],
    projectTypeId: project?.projectTypeId,
    layout: project?.layout,
    preset
  };
  const projectDraft = usePersistentDraft("project-edit", initialProjectForm, 450, {
    targetId: projectId,
    enabled: Boolean(project),
    validate: isProjectEditValue
  });
  const { value: projectForm, setValue: setProjectForm } = projectDraft;
  const startKey = user && projectId && (state.workspaceId || mode === "demo")
    ? `command-project-start-view:${user.id}:${state.workspaceId ?? "demo-workspace"}:${projectId}` : undefined;
  const [startDraft, setStartDraft] = useState("");
  const [storageError, setStorageError] = useState(false);
  let savedStart: string | null = null;
  try { if (startKey) savedStart = localStorage.getItem(startKey); } catch { /* use the project default */ }
  const start = isProjectTab(savedStart) ? savedStart : "";
  const defaultView = start && layout.visible.includes(start) ? start : layout.defaultView;
  const preview = resolveLayout(projectForm.preset, state.projectTypes?.find(type => type.id === projectForm.projectTypeId), projectForm.layout);
  const requestedView = searchParams.get("view");
  const view = isProjectTab(requestedView) ? requestedView : defaultView;
  const temporary = !layout.visible.includes(view);
  const orderedViews = temporary ? [view] : layout.visible;
  const tabbed = orderedViews.length > 1;
  const goalFilter: ProjectHistoryFilter = searchParams.get("goals") === "history" ? "history" : "current";
  const requestedActionFilter = searchParams.get("actions");
  const filterStorageKey = user && projectId && (state.workspaceId || mode === "demo")
    ? `command-project-action-filter:${user.id}:${state.workspaceId ?? "demo-workspace"}:${projectId}`
    : undefined;
  const savedFilter = readSavedActionFilter(filterStorageKey);
  const [resetFilter, setResetFilter] = useState(false);
  const actionFilter = isProjectActionFilter(requestedActionFilter) ? requestedActionFilter : savedFilter ?? layout.actionFilter;
  const readingStatusValue = searchParams.get("readingStatus");
  const readingStatusFilter = layout.books && (["to_read", "reading", "read", "paused", "abandoned"] as string[]).includes(readingStatusValue ?? "") ? readingStatusValue as ReadingStatus : undefined;
  useEffect(() => {
    if (project && readingStatusValue && !readingStatusFilter) { const next = new URLSearchParams(searchParams); next.delete("readingStatus"); setSearchParams(next, { replace: true, state: location.state }); }
  }, [location.state, project, readingStatusFilter, readingStatusValue, searchParams, setSearchParams]);
  const updateProjectParam = (key: "view" | "goals" | "actions" | "readingStatus" | "kind", value: string, defaultValue?: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === defaultValue) next.delete(key); else next.set(key, value);
    setSearchParams(next, { replace: true, state: location.state });
  };
  const setView = (next: ProjectView) => updateProjectParam("view", next, defaultView);
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = horizontalTabIndex(event.key, index, orderedViews.length);
    if (nextIndex === undefined) return;
    event.preventDefault();
    const nextView = orderedViews[nextIndex]!;
    setView(nextView);
    document.getElementById(`${tabId}-tab-${nextView}`)?.focus();
  };
  const setGoalFilter = (next: ProjectHistoryFilter) => updateProjectParam("goals", next, "current");
  const setActionFilter = (next: ProjectActionFilter) => {
    try { if (filterStorageKey) localStorage.setItem(filterStorageKey, next); } catch { /* The current URL still tracks the filter. */ }
    updateProjectParam("actions", next);
  };

  const goals = useMemo(() => state.goals.filter((goal) => goal.areaId === projectId && goal.visibility === "active"), [projectId, state.goals]);
  const goalIds = useMemo(() => new Set(goals.map((goal) => goal.id)), [goals]);
  const projectVisibility = project?.visibility;
  const actions = useMemo(() => state.actions.filter((action) => {
    const belongsToProject = action.areaId === projectId || Boolean(action.goalId && goalIds.has(action.goalId));
    return belongsToProject && !action.trashedAt && (!action.archivedAt || !isOpenAction(action))
      && (projectVisibility !== "active" || hasActiveActionContext(state, action));
  }), [goalIds, projectId, projectVisibility, state]);
  const knowledge = projectKnowledgeQuery.items;
  const kindParam = searchParams.get("kind");
  const knowledgeKind = kindParam === "all" ? "all" : filterableKnowledgeKinds.find(key => key === kindParam) ?? layout.knowledgeKind;
  const displayedKnowledge = knowledge.filter(item => (!readingStatusFilter || item.resourceFormat === "book" && item.readingStatus === readingStatusFilter)
    && (knowledgeKind === "all" || item.type === knowledgeKind));
  const knowledgeGroups = layout.grouped
    ? filterableKnowledgeKinds.map(key => ({ key, items: displayedKnowledge.filter(item => item.type === key) })).filter(group => group.items.length)
    : [{ key: undefined, items: displayedKnowledge }];
  const openActions = actions.filter(isOpenAction);
  const historicalActions = actions.filter((action) => !isOpenAction(action));
  const today = localDateForTimeZone(new Date(), state.workspaceTimezone);
  const statusActionFilterOptions = [
    { value: "open" as const, label: projectActionFilterLabels.open, count: openActions.length, icon: <ListChecks /> },
    { value: "ready" as const, label: projectActionFilterLabels.ready, count: actions.filter((action) => action.status === "ready").length, icon: <Circle className="action-status-glyph" aria-hidden="true" /> },
    { value: "in_progress" as const, label: projectActionFilterLabels.in_progress, count: actions.filter((action) => action.status === "in_progress").length, icon: <LoaderCircle className="action-status-glyph" aria-hidden="true" /> },
    { value: "testing" as const, label: projectActionFilterLabels.testing, count: actions.filter((action) => action.status === "testing").length, icon: <Beaker className="action-status-glyph" aria-hidden="true" /> },
    { value: "blocked" as const, label: projectActionFilterLabels.blocked, count: actions.filter((action) => action.status === "blocked").length, icon: <ShieldAlert className="action-status-glyph" aria-hidden="true" /> },
    { value: "waiting" as const, label: projectActionFilterLabels.waiting, count: actions.filter((action) => isWaitingAction(action, today)).length, icon: <Clock3 aria-hidden="true" /> },
    { value: "completed" as const, label: projectActionFilterLabels.completed, count: actions.filter((action) => action.status === "completed").length, icon: <CircleCheck className="action-status-glyph" aria-hidden="true" /> },
    { value: "skipped" as const, label: projectActionFilterLabels.skipped, count: actions.filter((action) => action.status === "skipped").length, icon: <SkipForward className="action-status-glyph" aria-hidden="true" /> },
    { value: "cancelled" as const, label: projectActionFilterLabels.cancelled, count: actions.filter((action) => action.status === "cancelled").length, icon: <CircleX className="action-status-glyph" aria-hidden="true" /> }
  ];
  const scheduleActionFilterOptions = [
    { value: "today" as const, label: projectActionFilterLabels.today, count: openActions.filter((action) => isActionInTodayProjection(action, today)).length, icon: <CalendarDays /> },
    { value: "overdue" as const, label: projectActionFilterLabels.overdue, count: openActions.filter((action) => Boolean(action.scheduledFor && action.scheduledFor < today)).length, icon: <Clock3 /> },
    { value: "unscheduled" as const, label: projectActionFilterLabels.unscheduled, count: openActions.filter((action) => !action.scheduledFor).length, icon: <CalendarDays /> }
  ];
  const currentGoals = goals.filter((goal) => !["achieved", "abandoned"].includes(goal.status));
  const historicalGoals = goals.filter((goal) => ["achieved", "abandoned"].includes(goal.status));
  const displayedGoals = goalFilter === "current" ? currentGoals : historicalGoals;
  const displayedActions = actionFilter === "history" ? historicalActions : actions.filter((action) => {
    if (["ready", "in_progress", "testing", "blocked", "completed", "skipped", "cancelled"].includes(actionFilter)) return action.status === actionFilter;
    if (actionFilter === "waiting") return isWaitingAction(action, today);
    if (actionFilter === "today") return openActions.includes(action) && isActionInTodayProjection(action, today);
    if (actionFilter === "overdue") return openActions.includes(action) && Boolean(action.scheduledFor && action.scheduledFor < today);
    if (actionFilter === "unscheduled") return openActions.includes(action) && !action.scheduledFor;
    return openActions.includes(action);
  });
  const signalHeading = signal?.kind === "blocked" || signal?.kind === "overdue" ? t("Do decyzji")
    : signal?.kind === "today" ? t("Na dziś")
    : signal?.kind === "next" ? t("Następne działanie") : t("Najbliższy krok");
  const signalAction = signal?.actionId ? actions.find((action) => action.id === signal.actionId) : undefined;
  const featuredAction = showAllSections && signalAction && displayedActions.includes(signalAction) ? signalAction : undefined;
  const listedActions = showAllSections
    ? displayedActions.filter((action) => action !== featuredAction)
      .sort((a, b) => Number(b.isNext) - Number(a.isNext) || (a.scheduledFor ?? "9999").localeCompare(b.scheduledFor ?? "9999") || a.position - b.position)
    : displayedActions;
  if (!project && loading) return <AppShell navigationReady={false}><p role="status">{t("Ładowanie…")}</p></AppShell>;
  if (!project) return <AppShell><EmptyState icon={<FolderKanban />} title={t("Nie znaleziono Projektu")} detail={t("Ten Projekt nie istnieje albo nie jest już dostępny.")} action={<Button onClick={() => navigate("/projects")}>{t("Wróć do Projektów")}</Button>} /></AppShell>;
  const projectQuery = searchParams.toString();
  const projectUrl = `/projects/${encodeURIComponent(project.id)}${projectQuery ? `?${projectQuery}` : ""}`;
  const projectBreadcrumbs: NavigationBreadcrumb[] = breadcrumbsForPage(location.state, [{ label: t("Projekty"), to: "/projects" }], { label: project.name, to: projectUrl });
  const projectNavigation = { breadcrumbs: projectBreadcrumbs, returnTo: locationAddress(location), returnLabel: t("Projekt: {0}", project.name) };
  const run = async (operation: () => Promise<unknown>, onSuccess: () => void) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try { await operation(); onSuccess(); setDialog(undefined); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t("Nie udało się zapisać zmian.")); }
    finally { setSaving(false); }
  };

  const linkMaterial = (item: KnowledgeItem) => void run(async () => {
    if (!directIds.has(item.id)) await linkKnowledge(item.id, { areaId: project.id }, booksOnly ? "material" : "reference");
  }, () => { if (readingStatusFilter) updateProjectParam("readingStatus", "all", "all"); });
  const closeStatusEditor = () => setStatusTarget(undefined);
  const renderAction = (action: typeof actions[number], { featured = false, description }: {
    featured?: boolean;
    description?: string;
  } = {}) => {
    const statusKey = `project-action-status:${action.id}`;
    const readOnly = project.visibility !== "active" || Boolean(action.archivedAt || action.archivedContext);
    const error = mutation.error(statusKey);
    const group = action.goalId ? goals.find((goal) => goal.id === action.goalId) : undefined;
    const cardId = featured && !showAllSections ? "project-now-card" : undefined;
    const indicator = featured ? (showAllSections ? signalHeading : undefined) : action.isNext ? t("Następne") : undefined;
    const hasBlocker = action.status === "blocked" && Boolean(action.blocker);
    const signalDescription = hasBlocker || action.scheduledFor ? undefined : signal?.description;
    const rowDescription = showAllSections
      ? action.detail || (featured ? signalDescription : undefined)
      : featured && action.scheduledFor ? action.detail : hasBlocker ? undefined : description;
    return <ActionListRow key={action.id} action={action} cardId={cardId} navigation={projectNavigation} showPriority
      className={featured ? "project-overview-featured-action" : undefined}
      linkLabel={showAllSections ? undefined : t("Otwórz Działanie: {0}", action.title)}
      timeZone={state.workspaceTimezone} today={today} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates)} showUnscheduled={false}
      busy={readOnly || mutation.isBusy(statusKey)}
      onOpenStatus={action.archivedAt ? undefined : () => { if (!readOnly) setStatusTarget({ action, menu: true }); }}
      onToggleComplete={action.archivedAt ? undefined : () => {
        if (readOnly) return;
        if (action.status === "completed") {
          void changeActionStatus(action, "ready");
        } else {
          void mutation.run(statusKey, () => completeActionWithUndo({ action, setActionStatus, undoActionCompletion, notifyActionStatus }));
        }
      }}
      context={group ? { label: t("Grupa: {0}", group.title), to: `/goals/${encodeURIComponent(group.id)}` } : undefined}
      indicator={indicator ? <span className="action-next-badge">{indicator}</span> : null}
      tools={featured ? <ChevronRight aria-hidden="true" /> : undefined}
      description={rowDescription}>
      {error && !readOnly ? <p className="inline-mutation-error" role="alert">{error} <button type="button" onClick={() => void mutation.retry(statusKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
    </ActionListRow>;
  };
  const changeActionStatus = async (action: typeof actions[number], status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => {
    const previous = { status: action.status, blocker: action.blocker, reviewOn: action.reviewOn };
    return mutation.run(`project-action-status:${action.id}`, async () => {
      await setActionStatus(action.id, status, blocker, action.version, reviewOn);
      notifyActionStatus({ status, message: t("Status zmieniono na „{0}”.", actionStatusLabels[status]), undo: () => setActionStatus(action.id, previous.status, previous.blocker, action.version + 1, previous.reviewOn ?? null) });
    });
  };
  const openProjectEditor = () => {
    setStartDraft(start);
    setResetFilter(false);

    setError("");
    setDialog("edit");
  };
  const closeProjectEditor = () => {
    if (saving || (projectDraft.dirty && projectDraft.storageKey && !projectDraft.flush())) return;
    setDialog(undefined);
  };
  const saveProject = () => void run(async () => {
    if (projectForm.projectTypeId && projectForm.projectTypeId !== project.projectTypeId &&
      !state.projectTypes?.some(type => type.id === projectForm.projectTypeId && !type.archived)) {
      throw new Error(t("Wybierz dostępny szablon projektu."));
    }
    if (projectDraft.dirty) await updateArea(project.id, { ...projectForm,
      layout: state.layoutUnavailable ? undefined : projectForm.layout ?? (project.layout ? null : undefined),
      projectTypeId: projectForm.projectTypeId ?? (project.projectTypeId ? null : undefined) });
  }, () => {
    let saved = true;
    if (start !== startDraft && startKey) {
      try {
        if (startDraft) localStorage.setItem(startKey, startDraft);
        else localStorage.removeItem(startKey);
        setStorageError(false);
      } catch { saved = false; setStorageError(true); }
    }
    if (resetFilter && filterStorageKey) {
      try { localStorage.removeItem(filterStorageKey); setStorageError(false); }
      catch { saved = false; setStorageError(true); }
    }
    projectDraft.clear(projectForm);
    if (resetFilter || JSON.stringify(projectForm.layout) !== JSON.stringify(project.layout) || projectForm.preset !== preset || projectForm.projectTypeId !== project.projectTypeId || start !== startDraft) {
      const next = new URLSearchParams(searchParams);
      next.delete("view");
      next.delete("readingStatus");
      next.delete("kind");
      next.delete("actions");
      setSearchParams(next, { replace: true, state: location.state });
    }
    if (saved || projectDraft.dirty) notifySuccess(t("Zapisano zmiany w Projekcie."));
  });
  const closeProjectMenu = (target: HTMLElement) => target.closest("details")?.removeAttribute("open");
  const openActionForm = () => requestAppQuickAdd({ mode: "action", areaId: project.id, draftKey: `project-${project.id}-actions` });
  const openGroupForm = () => requestAppQuickAdd({ mode: "goal", areaId: project.id, draftKey: `project-${project.id}-goals` });
  const selectedProjectCategories = (state.projectCategories ?? []).filter((category) => project.categoryIds?.includes(category.id));
  const bookRequest = { mode: "library" as const, libraryKind: "resource" as const, isBook: true, areaId: project.id, draftKey: `project-${project.id}-knowledge` };
  const actionsByKey = {
    action: { label: t("Działanie"), icon: <ListChecks />, request: { mode: "action", areaId: project.id, pinnedToToday: false, draftKey: `project-${project.id}-actions` } },
    goal: { label: t("Grupa działań"), icon: <Flag />, request: { mode: "goal", areaId: project.id, draftKey: `project-${project.id}-goals` } },
    book: { label: t("Książka"), icon: <BookMarked />, request: bookRequest },
    note: { label: t("Notatka"), icon: <FileText />, request: { mode: "library", libraryKind: "note", areaId: project.id, draftKey: bookRequest.draftKey } },
    resource: { label: t("Materiał"), icon: <FileText />, request: { mode: "library", libraryKind: "resource", areaId: project.id, draftKey: bookRequest.draftKey } },
    decision: { label: t("Decyzja"), icon: <FileText />, request: { mode: "library", libraryKind: "decision", areaId: project.id, draftKey: bookRequest.draftKey } }
  } as const;
  const available = (key: ProjectPrimary) => key !== layout.primary && (layout.books || key !== "book");
  const shortcuts = layout.shortcuts.filter(available);
  const extra = (Object.keys(actionsByKey) as ProjectPrimary[]).filter(key => available(key) && !shortcuts.includes(key));
  const addAction: AppShellAddAction = {
    label: primaryLabels[layout.primary], ariaLabel: primaryLabels[layout.primary],
    quickAdd: actionsByKey[layout.primary].request,
    menuLabel: t("Dodaj w Projekcie {0}", project.name),
    shortcutCount: shortcuts.length,
    menu: [...shortcuts, ...extra].map(key => actionsByKey[key])
  };
  const historyActionFilterOption = { value: "history" as const, label: projectActionFilterLabels.history, count: historicalActions.length, icon: <History /> };
  const showKnowledgeFilters = knowledge.length > 0 || knowledgeKind !== "all" || readingStatusFilter;
  const knowledgeTypeFilter = <select aria-label={t("Typ Wiedzy")} value={knowledgeKind} onChange={event => updateProjectParam("kind", event.target.value, layout.knowledgeKind)}>
    <option value="all">{t("Wszystkie typy")}</option>
    {filterableKnowledgeKinds.map(key => <option value={key} key={key}>{knowledgeKindLabels[key]}</option>)}
  </select>;
  const sectionClass = showAllSections ? "project-overview-card-section" : undefined;
  const sectionHeadingClass = showAllSections ? "project-list-heading" : "sr-only";
  const blocked = openActions.filter(item => item.status === "blocked");
  const renderSection = {
    overview: () => <div key="overview" className="project-overview-workspace">
      {layout.overview.map(block => {
        if (block === "next") return <section key="next" className="project-overview-priority" aria-labelledby="project-overview-title">
              <div className="project-overview-section-heading">
                <h2 id="project-overview-title"><span className="project-overview-icon"><Flag aria-hidden="true" /></span>{signalHeading}</h2>
              </div>
              {signalAction && signal ? <>
                {project.visibility === "active" ? <ActionStatusHoldHint /> : null}
                <ul className="workspace-list" role="list">{renderAction(signalAction, { featured: true, description: signal.description })}</ul>
              </> : <div className="project-overview-next-copy" data-navigation-card-id="project-now-card" tabIndex={-1}>
                <div>
                  {signal && <h3>{signal.title}</h3>}
                  <p>{signal?.description ?? t("Jego Działania pozostają zachowane w tym kontekście.")}</p>
                </div>
                {!signal ? <Button variant="secondary" onClick={() => setView("actions")}>{t("Pokaż Działania")}</Button>
                  : layout.books || preset === "knowledge" ? <Button variant="primary" onClick={() => setView("knowledge")}>{t("Otwórz Wiedzę")}</Button>
                  : <div className="project-type-actions">
                    {layout.primary !== "action" && <Button variant="primary" onClick={openActionForm}>{t("Dodaj Działanie")}</Button>}
                    {!currentGoals.length && layout.primary !== "goal" && <Button variant="ghost" onClick={openGroupForm}>{t("Utwórz grupę działań")}</Button>}
                  </div>}
              </div>}
              {project.visibility === "active" ? <Button className="project-overview-compact-actions" variant="ghost" onClick={() => setView("actions")}>
                <span>{t("Działania")}</span><small>{t("Otwarte (")}{openActions.length})</small><ArrowRight aria-hidden="true" />
              </Button> : null}
            </section>;
        if (block === "blocked") return <section key={block} className="project-overview-card-section">
          <h2>{t("Blokady")}</h2>
          {blocked.length ? <ul className="workspace-list">{blocked.map(item => renderAction(item))}</ul> : <p>{t("Brak blokad")}</p>}
        </section>;
        const paired = layout.overview.indexOf("knowledge") === layout.overview.indexOf("goals") + 1 && layout.overview.includes("goals");
        if (paired && block === "knowledge") return null;
        return <ProjectOverviewContext key={block} block={paired ? undefined : block} reading={layout.books} goals={currentGoals} knowledge={knowledge}
              navigation={projectNavigation} knowledgeLoading={projectKnowledgeQuery.isPending} knowledgeError={projectKnowledgeQuery.isError}
              onRetryKnowledge={() => void projectKnowledgeQuery.refetch()} onShowGoals={() => setView("goals")} onShowKnowledge={() => setView("knowledge")} />;
      })}
    </div>,
    knowledge: () => <section key="knowledge" className={sectionClass} aria-labelledby="project-knowledge-title">
      <div className="project-detail-section-header">
        <h2 id="project-knowledge-title" className={sectionHeadingClass}>{layout.books ? t("Książki i Wiedza") : t("Wiedza")}{!projectKnowledgeQuery.isPending && !projectKnowledgeQuery.isError && <span aria-hidden="true"> ({displayedKnowledge.length})</span>}</h2>
        {!layout.books && showKnowledgeFilters && <div className="project-list-toolbar">{knowledgeTypeFilter}</div>}
        {layout.books && project.visibility === "active" && <AddMenu textOnly label={t("Połącz")} ariaLabel={t("Połącz z projektem")} items={[
          { label: t("Połącz książkę"), icon: <BookMarked />, onClick: () => openLibrary(true) },
          { label: t("Połącz istniejący wpis"), icon: <BookOpen />, onClick: () => openLibrary() }
        ]} />}
      </div>
      {layout.books && showKnowledgeFilters && <div className="project-list-toolbar">
        <details className="project-reading-filters">
          <summary>{t("Filtry")} · {readingStatusFilter ? readingStatusLabels[readingStatusFilter] : t("Wszystkie książki i materiały")}{knowledgeKind !== "all" && ` · ${knowledgeKindLabels[knowledgeKind]}`}</summary>
          <select aria-label={t("Status czytania")} value={readingStatusFilter ?? "all"} onChange={(event) => updateProjectParam("readingStatus", event.target.value, "all")}>
            <option value="all">{t("Wszystkie książki i materiały")}</option>
            {Object.entries(readingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {knowledgeTypeFilter}
        </details>
      </div>}
      {projectKnowledgeQuery.isError ? <p className="inline-mutation-error" role="alert">{t("Nie udało się wczytać Wiedzy Projektu.")}{" "}<button type="button" onClick={() => void projectKnowledgeQuery.refetch()}>{t("Spróbuj ponownie")}</button></p> : null}
      {showAllSections && projectKnowledgeQuery.isPending && !displayedKnowledge.length ? <p className="project-list-empty" role="status">{t("Ładowanie Wiedzy Projektu…")}</p> : null}
      {displayedKnowledge.length ? knowledgeGroups.map(group => <div key={group.key ?? "all"}>
        {group.key && <h3 className="project-list-heading">{knowledgeKindLabels[group.key]} ({group.items.length})</h3>}
        <ul className="workspace-list" role="list">{group.items.map((item) => {
        const book = item.resourceFormat === "book";
        const body = knowledgeListExcerpt(item);
        const details = book ? [item.resourceAuthor, readingPositionLabel(item), item.readingStatus ? readingStatusLabels[item.readingStatus] : undefined].filter(Boolean).join(" · ") || body : body;
        return <WorkspaceListRow key={item.id} id={item.id} type="knowledge" title={item.title} navigation={projectNavigation} linkLabel={t("Otwórz Wiedzę: {0}", item.title)}
          leading={book ? <BookMarked aria-hidden="true" /> : <FileText aria-hidden="true" />}
          description={[book ? t("Książka") : knowledgeKindLabels[item.type], details].filter(Boolean).join(" · ")} />;
      })}</ul></div>) : !projectKnowledgeQuery.isPending && !projectKnowledgeQuery.isError ? <p className="project-list-empty">{knowledgeKind !== "all" ? t("Brak wpisów tego typu") : preset === "knowledge" ? projectPresets.knowledge.emptyState.description : preset === "study" ? projectPresets.study.emptyState.title : readingStatusFilter ? t("Brak: {0}", readingStatusLabels[readingStatusFilter]) : layout.books ? t("Czytelnia jest pusta") : t("Brak Wiedzy")}</p> : null}
      {!layout.books && project.visibility === "active" && <div className="project-type-actions">
        <Button variant="ghost" onClick={() => openLibrary()}><BookOpen />{t("Połącz istniejący wpis")}</Button>
      </div>}
    </section>,
    goals: () => <section key="goals" className={sectionClass} aria-labelledby="project-goals-title">
      <div className="project-detail-section-header">
        <h2 id="project-goals-title" className={sectionHeadingClass}>{t("Grupy działań")}<span aria-hidden="true"> ({displayedGoals.length})</span></h2>
        {goalFilter === "history" || historicalGoals.length ? <div className="project-list-toolbar">
          <select aria-label={t("Widok grup działań")} value={goalFilter} onChange={(event) => setGoalFilter(event.target.value === "history" ? "history" : "current")}>
            <option value="current">{t("Bieżące grupy")}</option>
            <option value="history">{t("Historia grup działań")}</option>
          </select>
        </div> : null}
      </div>
      {displayedGoals.length ? <ul className="workspace-list" role="list">{displayedGoals.map((goal) => {
        const details = [showAllSections ? actionGroupTypeLabels[actionGroupType(goal)] : undefined, goal.status === "active" ? undefined : goalStatusLabels[goal.status], goal.outcome].filter(Boolean).join(" · ");
        return <WorkspaceListRow key={goal.id} id={goal.id} type="goal" title={goal.title} navigation={projectNavigation} linkLabel={t("Otwórz grupę: {0}", goal.title)}
          leading={<Flag aria-hidden="true" />} description={details} />;
      })}</ul> : <div className="project-group-empty">
        <p className="project-list-empty">{goalFilter === "history" ? t("Historia grup działań jest pusta") : t("Brak bieżących grup")}</p>
        {goalFilter === "current" && project.visibility === "active" && layout.primary !== "goal" && <Button onClick={openGroupForm}>{t("Utwórz grupę działań")}</Button>}
      </div>}
    </section>,
    actions: () => <section key="actions" className={showAllSections ? `${sectionClass} project-overview-actions` : "project-actions-section"} aria-labelledby="project-actions-title">
      <div className="project-detail-section-header">
        <h2 id="project-actions-title" className={sectionHeadingClass}>{t("Działania")}<span aria-hidden="true"> ({displayedActions.length})</span></h2>
        <div className="project-list-toolbar project-action-filter-bar">
          <ProjectActionFilterPicker value={actionFilter} label={projectActionFilterLabels[actionFilter]} active={actionFilter !== "open"} onChange={setActionFilter} groups={[
            { label: "Status", options: statusActionFilterOptions },
            { label: t("Termin"), options: scheduleActionFilterOptions },
            { options: [historyActionFilterOption] }
          ]} />
        </div>
      </div>
      {displayedActions.length && project.visibility === "active" ? <ActionStatusHoldHint /> : null}
      {featuredAction ? <ul className="workspace-list" role="list">{renderAction(featuredAction, { featured: true, description: signal?.description })}</ul> : null}
      {listedActions.length ? <GroupedProjectActions actions={listedActions} className="workspace-list" listAs="ul" renderAction={(action) => renderAction(action)} /> : null}
      {!displayedActions.length ? <>
        <p className="project-list-empty">{actionFilter === "history" ? t("Historia Działań jest pusta") : actionFilter === "open" ? t("Brak otwartych Działań") : t("Brak Działań dla wybranego filtra")}</p>
        {showAllSections && actionFilter === "open" && project.visibility === "active" && layout.primary !== "action" ? <Button onClick={openActionForm}>{t("Dodaj Działanie")}</Button> : null}
      </> : null}
    </section>
  };
  const dashboard = Boolean(project.layout?.sectionOrder || project.layout?.hidden || project.layout?.overview || custom?.layout);
  const primarySection = !dashboard && view === "overview" ? "actions" : view;
  const secondary = orderedViews.filter(key => key !== primarySection && (dashboard || key !== "overview"));
  return <AppShell addAction={project.visibility === "active" ? addAction : undefined}>
    <PageHeading
      className="project-detail-toolbar"
      context={<ContextNavigation current={{ label: project.name, to: projectUrl }} fallbackBreadcrumbs={[{ label: t("Projekty"), to: "/projects" }]} fallbackReturnTo="/projects" fallbackReturnLabel={t("Wszystkie Projekty")} showBack="outside-trail" includeCurrent />}
      action={project.visibility === "active" && <details className="project-more-menu project-management-menu">
          <summary aria-label={t("Opcje Projektu: {0}", project.name)} aria-haspopup="menu" title={t("Opcje Projektu")}><MoreHorizontal aria-hidden="true" /></summary>
          <div role="menu" aria-label={t("Zarządzaj Projektem: {0}", project.name)}>
            <Button role="menuitem" onClick={(event) => {
              event.currentTarget.closest("details")?.querySelector("summary")?.focus({ preventScroll: true });
              closeProjectMenu(event.currentTarget);
              openProjectEditor();
            }}><Pencil aria-hidden="true" />{t("Ustawienia projektu")}</Button>
            <AIContextExport target={{ type: "project", id: project.id }} />
            <div className="project-menu-separator" />
            <Button role="menuitem" variant="ghost" onClick={(event) => { closeProjectMenu(event.currentTarget); setDialog("archive"); }}><Archive aria-hidden="true" />{t("Archiwizuj Projekt")}</Button>
            <Button role="menuitem" variant="ghost" className="project-menu-danger" onClick={(event) => { closeProjectMenu(event.currentTarget); setDialog("trash"); }}><Trash2 aria-hidden="true" />{t("Przenieś do Kosza")}</Button>
          </div>
        </details>}
    />
    {showAllSections && orderedViews.includes("overview") || view === "overview" ? <CurrentWeekPlanNotice read={planRead} /> : null}
    <header className="project-detail-head persistent-project-head">
      <div>
        <div className="project-title-row"><h1>{project.name}</h1></div>
        {selectedProjectCategories.length ? <div className="project-title-categories">{selectedProjectCategories.map((category) => <span key={category.id} className="project-category-chip"><span style={{ backgroundColor: category.color }} />{category.name}</span>)}</div> : null}
        {storageError && <p role="alert">{t("Nie zapisano preferencji na tym urządzeniu.")}</p>}
        {project.projectTypeId && !custom && <p role="alert">{t("Szablon niedostępny")} <Button onClick={() => window.location.reload()}>{t("Spróbuj ponownie")}</Button></p>}
        {custom && <small>{custom.name}{custom.archived && " · " + t("Archiwum")}</small>}
        {project.description ? <p>{project.description}</p> : null}
        {project.visibility !== "active" && <>
          <p role="status">{project.visibility === "archived" ? t("Projekt w Archiwum") : t("Projekt w Koszu")}</p>
          <p>{t("Po przywróceniu projekt wróci na listę aktywnych projektów.")}</p>
          <Button loading={saving} onClick={() => void run(() => setAreaVisibility(project.id, "active"), () => {
            notifyUndo({ event: "changed", message: t("Przywrócono projekt."), undo: () => setAreaVisibility(project.id, project.visibility) });
          })}>{t("Przywróć Projekt")}</Button>
          {error && <p role="alert">{error}</p>}
        </>}
      </div>
    </header>
    <div className="project-workspace-container">
      {temporary && <Button variant="ghost" onClick={() => setView(defaultView)}>{t("Wróć do układu projektu")}</Button>}
      {!tabbed ? renderSection[view]() : showAllSections ? <div className={`project-sections project-detail-sections columns-${secondary.length + 1}`}>
        {renderSection[primarySection]()}
        <div className="project-detail-context">
          {secondary.map(section => renderSection[section]())}
        </div>
      </div> : <>
        <div className={`project-tabs ${compactTabsVariants()}`} role="tablist" aria-label={t("Zawartość Projektu")}>
          {orderedViews.map((value, index) => <button
            key={value}
            type="button"
            id={`${tabId}-tab-${value}`}
            role="tab"
            aria-selected={view === value}
            aria-controls={`${tabId}-panel-${value}`}
            tabIndex={view === value ? 0 : -1}
            aria-label={value === "goals" ? t("Grupy działań") : undefined}
            onClick={() => setView(value)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {value === "overview" ? t("Przegląd") : value === "goals" ? <><span className="project-tab-full-label">{t("Grupy działań")}</span><span className="project-tab-short-label" aria-hidden="true">{t("Grupy")}</span></> : value === "actions" ? t("Działania") : t("Wiedza")}
            {value !== "overview" && !(value === "knowledge" && (projectKnowledgeQuery.isPending || projectKnowledgeQuery.isError)) &&
              <small aria-hidden="true">{value === "goals" ? displayedGoals.length : value === "actions" ? displayedActions.length : displayedKnowledge.length}</small>}
          </button>)}
        </div>
        <div id={`${tabId}-panel-${view}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${view}`} tabIndex={0}>
          {renderSection[view]()}
        </div>
        {orderedViews.filter((value) => value !== view).map((value) => <div key={value}
          id={`${tabId}-panel-${value}`} role="tabpanel" aria-labelledby={`${tabId}-tab-${value}`} hidden />)}
      </>}
    </div>
    <Modal open={choosingMaterial} title={booksOnly ? t("Połącz książkę z Biblioteki") : t("Połącz istniejący wpis")} onClose={() => setDialog(undefined)} closeDisabled={saving}>
      {booksOnly && <p className="modal-intro">{t("Książka pozostaje tym samym elementem Wiedzy; Projekt dostaje wspólne powiązanie.")}</p>}
      <div className="project-type-actions">
        <input type="search" aria-label={t("Szukaj w wiedzy")} placeholder={t("Szukaj w wiedzy")} value={search} onChange={event => setSearch(event.target.value)} />
        {!booksOnly && <select aria-label={t("Typ wpisu")} value={kind ?? ""} onChange={event => setKind(filterableKnowledgeKinds.find(value => value === event.target.value))}>
          <option value="">{t("Wszystkie typy")}</option>
          {filterableKnowledgeKinds.map(value => <option key={value} value={value}>{knowledgeKindLabels[value]}</option>)}
        </select>}
      </div>
      {materialsQuery.isPending && <p role="status">{booksOnly ? t("Ładowanie książek…") : t("Ładowanie Wiedzy")}</p>}
      {materialsQuery.isError && <p className="auth-message error" role="alert">
        {booksOnly ? t("Nie udało się wczytać książek.") : t("Nie udało się wczytać Wiedzy Projektu.")}{" "}
        <button type="button" onClick={() => void (materialsQuery.isFetchNextPageError
          ? materialsQuery.fetchNextPage() : materialsQuery.refetch())}>{t("Spróbuj ponownie")}</button>
      </p>}
      {availableMaterials.length > 0 && <div className="project-entity-list">
        {availableMaterials.map(item => <Panel className="entity-card" key={item.id}>
          <BookMarked aria-hidden="true" />
          <span><strong>{item.title}</strong><small>{[knowledgeKindLabels[item.type], indirectSources.get(item.id), item.resourceAuthor || knowledgeListExcerpt(item) || item.createdAt?.slice(0, 10), readingPositionLabel(item), item.readingStatus ? readingStatusLabels[item.readingStatus] : undefined].filter(Boolean).join(" · ")}</small></span>
          <Button loading={saving} onClick={() => linkMaterial(item)}>{indirectSources.has(item.id) ? t("Połącz bezpośrednio") : t("Połącz")}</Button>
        </Panel>)}
      </div>}
      {materialsQuery.isSuccess && !availableMaterials.length && !materialsQuery.hasNextPage &&
        <EmptyState icon={<BookOpen />} title={booksOnly ? t("Brak dostępnych książek") : t("Brak wyników")} detail={booksOnly ? t("Dodaj książkę do Biblioteki albo zmień istniejący Materiał na książkę.") : t("Zmień filtry lub dodaj wpis w Bibliotece.")} />}
      {materialsQuery.hasNextPage && !materialsQuery.isError && <div className="list-pagination">
        <Button loading={materialsQuery.isFetchingNextPage} onClick={() => void materialsQuery.fetchNextPage()}>{t("Załaduj starsze")}</Button>
      </div>}
      {error && <p className="auth-message error" role="alert">{error}</p>}
      <div className="modal-actions"><Button disabled={saving} onClick={() => setDialog(undefined)}>{t("Zamknij")}</Button></div>
    </Modal>
        {(() => { const action = actions.find((candidate) => candidate.id === statusTarget?.action.id); const key = action ? `project-action-status:${action.id}` : ""; return <ActionStatusDialog action={action} open={Boolean(action)} menu={statusTarget?.menu} busy={Boolean(key && mutation.isBusy(key))} error={key ? mutation.error(key) : undefined} compact onClose={closeStatusEditor} onChange={(status, blocker, reviewOn) => action ? changeActionStatus(action, status, blocker, reviewOn) : false} />; })()}

    <Modal open={dialog === "edit"} closeDisabled={saving} title={t("Ustawienia projektu")} onClose={closeProjectEditor}>
      <form onSubmit={(event) => { event.preventDefault(); saveProject(); }}>
        <label className="field-label" htmlFor="edit-project-name">{t("Nazwa")}</label>
        <input id="edit-project-name" value={projectForm.name} disabled={saving} onChange={(event) => setProjectForm((current) => ({ ...current, name: event.target.value }))} required />
        <label className="field-label" htmlFor="edit-project-description">{t("Kontekst")}</label>
        <textarea id="edit-project-description" rows={3} value={projectForm.description} disabled={saving} onChange={(event) => setProjectForm((current) => ({ ...current, description: event.target.value }))} />
        <ProjectPresetPicker layout={projectForm.layout} start={startDraft} onLayout={layout => setProjectForm(current => ({ ...current, layout }))} projectTypeId={projectForm.projectTypeId} value={projectForm.preset} categories={state.projectCategories ?? []} categoryIds={projectForm.categoryIds} onChange={(preset, projectTypeId) => setProjectForm((current) => ({ ...current, preset, projectTypeId }))} disabled={saving} />
        <details><summary>{t("Moje preferencje na tym urządzeniu")}</summary>
        <label className="field-label" htmlFor="project-start">{t("Otwieraj na tym urządzeniu")}</label>
        <select id="project-start" value={startDraft} disabled={saving || !startKey} onChange={event => setStartDraft(event.target.value)}>
          <option value="">{t("Według szablonu")}</option>
          {Object.entries(tabLabels).map(([id, label]) => <option key={id} value={id} disabled={!preview.visible.includes(id as ProjectView)}>{label}</option>)}
        </select>
        {savedFilter && <label className="project-filter-reset"><input type="checkbox" checked={resetFilter} onChange={event => setResetFilter(event.target.checked)} />
          {t("Usuń zapamiętany filtr Działań ({0})", projectActionFilterLabels[savedFilter])}</label>}
        </details>
        <ProjectCategoryPicker value={projectForm.categoryIds} onChange={(categoryIds) => setProjectForm((current) => ({ ...current, categoryIds }))} />
        <DraftStatus status={projectDraft.status} errorMessage={projectDraft.errorMessage} restored={projectDraft.restored} onRetry={() => void projectDraft.retry()} />
        {projectDraft.dirty ? <Button type="button" variant="ghost" disabled={saving} onClick={() => projectDraft.clear(initialProjectForm)}>{t("Odrzuć szkic")}</Button> : null}
        {error ? <p className="auth-message error" role="alert">{error}</p> : null}
        <div className="modal-actions">
          <Button type="button" disabled={saving} onClick={closeProjectEditor}>{t("Anuluj")}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!projectForm.name.trim()}>{t("Zapisz Projekt")}</Button>
        </div>
      </form>
    </Modal>
    <Modal open={dialog === "archive"} title={t("Archiwizować Projekt?")} onClose={() => setDialog(undefined)}><p>{t("Projekt")}{" "}<strong>{project.name}</strong> {t("zniknie z bieżących Projektów. Jego zawartość pozostanie zachowana.")}</p>{error ? <p className="auth-message error" role="alert">{error}</p> : null}<div className="modal-actions"><Button disabled={saving} onClick={() => setDialog(undefined)}>{t("Anuluj")}</Button><Button loading={saving} onClick={() => void run(() => setAreaVisibility(project.id, "archived"), () => {
      notifyUndo({ event: "archived", message: t("Projekt został zarchiwizowany."), undo: () => setAreaVisibility(project.id, "active") });
      navigate("/projects");
    })}><Archive />{t("Archiwizuj Projekt")}</Button></div></Modal>
    <Modal open={dialog === "trash"} title={t("Przenieść Projekt do Kosza?")} onClose={() => setDialog(undefined)}><p>{t("Projekt")}{" "}<strong>{project.name}</strong> {t("zniknie z bieżących Projektów. Będzie można go później przywrócić z Kosza.")}</p>{error ? <p className="auth-message error" role="alert">{error}</p> : null}<div className="modal-actions"><Button disabled={saving} onClick={() => setDialog(undefined)}>{t("Anuluj")}</Button><Button variant="danger" loading={saving} onClick={() => void run(() => setAreaVisibility(project.id, "trashed"), () => navigate("/projects"))}><Trash2 />{t("Przenieś do Kosza")}</Button></div></Modal>
  </AppShell>;
}
