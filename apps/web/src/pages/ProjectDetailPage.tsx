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
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { Modal } from "../components/Modal";
import { Button, EmptyState, Panel } from "../components/ui";
import { actionStatusLabels, goalStatusLabels, knowledgeKindLabels, readingStatusLabels } from "../domain/labels";
import { compactTabsVariants } from "../components/ui-variants";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useActionFeedback } from "../components/action-feedback-context";
import { ContextNavigation } from "../components/ContextNavigation";
import { breadcrumbsForPage, locationAddress, navigationCardId, type NavigationBreadcrumb } from "../domain/navigation";
import { projectProjection, projectSignal } from "../domain/projectModule";
import { isProjectPreset, normalizeProjectPreset, projectPresets } from "../domain/projectPresets";
import type { KnowledgeItem, ProjectPreset, ReadingStatus } from "../domain/types";
import { ActionStatusDialog, ActionStatusHoldHint, type ActionStatusTarget, type ProjectActionStatus } from "../components/ActionStatusControls";
import { isActionInTodayProjection, localDateForTimeZone } from "../domain/activity";
import { isActionVisibleInList } from "../domain/actionsList";
import { resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { useProjectKnowledgeItems } from "../hooks/useProjectKnowledgeItems";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { isWaitingAction } from "../domain/blockerReview";
import { ProjectOverviewActions, ProjectOverviewContext } from "../components/ProjectOverview";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { useProjectLayout } from "../hooks/useProjectLayout";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import type { AppShellAddAction } from "../components/AppShell";
import "../components/project-workspace.css";


type ProjectView = "overview" | "goals" | "actions" | "knowledge";
type ProjectHistoryFilter = "current" | "history";
type ProjectActionFilter = "open" | ProjectActionStatus | "waiting" | "today" | "overdue" | "unscheduled" | "history";
type ProjectEditValue = { name: string; description: string; categoryIds: string[]; preset: ProjectPreset };

function isProjectEditValue(value: unknown): value is ProjectEditValue {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<ProjectEditValue>;
  return typeof draft.name === "string" && typeof draft.description === "string"
    && Array.isArray(draft.categoryIds) && draft.categoryIds.every((id) => typeof id === "string")
    && isProjectPreset(draft.preset);
}

const projectActionFilterLabels: Record<ProjectActionFilter, string> = {
  open: "Otwarte",
  ready: actionStatusLabels.ready,
  in_progress: actionStatusLabels.in_progress,
  testing: actionStatusLabels.testing,
  blocked: actionStatusLabels.blocked,
  waiting: "Oczekujące",
  completed: actionStatusLabels.completed,
  skipped: actionStatusLabels.skipped,
  cancelled: actionStatusLabels.cancelled,
  today: "Na dziś lub przypięte",
  overdue: "Zaległe",
  unscheduled: "Bez terminu",
  history: "Historia"
};

function isProjectActionFilter(value: string | null): value is ProjectActionFilter {
  return value !== null && Object.hasOwn(projectActionFilterLabels, value);
}

function readSavedActionFilter(key: string | undefined): ProjectActionFilter {
  try {
    const value = key ? localStorage.getItem(key) : null;
    if (isProjectActionFilter(value)) return value;
  } catch { /* Storage may be disabled. */ }
  return "open";
}

export function ProjectDetailPage() {
  const desktop = useDesktopLayout();
  const [workspaceRef, hasWorkspaceRoom] = useProjectLayout();
  const wideWorkspace = desktop && hasWorkspaceRoom;
  const { projectId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { state, mode, linkKnowledge, updateArea, setAreaVisibility, setActionStatus, undoActionCompletion } = useStore();
  const mutation = useKeyedMutation();
  const { notifyActionStatus, notifyUndo, notifySuccess } = useActionFeedback();
  const project = projectProjection(state, projectId ?? "");
  const projectKnowledgeQuery = useProjectKnowledgeItems(projectId ?? "");
  const existingBooksQuery = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, { resourceFormat: "book" });
  const now = useWorkspaceClock();
  const planRead = useCurrentWeekPlan(now);
  const currentPlan = planRead.plan;
  const signal = project ? projectSignal(state, project.id, now, currentPlan?.snapshot?.plan.selectedGoals.map((goal) => goal.id)) : undefined;
  const [dialog, setDialog] = useState<"existing-book" | "edit" | "archive" | "trash">();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusTarget, setStatusTarget] = useState<ActionStatusTarget>();
  const tabId = useId();
  const preset = normalizeProjectPreset(project?.preset);
  const initialProjectForm = {
    name: project?.name ?? "",
    description: project?.description ?? "",
    categoryIds: project?.categoryIds ?? [],
    preset
  };
  const projectDraft = usePersistentDraft("project-edit", initialProjectForm, 450, {
    targetId: projectId,
    enabled: Boolean(project),
    validate: isProjectEditValue
  });
  const { value: projectForm, setValue: setProjectForm } = projectDraft;
  const defaultView = projectPresets[preset].defaultView;
  const requestedView = searchParams.get("view");
  const view: ProjectView = requestedView && ["overview", "goals", "actions", "knowledge"].includes(requestedView) ? requestedView as ProjectView : defaultView;
  const goalFilter: ProjectHistoryFilter = searchParams.get("goals") === "history" ? "history" : "current";
  const requestedActionFilter = searchParams.get("actions");
  const filterStorageKey = user && projectId && (state.workspaceId || mode === "demo")
    ? `command-project-action-filter:${user.id}:${state.workspaceId ?? "demo-workspace"}:${projectId}`
    : undefined;
  const actionFilter = isProjectActionFilter(requestedActionFilter) ? requestedActionFilter : readSavedActionFilter(filterStorageKey);
  const readingStatusValue = searchParams.get("readingStatus");
  const readingStatusFilter = preset === "reading" && (["to_read", "reading", "read", "paused", "abandoned"] as string[]).includes(readingStatusValue ?? "") ? readingStatusValue as ReadingStatus : undefined;
  useEffect(() => {
    if (project && readingStatusValue && !readingStatusFilter) { const next = new URLSearchParams(searchParams); next.delete("readingStatus"); setSearchParams(next, { replace: true, state: location.state }); }
  }, [location.state, project, readingStatusFilter, readingStatusValue, searchParams, setSearchParams]);
  const updateProjectParam = (key: "view" | "goals" | "actions" | "readingStatus", value: string, defaultValue?: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === defaultValue) next.delete(key); else next.set(key, value);
    setSearchParams(next, { replace: true, state: location.state });
  };
  const setView = (next: ProjectView) => updateProjectParam("view", next, defaultView);
  const viewHref = (view: ProjectView, options?: { history?: boolean }) => {
    const next = new URLSearchParams(searchParams);
    if (view === defaultView) next.delete("view"); else next.set("view", view);
    if (view === "goals") {
      if (options?.history) next.set("goals", "history"); else next.delete("goals");
    }
    if (view === "actions" && options?.history) next.set("actions", "history");
    return { pathname: location.pathname, search: next.toString() };
  };
  const orderedViews = projectPresets[preset].sectionOrder;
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
  const actions = useMemo(() => state.actions.filter((action) => action.areaId === projectId || Boolean(action.goalId && goalIds.has(action.goalId))), [goalIds, projectId, state.actions]);
  const knowledge = projectKnowledgeQuery.items;
  const displayedKnowledge = readingStatusFilter ? knowledge.filter((item) => item.resourceFormat === "book" && item.readingStatus === readingStatusFilter) : knowledge;
  const openActions = actions.filter((action) => !["completed", "cancelled", "skipped"].includes(action.status));
  const historicalActions = actions.filter((action) => ["completed", "cancelled", "skipped"].includes(action.status));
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
  const overviewActions = wideWorkspace && project?.visibility === "active"
    ? displayedActions.filter((action) => isActionVisibleInList(state, action))
    : displayedActions;
  const highlightedActionId = wideWorkspace && signal?.actionId && overviewActions.some((action) => action.id === signal.actionId) ? signal.actionId : undefined;
  const signalAction = signal?.actionId ? actions.find((action) => action.id === signal.actionId) : undefined;
  if (!project) return <AppShell><EmptyState icon={<FolderKanban />} title="Nie znaleziono Projektu" detail="Ten Projekt nie istnieje albo nie jest już dostępny." action={<Button onClick={() => navigate("/projects")}>Wróć do Projektów</Button>} /></AppShell>;
  const projectQuery = searchParams.toString();
  const projectUrl = `/projects/${encodeURIComponent(project.id)}${projectQuery ? `?${projectQuery}` : ""}`;
  const projectBreadcrumbs: NavigationBreadcrumb[] = breadcrumbsForPage(location.state, [{ label: "Projekty", to: "/projects" }], { label: project.name, to: projectUrl });
  const projectNavigation = { breadcrumbs: projectBreadcrumbs, returnTo: locationAddress(location), returnLabel: `Projekt: ${project.name}` };
  const availableBooks = [...new Map([...(existingBooksQuery.data?.items ?? []), ...state.knowledge]
    .filter((item) => item.resourceFormat === "book" && !item.archivedAt && !item.trashedAt && !knowledge.some((linked) => linked.id === item.id))
    .map((item) => [item.id, item])).values()];

  const run = async (operation: () => Promise<unknown>, onSuccess: () => void) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try { await operation(); onSuccess(); setDialog(undefined); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Nie udało się zapisać zmian."); }
    finally { setSaving(false); }
  };

  const linkExistingBook = (item: KnowledgeItem) => void run(() => linkKnowledge(item.id, { areaId: project.id }, "material"), () => undefined);
  const closeStatusEditor = () => setStatusTarget(undefined);
  const renderAction = (action: typeof actions[number], { desktopOverview = false, featured = false, description }: {
    desktopOverview?: boolean;
    featured?: boolean;
    description?: string;
  } = {}) => {
    const statusKey = `project-action-status:${action.id}`;
    const error = mutation.error(statusKey);
    const group = action.goalId ? goals.find((goal) => goal.id === action.goalId) : undefined;
    const cardId = desktopOverview ? `overview-${navigationCardId("action", action.id)}` : featured ? "project-now-card" : undefined;
    const indicator = featured ? (desktopOverview ? "Najbliższy ruch" : undefined) : action.isNext ? "Następne" : undefined;
    return <ActionListRow key={action.id} action={action} cardId={cardId} navigation={projectNavigation}
      className={featured ? "project-overview-featured-action" : undefined}
      linkLabel={desktopOverview ? undefined : `Otwórz Działanie: ${action.title}`}
      timeZone={state.workspaceTimezone} today={today} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates)} showUnscheduled={false}
      busy={project.visibility !== "active" || mutation.isBusy(statusKey)} onOpenStatus={() => setStatusTarget({ action, menu: true })}
      onToggleComplete={() => {
        if (action.status === "completed") {
          void changeActionStatus(action, "ready");
        } else {
          void mutation.run(statusKey, () => completeActionWithUndo({ action, setActionStatus, undoActionCompletion, notifyActionStatus }));
        }
      }}
      context={group && !description ? { label: `Grupa: ${group.title}`, to: `/goals/${encodeURIComponent(group.id)}` } : undefined}
      indicator={indicator ? <span className="action-next-badge">{indicator}</span> : null}
      tools={featured ? <ChevronRight aria-hidden="true" /> : undefined}
      description={action.status === "blocked" && action.blocker ? undefined : description}>
      {error ? <p className="inline-mutation-error" role="alert">{error} <button type="button" onClick={() => void mutation.retry(statusKey)?.()}>Spróbuj ponownie</button></p> : null}
    </ActionListRow>;
  };
  const changeActionStatus = async (action: typeof actions[number], status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => {
    const previous = { status: action.status, blocker: action.blocker, reviewOn: action.reviewOn };
    return mutation.run(`project-action-status:${action.id}`, async () => {
      await setActionStatus(action.id, status, blocker, action.version, reviewOn);
      notifyActionStatus({ status, message: `Status zmieniono na „${actionStatusLabels[status]}”.`, undo: () => setActionStatus(action.id, previous.status, previous.blocker, action.version + 1, previous.reviewOn ?? null) });
    });
  };
  const openProjectEditor = () => {
    setError("");
    setDialog("edit");
  };
  const closeProjectEditor = () => {
    if (saving || (projectDraft.dirty && projectDraft.storageKey && !projectDraft.flush())) return;
    setDialog(undefined);
  };
  const saveProject = () => void run(() => updateArea(project.id, projectForm), () => {
    projectDraft.clear(projectForm);
    if (projectForm.preset !== preset) {
      const next = new URLSearchParams(searchParams);
      next.delete("view");
      next.delete("readingStatus");
      setSearchParams(next, { replace: true, state: location.state });
    }
    notifySuccess("Zapisano zmiany w Projekcie.");
  });
  const closeProjectMenu = (target: HTMLElement) => target.closest("details")?.removeAttribute("open");
  const studyWorkspace = preset === "study" && view === "knowledge" && wideWorkspace;
  const visibleSections = studyWorkspace ? ["knowledge", "goals"] : view === "overview" ? [] : [view];
  const openGroupForm = () => requestAppQuickAdd({ mode: "goal", areaId: project.id, draftKey: `project-${project.id}-goals` });
  const selectedProjectCategories = (state.projectCategories ?? []).filter((category) => project.categoryIds?.includes(category.id));
  const addAction: AppShellAddAction = {
    label: "Dodaj",
    ariaLabel: `Dodaj w Projekcie ${project.name}`,
    menu: [
      ...(preset === "reading" ? [{ label: "Książka", icon: <BookMarked />, request: { mode: "library" as const, libraryKind: "resource" as const, isBook: true, areaId: project.id, draftKey: `project-${project.id}-knowledge` } }] : []),
      { label: "Działanie", icon: <ListChecks />, request: { mode: "action", areaId: project.id, pinnedToToday: false, draftKey: `project-${project.id}-actions` } },
      { label: "Grupa działań", icon: <Flag />, request: { mode: "goal", areaId: project.id, draftKey: `project-${project.id}-goals` } },
      ...([ ["Notatka", "note"], ["Materiał", "resource"], ["Decyzja", "decision"] ] as const).map(([label, libraryKind]) => ({ label, icon: <FileText />, request: { mode: "library" as const, libraryKind, areaId: project.id, draftKey: `project-${project.id}-knowledge` } }))
    ]
  };
  const historyActionFilterOption = { value: "history" as const, label: projectActionFilterLabels.history, count: historicalActions.length, icon: <History /> };
  const projectViewLink = (view: ProjectView, label: string, history?: boolean) =>
    <Link className="button button-ghost" to={viewHref(view, { history })} state={location.state}>{label}</Link>;
  return <AppShell addAction={project.visibility === "active" ? addAction : undefined}>
    <PageHeading
      className="project-detail-toolbar"
      context={<ContextNavigation current={{ label: project.name, to: projectUrl }} fallbackBreadcrumbs={[{ label: "Projekty", to: "/projects" }]} fallbackReturnTo="/projects" fallbackReturnLabel="Wszystkie Projekty" showBack="outside-trail" includeCurrent />}
      action={project.visibility === "active" && <details className="project-more-menu project-management-menu">
          <summary aria-label={`Opcje Projektu: ${project.name}`} aria-haspopup="menu" title="Opcje Projektu"><MoreHorizontal aria-hidden="true" /></summary>
          <div role="menu" aria-label={`Zarządzaj Projektem: ${project.name}`}>
            <Button role="menuitem" onClick={(event) => {
              event.currentTarget.closest("details")?.querySelector("summary")?.focus({ preventScroll: true });
              closeProjectMenu(event.currentTarget);
              openProjectEditor();
            }}><Pencil aria-hidden="true" />Edytuj Projekt</Button>
            <AIContextExport target={{ type: "project", id: project.id }} />
            <div className="project-menu-separator" />
            <Button role="menuitem" variant="ghost" onClick={(event) => { closeProjectMenu(event.currentTarget); setDialog("archive"); }}><Archive aria-hidden="true" />Archiwizuj Projekt</Button>
            <Button role="menuitem" variant="ghost" className="project-menu-danger" onClick={(event) => { closeProjectMenu(event.currentTarget); setDialog("trash"); }}><Trash2 aria-hidden="true" />Przenieś do Kosza</Button>
          </div>
        </details>}
    />
    {view === "overview" ? <CurrentWeekPlanNotice read={planRead} /> : null}
    <header className="project-detail-head persistent-project-head">
      <div>
        <div className="project-title-row"><h1>{project.name}</h1></div>
        {selectedProjectCategories.length ? <div className="project-title-categories">{selectedProjectCategories.map((category) => <span key={category.id} className="project-category-chip"><span style={{ backgroundColor: category.color }} />{category.name}</span>)}</div> : null}
        {project.description ? <p>{project.description}</p> : null}
      </div>
    </header>
    <div ref={workspaceRef} className="project-workspace-container">
    {!wideWorkspace ? <div className={`project-tabs ${compactTabsVariants()}`} role="tablist" aria-label="Zawartość Projektu">
      {orderedViews.map((value, index) => <button
        key={value}
        type="button"
        id={`${tabId}-tab-${value}`}
        role="tab"
        aria-selected={view === value}
        aria-controls={`${tabId}-panel-${value}`}
        tabIndex={view === value ? 0 : -1}
        aria-label={value === "goals" ? "Grupy działań" : undefined}
        onClick={() => setView(value)}
        onKeyDown={(event) => handleTabKeyDown(event, index)}
      >
        {value === "overview" ? "Przegląd" : value === "goals" ? <><span className="project-tab-full-label">Grupy działań</span><span className="project-tab-short-label" aria-hidden="true">Grupy</span></> : value === "actions" ? "Działania" : "Wiedza"}
      </button>)}
    </div> : view !== "overview" ? <div className="project-overview-return">{projectViewLink("overview", "Wróć do przeglądu Projektu")}</div> : null}

    <div
      id={wideWorkspace ? undefined : `${tabId}-panel-${view}`}
      role={wideWorkspace ? undefined : "tabpanel"}
      aria-labelledby={wideWorkspace ? undefined : `${tabId}-tab-${view}`}
      tabIndex={wideWorkspace ? undefined : 0}
    >
    {view === "overview" ? <div className="project-overview-workspace">
      <div className="project-overview-main">
        {!highlightedActionId ? <section className="project-overview-priority" aria-labelledby="project-overview-title">
          <div className="project-overview-section-heading">
            <h2 id="project-overview-title"><span className="project-overview-icon"><Flag aria-hidden="true" /></span>Co jest teraz najważniejsze</h2>
          </div>
          {signalAction && signal ? <>
            {!wideWorkspace && project.visibility === "active" ? <ActionStatusHoldHint /> : null}
            <ul className="workspace-list" role="list">{renderAction(signalAction, { featured: true, description: signal.description })}</ul>
          </> :
            <div className="project-overview-next-copy" data-navigation-card-id="project-now-card" tabIndex={-1}>
              <div>
                <h3>{signal?.title ?? (project.visibility === "archived" ? "Projekt w Archiwum" : "Projekt w Koszu")}</h3>
                <p>{signal?.description ?? "Jego Działania pozostają zachowane w tym kontekście."}</p>
              </div>
              {!signal ? <Button variant="secondary" onClick={() => setView("actions")}>Pokaż Działania</Button>
                : currentGoals.length ? <Button variant="primary" onClick={() => requestAppQuickAdd({ mode: "action", areaId: project.id, draftKey: `project-${project.id}-actions` })}>Dodaj Działanie</Button>
                  : <Button variant="primary" onClick={preset === "reading" ? () => setView("knowledge") : openGroupForm}>{preset === "reading" ? "Otwórz Wiedzę" : "Utwórz grupę działań"}</Button>}
            </div>}
          {!wideWorkspace && project.visibility === "active" ?
            <Button className="project-overview-compact-actions" variant="ghost" onClick={() => setView("actions")}>
              <span>Działania</span><small>Otwarte ({openActions.length})</small><ArrowRight aria-hidden="true" />
            </Button> : null}
        </section> : null}
        {wideWorkspace ? <ProjectOverviewActions actions={overviewActions} highlightedActionId={highlightedActionId} filter={actionFilter} filters={[...statusActionFilterOptions, ...scheduleActionFilterOptions, historyActionFilterOption]} onFilter={(value) => setActionFilter(value as ProjectActionFilter)} renderAction={(action) => renderAction(action, { desktopOverview: true, featured: action.id === highlightedActionId })}
          canChangeStatus={project.visibility === "active"} links={<>{projectViewLink("actions", "Lista działań")}{projectViewLink("actions", "Historia działań", true)}</>} /> : null}
      </div>
      {wideWorkspace || project.visibility === "active" ? <ProjectOverviewContext reading={preset === "reading"} goals={currentGoals} knowledge={knowledge} navigation={projectNavigation} knowledgeLoading={projectKnowledgeQuery.isPending} knowledgeError={projectKnowledgeQuery.isError} onRetryKnowledge={() => void projectKnowledgeQuery.refetch()} onShowGoals={() => setView("goals")} onShowKnowledge={() => setView("knowledge")} desktop={wideWorkspace}
        goalLinks={wideWorkspace ? <>{projectViewLink("goals", "Wszystkie grupy")}{projectViewLink("goals", "Historia grup", true)}</> : undefined}
        knowledgeLinks={wideWorkspace ? <>{projectViewLink("knowledge", "Cała wiedza")}{preset === "reading" && project.visibility === "active" ? <Button variant="ghost" onClick={() => setDialog("existing-book")}><BookOpen aria-hidden="true" />Połącz książkę</Button> : null}</> : undefined} /> : null}
    </div> : null}

    <div className={`project-sections${studyWorkspace ? " project-study-sections" : ""}`}>
      {visibleSections.includes("knowledge") ? <section aria-labelledby="project-knowledge-title">
        <h2 id="project-knowledge-title" className={wideWorkspace ? "project-list-heading" : "sr-only"}>{preset === "reading" ? "Książki i Wiedza" : "Wiedza"}</h2>
        {preset === "reading" ? <div className="project-list-toolbar reading-project-toolbar">
          <select aria-label="Status czytania" value={readingStatusFilter ?? "all"} onChange={(event) => updateProjectParam("readingStatus", event.target.value, "all")}>
            <option value="all">Wszystkie książki i materiały</option>
            {Object.entries(readingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {project.visibility === "active" && <Button variant="ghost" onClick={() => setDialog("existing-book")}><BookOpen aria-hidden="true" />Połącz książkę</Button>}
        </div> : null}
        {projectKnowledgeQuery.isError ? <p className="inline-mutation-error" role="alert">Nie udało się wczytać Wiedzy Projektu. <button type="button" onClick={() => void projectKnowledgeQuery.refetch()}>Spróbuj ponownie</button></p> : null}
        {displayedKnowledge.length ? <ul className="workspace-list" role="list">{displayedKnowledge.map((item) => {
          const book = item.resourceFormat === "book";
          const details = book ? [item.resourceAuthor, readingPositionLabel(item), item.readingStatus ? readingStatusLabels[item.readingStatus] : undefined].filter(Boolean).join(" · ") || item.detail : item.detail;
          return <WorkspaceListRow key={item.id} id={item.id} type="knowledge" title={item.title} navigation={projectNavigation} linkLabel={`Otwórz Wiedzę: ${item.title}`}
            leading={book ? <BookMarked aria-hidden="true" /> : <FileText aria-hidden="true" />}
            description={[book ? "Książka" : knowledgeKindLabels[item.type], details].filter(Boolean).join(" · ")} />;
        })}</ul> : !projectKnowledgeQuery.isPending && !projectKnowledgeQuery.isError ? <p className="project-list-empty">{preset === "study" ? projectPresets.study.emptyState.title : readingStatusFilter ? `Brak: ${readingStatusLabels[readingStatusFilter]}` : preset === "reading" ? "Czytelnia jest pusta" : "Brak Wiedzy"}</p> : null}
      </section> : null}

      {visibleSections.includes("goals") ? <section aria-labelledby="project-goals-title">
        <h2 id="project-goals-title" className={wideWorkspace ? "project-list-heading" : "sr-only"}>Grupy działań</h2>
        {goalFilter === "history" || historicalGoals.length ? <div className="project-list-toolbar">
          <select aria-label="Widok grup działań" value={goalFilter} onChange={(event) => setGoalFilter(event.target.value === "history" ? "history" : "current")}>
            <option value="current">Bieżące grupy</option>
            <option value="history">Historia grup działań</option>
          </select>
        </div> : null}
        {displayedGoals.length ? <ul className="workspace-list" role="list">{displayedGoals.map((goal) => {
          const details = [goal.status === "active" ? undefined : goalStatusLabels[goal.status], goal.outcome].filter(Boolean).join(" · ");
          return <WorkspaceListRow key={goal.id} id={goal.id} type="goal" title={goal.title} navigation={projectNavigation} linkLabel={`Otwórz grupę: ${goal.title}`}
            leading={<Flag aria-hidden="true" />} description={details} />;
        })}</ul> : <div className="project-group-empty">
          <p className="project-list-empty">{goalFilter === "history" ? "Historia grup działań jest pusta" : "Brak bieżących grup"}</p>
          {goalFilter === "current" && project.visibility === "active" && <Button onClick={openGroupForm}>Utwórz grupę działań</Button>}
        </div>}
      </section> : null}

      {visibleSections.includes("actions") ? <section className="project-actions-section" aria-labelledby="project-actions-title">
        <h2 id="project-actions-title" className={wideWorkspace ? "project-list-heading" : "sr-only"}>Działania</h2>
        <div className="project-list-toolbar project-action-filter-bar">
          <ProjectActionFilterPicker value={actionFilter} label={projectActionFilterLabels[actionFilter]} active={actionFilter !== "open"} onChange={setActionFilter} groups={[
            { label: "Status", options: statusActionFilterOptions },
            { label: "Termin", options: scheduleActionFilterOptions },
            { options: [historyActionFilterOption] }
          ]} />
        </div>
        {displayedActions.length && project.visibility === "active" ? <ActionStatusHoldHint /> : null}
        {displayedActions.length ? <GroupedProjectActions actions={displayedActions} className="workspace-list" listAs="ul" renderAction={(action) => renderAction(action)} /> : <p className="project-list-empty">{actionFilter === "history" ? "Historia Działań jest pusta" : actionFilter === "open" ? "Brak otwartych Działań" : "Brak Działań dla wybranego filtra"}</p>}
      </section> : null}

    </div>
    </div>
    {wideWorkspace ? null : orderedViews.filter((value) => value !== view).map((value) => <div
      key={value}
      id={`${tabId}-panel-${value}`}
      role="tabpanel"
      aria-labelledby={`${tabId}-tab-${value}`}
      hidden
    />)}
    </div>
    <Modal open={dialog === "existing-book"} title="Połącz książkę z Biblioteki" onClose={() => setDialog(undefined)}><p className="modal-intro">Książka pozostaje tym samym elementem Wiedzy; Projekt dostaje wspólne powiązanie.</p>{existingBooksQuery.isError ? <p className="auth-message error" role="alert">Nie udało się wczytać książek. <button type="button" onClick={() => void existingBooksQuery.refetch()}>Spróbuj ponownie</button></p> : null}{availableBooks.length ? <div className="project-entity-list">{availableBooks.map((item) => <Panel className="entity-card" key={item.id}><BookMarked /><span><strong>{item.title}</strong><small>{[item.resourceAuthor, readingPositionLabel(item), item.readingStatus ? readingStatusLabels[item.readingStatus] : undefined].filter(Boolean).join(" · ")}</small></span><Button loading={saving} onClick={() => linkExistingBook(item)}>Połącz</Button></Panel>)}</div> : existingBooksQuery.isError ? null : <EmptyState icon={<BookOpen />} title="Brak dostępnych książek" detail="Dodaj książkę do Biblioteki albo zmień istniejący Materiał na książkę." />}{existingBooksQuery.hasNextPage ? <div className="list-pagination"><Button loading={existingBooksQuery.isFetchingNextPage} onClick={() => void existingBooksQuery.fetchNextPage()}>Załaduj starsze</Button></div> : null}{error ? <p className="auth-message error" role="alert">{error}</p> : null}<div className="modal-actions"><Button onClick={() => setDialog(undefined)}>Zamknij</Button></div></Modal>
        {(() => { const action = actions.find((candidate) => candidate.id === statusTarget?.action.id); const key = action ? `project-action-status:${action.id}` : ""; return <ActionStatusDialog action={action} open={Boolean(action)} menu={statusTarget?.menu} busy={Boolean(key && mutation.isBusy(key))} error={key ? mutation.error(key) : undefined} compact onClose={closeStatusEditor} onChange={(status, blocker, reviewOn) => action ? changeActionStatus(action, status, blocker, reviewOn) : false} />; })()}

    <Modal open={dialog === "edit"} closeDisabled={saving} title="Edytuj Projekt" onClose={closeProjectEditor}>
      <form onSubmit={(event) => { event.preventDefault(); saveProject(); }}>
        <label className="field-label" htmlFor="edit-project-name">Nazwa</label>
        <input id="edit-project-name" value={projectForm.name} disabled={saving} onChange={(event) => setProjectForm((current) => ({ ...current, name: event.target.value }))} required />
        <label className="field-label" htmlFor="edit-project-description">Kontekst</label>
        <textarea id="edit-project-description" rows={3} value={projectForm.description} disabled={saving} onChange={(event) => setProjectForm((current) => ({ ...current, description: event.target.value }))} />
        <ProjectPresetPicker value={projectForm.preset} categories={state.projectCategories ?? []} categoryIds={projectForm.categoryIds} onChange={(preset) => setProjectForm((current) => ({ ...current, preset }))} disabled={saving} />
        <ProjectCategoryPicker value={projectForm.categoryIds} onChange={(categoryIds) => setProjectForm((current) => ({ ...current, categoryIds }))} />
        <DraftStatus status={projectDraft.status} errorMessage={projectDraft.errorMessage} restored={projectDraft.restored} onRetry={() => void projectDraft.retry()} />
        {projectDraft.dirty ? <Button type="button" variant="ghost" disabled={saving} onClick={() => projectDraft.clear(initialProjectForm)}>Odrzuć szkic</Button> : null}
        {error ? <p className="auth-message error" role="alert">{error}</p> : null}
        <div className="modal-actions">
          <Button type="button" disabled={saving} onClick={closeProjectEditor}>Anuluj</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!projectForm.name.trim()}>Zapisz Projekt</Button>
        </div>
      </form>
    </Modal>
    <Modal open={dialog === "archive"} title="Archiwizować Projekt?" onClose={() => setDialog(undefined)}><p>Projekt <strong>{project.name}</strong> zniknie z bieżących Projektów. Jego zawartość pozostanie zachowana.</p>{error ? <p className="auth-message error" role="alert">{error}</p> : null}<div className="modal-actions"><Button disabled={saving} onClick={() => setDialog(undefined)}>Anuluj</Button><Button loading={saving} onClick={() => void run(() => setAreaVisibility(project.id, "archived"), () => {
      notifyUndo({ event: "archived", message: "Projekt został zarchiwizowany.", undo: () => setAreaVisibility(project.id, "active") });
      navigate("/projects");
    })}><Archive />Archiwizuj Projekt</Button></div></Modal>
    <Modal open={dialog === "trash"} title="Przenieść Projekt do Kosza?" onClose={() => setDialog(undefined)}><p>Projekt <strong>{project.name}</strong> zniknie z bieżących Projektów. Będzie można go później przywrócić z Kosza.</p>{error ? <p className="auth-message error" role="alert">{error}</p> : null}<div className="modal-actions"><Button disabled={saving} onClick={() => setDialog(undefined)}>Anuluj</Button><Button variant="danger" loading={saving} onClick={() => void run(() => setAreaVisibility(project.id, "trashed"), () => navigate("/projects"))}><Trash2 />Przenieś do Kosza</Button></div></Modal>
  </AppShell>;
}
