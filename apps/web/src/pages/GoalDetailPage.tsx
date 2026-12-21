import { locale, t } from "../i18n/language";
import { actionGroupAssignment, actionGroupType, actionGroupTypeLabels, categoryConversionBlocker } from "../domain/actionGroups";
import { ActionGroupTypePicker } from "../components/ActionGroupTypePicker";
import type { CreationReceipt } from "../components/creationDraft";
import { useCreationReceipt } from "../components/useCreationReceipt";
import { InlineGoalAction } from "../components/InlineGoalAction";
import { AIContextExport } from "../components/AIContextExport";
import { KnowledgeSuggestions } from "../components/KnowledgeSuggestions";
import "./focus-detail.css";
import "./goal-edit-dialog.css";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Archive, ArrowDown, ArrowUp, Ban, Check, Circle, Flag, FolderKanban, History, Link2, LockKeyhole, MoreHorizontal, Pencil, Plus, RotateCcw, SkipForward, Trash2 } from "lucide-react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { DetailSurface, DetailSummary } from "../components/DetailSurface";
import "../components/action-form-dialog.css";
import { AppShell, PageHeading } from "../components/AppShell";
import { ActionOverflowButton } from "../components/ActionOverflowButton";
import { completeActionWithUndo } from "../components/completeActionWithUndo";
import { ActionStatusDialog, ActionStatusHoldHint, type ActionStatusTarget, type ProjectActionStatus } from "../components/ActionStatusControls";
import { ActionListRow } from "../components/ActionListRow";
import { ActionEditDialog, type ActionEditValue } from "../components/ActionEditDialog";
import { ActionChecklist } from "../components/ActionChecklist";
import { AlertDialog } from "../components/AlertDialog";
import { useActionFeedback } from "../components/action-feedback-context";
import { Button, EmptyState, Panel } from "../components/ui";
import { Modal } from "../components/Modal";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { actionStatusLabels, goalKindLabels, progressKindLabels } from "../domain/labels";
import { routeForEntity } from "../domain/routes";
import { ActionResultDialog } from "../components/ActionResultDialog";
import { requestActionMaterial } from "../components/appQuickAddRequest";
import { ActionKnowledgeRelations } from "../components/ActionKnowledgeRelations";
import { ContextNavigation, NavigationLink } from "../components/ContextNavigation";
import { breadcrumbsForPage, locationAddress, navigationCardId, type NavigationBreadcrumb } from "../domain/navigation";
import type { GoalAction } from "../domain/types";
import type { GoalProgressPageItem } from "../data/workspaceRepository";
import { mergePagedItems, useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { DraftStatus } from "../components/DraftStatus";
import { DraftConflictNotice } from "../components/DraftConflictNotice";
import { isDraftVersionConflict } from "../components/draftConflict";
import { isActiveAction, localDateForTimeZone } from "../domain/activity";
import { resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { isOpenAction } from "../domain/weeklyReview";

export function GoalDetailPage() {
  const { state, loading, updateAction, setActionStatus, undoActionCompletion, setNextAction, addProgress, updateGoal, setGoalStatus, setGoalVisibility, linkKnowledge, unlinkKnowledge } = useStore();
  const { notifyActionStatus, notifyUndo, notifySuccess } = useActionFeedback();
  const actionMutation = useKeyedMutation();
  const { goalId } = useParams();
  const progressPage = useWorkspaceInfinitePage<GoalProgressPageItem>("goal-progress", 25, { goalId });
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const goal = state.goals.find((item) => item.id === goalId);
  const criteria = state.goalCriteria.filter((item) => item.goalId === goalId);
  const initialProgress = useMemo(() => ({ goalId, commandId: crypto.randomUUID() }), [goalId]);
  const progressDraft = usePersistentDraft("goal-progress", { kind: "note" as "note" | "decision" | "result" | "evidence" | "blocker", content: "", commandId: initialProgress.commandId, receipt: undefined as CreationReceipt | undefined }, 450, { targetId: goalId ?? "new", enabled: Boolean(goalId) });
  const statusReasonDraft = usePersistentDraft("goal-status-reason", { content: "" }, 450, { targetId: goalId ?? "new", baseVersion: goal?.version, enabled: Boolean(goalId) });
  const [progress, setProgress] = [progressDraft.value, progressDraft.setValue] as const;
  const [blockActionId, setBlockActionId] = useState<string>();
  const blockerDraft = usePersistentDraft("action-blocker", { content: "", reviewOn: "" }, 450, { targetId: blockActionId ?? "new", enabled: Boolean(blockActionId) });
  const blocker = blockerDraft.value.content;
  const blockerReviewOn = blockerDraft.value.reviewOn ?? "";
  const [knowledgeId, setKnowledgeId] = useState("");
  const [editActionId, setEditActionId] = useState<string>();
  const [pendingGoalStatus, setPendingGoalStatus] = useState<"achieved" | "abandoned">();
  const statusReason = statusReasonDraft.value.content;
  const [goalStatusSaving, setGoalStatusSaving] = useState(false);
  const [goalStatusError, setGoalStatusError] = useState("");
  const [goalConflict, setGoalConflict] = useState(false);
  const [editGoal, setEditGoal] = useState(false);
  const [criteriaExpanded, setCriteriaExpanded] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const initialGoalForm = {
    groupType: goal ? actionGroupType(goal) : "task" as const,
    title: goal?.title ?? "",
    outcome: goal?.outcome ?? "",
    areaId: goal?.areaId ?? "",
    priority: goal?.priority ?? "normal",
    targetDate: goal?.targetDate ?? "",
    criteria: criteria.map((item) => item.title).join("\n")
  };
  const goalDraft = usePersistentDraft("goal-edit", initialGoalForm, 450, { targetId: goalId ?? "new", baseVersion: goal?.version, enabled: Boolean(goalId) });
  const goalForm = goalDraft.value;
  const setGoalForm = goalDraft.setValue;
  const [materialActionId, setMaterialActionId] = useState<string>();
  const [actionMenuId, setActionMenuId] = useState<string>();
  const [statusTarget, setStatusTarget] = useState<ActionStatusTarget>();
  const [resultActionId, setResultActionId] = useState<string>();
  const [dialogSaving, setDialogSaving] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [trashOpen, setTrashOpen] = useState(false);
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [visibilityError, setVisibilityError] = useState("");
  const actionsSectionRef = useRef<HTMLDivElement>(null);
  const newActionInputRef = useRef<HTMLInputElement>(null);
  const progressCompletion = useCreationReceipt(progressDraft.storageKey, { value: progressDraft.value.receipt, save: (receipt) => { progressDraft.setValue((current) => ({ ...current, receipt })); return progressDraft.flush(); } });
  const progressLocked = useRef(false);
  const progressContentRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (progressDraft.restored) setProgressOpen(true); }, [progressDraft.restored]);
  useEffect(() => { const id = searchParams.get("action"); if (id) requestAnimationFrame(() => { const target = document.querySelector<HTMLElement>(`[data-action-id="${CSS.escape(id)}"]`); target?.scrollIntoView?.({ block: "center", behavior: "auto" }); target?.focus(); }); }, [searchParams, state.actions]);
  if (!goal && loading) return <AppShell navigationReady={false}><p role="status">{t("Ładowanie…")}</p></AppShell>;
  if (!goal) return <AppShell><EmptyState icon={<Flag />} title={t("Nie znaleziono grupy")} detail={t("Grupa nie istnieje albo nie jest dostępna w tej przestrzeni pracy.")} action={<Button onClick={() => navigate("/goals")}>{t("Wróć do grup działań")}</Button>} /></AppShell>;
  const isCategory = actionGroupType(goal) === "category";
  const conversionBlocker = isCategory ? undefined : categoryConversionBlocker(state, goal);
  const groupActions = state.actions.filter((item) => item.goalId === goal.id && !item.trashedAt).sort((a, b) => a.position - b.position);
  const actions = groupActions.filter(isActiveAction);
  const updates = mergePagedItems(state.progressEntries.filter((item) => item.goalId === goal.id), progressPage.data?.items ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const links = state.knowledgeLinks.filter((item) => item.goalId === goal.id);
  const linkedKnowledge = links.map((link) => ({ link, item: state.knowledge.find((item) => item.id === link.knowledgeItemId) })).filter((value) => value.item);
  const legacySessions = state.focusSessions.filter((session) => session.projectId === goal.id);
  const nextAction = actions.find((action) => action.isNext && ["ready", "in_progress"].includes(action.status));
  const today = localDateForTimeZone(new Date(), state.workspaceTimezone);
  const completedCriteria = criteria.filter((item) => item.completed).length;
  const visibleCriteria = criteriaExpanded ? criteria : criteria.slice(0, 3);
  const project = goal.areaId ? state.areas.find((area) => area.id === goal.areaId) : undefined;
  const fallbackBreadcrumbs: NavigationBreadcrumb[] = project ? [{ label: t("Projekty"), to: "/projects" }, { label: project.name, to: `/projects/${encodeURIComponent(project.id)}` }] : [{ label: t("Grupy działań"), to: "/goals" }];
  const goalRoute = `/goals/${encodeURIComponent(goal.id)}`;
  const currentBreadcrumb = { label: t("Grupa: {0}", goal.title), to: goalRoute };
  const breadcrumbs = breadcrumbsForPage(location.state, fallbackBreadcrumbs, currentBreadcrumb);
  const priorityLabel = goal.priority === "high" ? t("Wysoka ważność") : goal.priority === "low" ? t("Niska ważność") : t("Normalna ważność");

  const openGoalEditor = () => {
    setDialogError("");
    setGoalConflict(false);
    setEditGoal(true);
  };
  const closeGoalMenu = (target: HTMLElement) => target.closest("details")?.removeAttribute("open");
  const changeActionStatus = (action: typeof actions[number], status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => actionMutation.run(`goal-action-status:${action.id}`, async () => {
    const previous = { status: action.status, blocker: action.blocker, reviewOn: action.reviewOn };
    await setActionStatus(action.id, status, blocker, action.version, reviewOn);
    notifyActionStatus({ status, message: t("Status zmieniono na „{0}”.", actionStatusLabels[status]), undo: () => setActionStatus(action.id, previous.status, previous.blocker, action.version + 1, previous.reviewOn ?? null), action: status === "completed" && !state.knowledgeLinks.some((link) => link.actionId === action.id && link.meaning === "result") ? { label: t("Dodaj rezultat"), onClick: () => setResultActionId(action.id) } : undefined });
  });
  const completeGoalAction = (action: GoalAction) => actionMutation.run(`goal-action-status:${action.id}`, () => completeActionWithUndo({
    action,
    setActionStatus,
    undoActionCompletion,
    notifyActionStatus,
    hasResult: state.knowledgeLinks.some((link) => link.actionId === action.id && link.meaning === "result"),
    onAddResult: () => setResultActionId(action.id),
  }));
  const openActionEditor = (action: typeof actions[number]) => setEditActionId(action.id);
  const saveActionEdit = (action: GoalAction, value: ActionEditValue, expectedVersion?: number) => actionMutation.run(`goal-action-edit:${action.id}`, () => updateAction(action.id, { ...actionGroupAssignment(state, action, value.areaId, value.goalId), title: value.title, detail: value.detail, scheduledFor: value.scheduledFor || null, checklist: value.checklist }, expectedVersion));
  const runDialog = async (operation: () => Promise<void>, close: () => void) => {
    if (dialogSaving) return;
    setDialogSaving(true); setDialogError("");
    try { await operation(); close(); }
    catch (caught) { if (isDraftVersionConflict(caught)) setGoalConflict(true); setDialogError(caught instanceof Error ? caught.message : t("Nie udało się zapisać zmiany.")); }
    finally { setDialogSaving(false); }
  };
  const editedGroupType = actionGroupType(goalForm);
  const editedGroupIsTask = editedGroupType === "task";
  const saveGoal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const previousByTitle = new Map(criteria.map((item) => [item.title, item]));
    const nextCriteria = goalForm.criteria.split("\n").map((title) => title.trim()).filter(Boolean)
      .map((title) => previousByTitle.get(title) ?? { id: crypto.randomUUID(), title, completed: false });
    void runDialog(() => updateGoal(goal.id, {
      groupType: editedGroupType,
      title: goalForm.title,
      outcome: goalForm.outcome,
      areaId: goalForm.areaId || null,
      priority: goalForm.priority,
      targetDate: editedGroupIsTask ? goalForm.targetDate || null : null,
      criteria: editedGroupIsTask ? nextCriteria : []
    }, typeof goalDraft.baseVersion === "number" ? goalDraft.baseVersion : undefined), () => {
      goalDraft.clear();
      setEditGoal(false);
    });
  };
  const move = async (actionId: string, direction: -1 | 1) => {
    const index = actions.findIndex((action) => action.id === actionId);
    const adjacent = actions[index + direction];
    const current = actions[index];
    if (!current || !adjacent) return;
    await Promise.all([updateAction(current.id, { position: adjacent.position }), updateAction(adjacent.id, { position: current.position })]);
  };
  const changeGoalVisibility = async (visibility: "archived" | "trashed" | "active") => {
    if (visibilitySaving) return;
    setVisibilitySaving(true); setVisibilityError("");
    try {
      await setGoalVisibility(goal.id, visibility);
      if (visibility === "active") {
        notifyUndo({ event: "changed", message: t("Przywrócono grupę."), undo: () => setGoalVisibility(goal.id, goal.visibility) });
        return;
      }
      notifyUndo({ event: visibility === "archived" ? "archived" : "changed", message: visibility === "archived" ? t("Grupa zarchiwizowana.") : t("Grupa przeniesiona do Kosza."), undo: () => setGoalVisibility(goal.id, "active") });
      setTrashOpen(false);
      navigate(`/goals?status=${visibility}`);
    } catch (caught) {
      setVisibilityError(caught instanceof Error ? caught.message : t("Nie udało się zmienić widoczności grupy."));
    } finally {
      setVisibilitySaving(false);
    }
  };
  const changeGoalStatus = async (status: "active" | "paused" | "achieved" | "abandoned", reason?: string) => {
    if (goalStatusSaving) return;
    setGoalStatusSaving(true); setGoalStatusError("");
    try {
      const previous = goal.status;
      await setGoalStatus(goal.id, status, reason);
      notifyUndo({
        event: status === "achieved" ? "completed" : "changed",
        message: status === "achieved" ? t("Zadanie oznaczone jako ukończone.") : status === "abandoned" ? t("Zadanie porzucone.") : status === "paused" ? t("Grupa wstrzymana.") : t("Grupa wznowiona."),
        undo: () => setGoalStatus(goal.id, previous, previous === "abandoned" ? t("Cofnięto późniejszą zmianę stanu.") : undefined)
      });
      statusReasonDraft.clear();
      setPendingGoalStatus(undefined);
    } catch (caught) {
      setGoalStatusError(caught instanceof Error ? caught.message : t("Nie udało się zmienić stanu grupy."));
    } finally {
      setGoalStatusSaving(false);
    }
  };

  const inactive = goal.visibility === "archived" || goal.visibility === "trashed" || (project && (project.visibility === "archived" || project.visibility === "trashed"));
  const actionNavigation = { breadcrumbs, returnTo: locationAddress(location), returnLabel: t("Grupa: {0}", goal.title) };
  const renderAction = (action: GoalAction, featured = false) => {
    const readOnly = Boolean(inactive) || !isActiveAction(action);
    const actionKey = `goal-action:${action.id}`;
    const statusKey = `goal-action-status:${action.id}`;
    const error = actionMutation.error(actionKey) ?? actionMutation.error(statusKey);
    return <ActionListRow key={action.id} as="div" role="listitem" className={featured ? "goal-featured-action" : "goal-action"}
      action={action} navigation={actionNavigation}
      timeZone={state.workspaceTimezone} today={today} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates)}
      busy={actionMutation.isBusy(statusKey)} onOpenStatus={readOnly ? undefined : () => setStatusTarget({ action, menu: true })}
      onToggleComplete={readOnly ? undefined : () => void (action.status === "completed" ? changeActionStatus(action, "ready") : completeGoalAction(action))}
      indicator={featured || action.isNext ? <span className="action-next-badge">{t("Następne")}</span> : null}
      description={action.detail || undefined}
      tools={!readOnly ? <ActionOverflowButton action={action} busy={actionMutation.isBusy(actionKey)} onClick={() => setActionMenuId(action.id)} /> : undefined}>
      {!featured && action.checklist.length ? <ActionChecklist action={readOnly ? { ...action, archivedContext: true } : action} busy={actionMutation.isBusy(actionKey) || actionMutation.isBusy(statusKey) || actionMutation.isBusy(`goal-action-edit:${action.id}`)} collapsible /> : null}
      {error && !readOnly ? <p className="inline-mutation-error" role="alert">{error} <button type="button" onClick={() => void (actionMutation.retry(actionKey) ?? actionMutation.retry(statusKey))?.()}>{t("Spróbuj ponownie")}</button></p> : null}
      {!featured && !readOnly ? <>
        <div className="action-menu">
          <Button variant="ghost" aria-label={t("Edytuj: {0}", action.title)} onClick={() => openActionEditor(action)}><Pencil /></Button>
          <Button variant="ghost" aria-label={t("Przesuń wyżej: {0}", action.title)} disabled={action.id === actions[0]?.id} onClick={() => void move(action.id, -1)}><ArrowUp /></Button>
          <Button variant="ghost" aria-label={t("Przesuń niżej: {0}", action.title)} disabled={action.id === actions.at(-1)?.id} onClick={() => void move(action.id, 1)}><ArrowDown /></Button>
          <Button variant="ghost" loading={actionMutation.isBusy(`goal-action:${action.id}`)} onClick={() => { const previous = action.pinnedToToday; void actionMutation.run(`goal-action:${action.id}`, async () => { await updateAction(action.id, { pinnedToToday: !previous }); notifyUndo({ message: previous ? t("Odpięto od Startu.") : t("Przypięto do Startu."), undo: () => updateAction(action.id, { pinnedToToday: previous }) }); }); }}>{action.pinnedToToday ? t("Odepnij") : t("Przypnij")}</Button>
          {['ready', 'in_progress'].includes(action.status) && !action.isNext && <Button variant="ghost" disabled={actionMutation.isBusy(`goal-action:${action.id}`)} onClick={() => void actionMutation.run(`goal-action:${action.id}`, () => setNextAction(goal.id, action.id))}>{t("Ustaw jako następne")}</Button>}
          {['ready', 'in_progress', 'testing'].includes(action.status) && <Button variant="ghost" aria-label={t("Zablokuj: {0}", action.title)} onClick={() => { setDialogError(""); setBlockActionId(action.id); }}><LockKeyhole /></Button>}
          {action.status === "blocked" && <Button variant="ghost" disabled={actionMutation.isBusy(`goal-action:${action.id}`)} onClick={() => void actionMutation.run(`goal-action:${action.id}`, () => setActionStatus(action.id, "ready"))}><RotateCcw />{t("Odblokuj")}</Button>}
          {action.recurringTemplateId && !["completed", "skipped", "cancelled"].includes(action.status) && <Button variant="ghost" loading={actionMutation.isBusy(`goal-action:${action.id}`)} onClick={() => { const previous = action.status; void actionMutation.run(`goal-action:${action.id}`, async () => { await setActionStatus(action.id, "skipped"); notifyActionStatus({ status: "skipped", message: t("Działanie pominięte."), undo: () => setActionStatus(action.id, previous, action.blocker) }); }); }}><SkipForward />{t("Pomiń")}</Button>}
          {!['completed', 'cancelled'].includes(action.status) && <Button variant="danger" loading={actionMutation.isBusy(`goal-action:${action.id}`)} onClick={() => { const previous = action.status; void actionMutation.run(`goal-action:${action.id}`, async () => { await setActionStatus(action.id, "cancelled"); notifyActionStatus({ status: "cancelled", message: t("Działanie anulowane."), undo: () => setActionStatus(action.id, previous, action.blocker) }); }); }}><Ban />{t("Anuluj Działanie")}</Button>}
        </div>
        <KnowledgeSuggestions projectId={goal.areaId} target={{ goalId: goal.id }} />
      </> : null}
      {!readOnly && <ActionKnowledgeRelations action={action} navigation={actionNavigation}
        onClosePicker={materialActionId === action.id ? () => setMaterialActionId(undefined) : undefined} />}
    </ActionListRow>;
  };

  const openActions = actions.filter(isOpenAction);
  if (!isCategory && nextAction) openActions.sort((a, b) => Number(b.id === nextAction.id) - Number(a.id === nextAction.id));
  const historicalActions = groupActions.filter((action) => !isOpenAction(action));
  const saveProgress = (event: FormEvent) => {
    event.preventDefault();
    if (progressLocked.current || progressCompletion.receipt || !progress.content.trim() || !progressDraft.flush()) return;
    const snapshot = { ...progress, commandId: progress.commandId || crypto.randomUUID() };
    progressDraft.setValue(snapshot); progressDraft.flush();
    progressLocked.current = true;
    void actionMutation.run("goal-progress", async () => {
      try {
        if (progressCompletion.receipt) return;
        await addProgress(goal.id, snapshot.kind, snapshot.content, undefined, undefined, snapshot.commandId);
        progressCompletion.remember({ id: goal.id, url: goalRoute, message: t("Postęp zapisano.") });
        if (!progressCompletion.finish(() => progressDraft.clear({ kind: "note", content: "", commandId: crypto.randomUUID(), receipt: undefined }))) throw new Error(t("Postęp zapisano. Usuń zapisany szkic."));
        notifySuccess(t("Postęp zapisano."));
      } finally { progressLocked.current = false; }
    });
  };

  if (inactive) return <AppShell appearance="focus-detail">
    <PageHeading className="detail-surface-toolbar" context={<ContextNavigation current={{ label: goal.title, to: goalRoute }}
      fallbackBreadcrumbs={fallbackBreadcrumbs} fallbackReturnTo="/goals" fallbackReturnLabel={t("Wszystkie grupy")} showBack="outside-trail" includeCurrent />} />
    <section className="detail-surface"><header className="detail-surface-header"><h1>{goal.title}</h1></header>
    {project && project.visibility !== "active" && <NavigationLink {...actionNavigation} to={`/projects/${encodeURIComponent(project.id)}`}>{t("Projekt: {0}", project.name)}</NavigationLink>}
    <p role="status">{goal.visibility === "trashed" ? t("W Koszu") : goal.visibility === "archived" ? t("W Archiwum") : t("Projekt jest nieaktywny.")}</p>
    {goal.visibility !== "active" && <p>{project && project.visibility !== "active"
      ? t("Aby pracować w grupie, przywróć także projekt.") : t("Po przywróceniu grupa wróci na listę grup.")}</p>}
    {goal.outcome && <p>{goal.outcome}</p>}
    {(goal.visibility === "archived" || goal.visibility === "trashed") && <Button loading={visibilitySaving} onClick={() => void changeGoalVisibility("active")}>{t("Przywróć")}</Button>}
    {visibilityError && <p role="alert">{visibilityError}</p>}
    {criteria.length > 0 && <section><h2>{t("Kryteria sukcesu")}</h2><ul>{criteria.map(item => <li key={item.id}>{item.title}</li>)}</ul></section>}
    <div role="list" aria-label={t("Działania")}>{groupActions.map(action => renderAction(action))}</div>
    {linkedKnowledge.map(({ link, item }) => item && <NavigationLink key={link.id} {...actionNavigation} to={`/knowledge/${encodeURIComponent(item.id)}`}>{item.title}</NavigationLink>)}
    </section>
  </AppShell>;
  return <AppShell appearance="focus-detail" addAction={{ label: t("Nowe Działanie"), shortLabel: t("Działanie"), ariaLabel: t("Dodaj Działanie do grupy {0}", goal.title), inline: true, onClick: () => {
    const input = newActionInputRef.current;
    input?.focus({ preventScroll: true });
    input?.scrollIntoView?.({ block: "center" });
  } }}>
    <PageHeading className="detail-surface-toolbar"
      context={<ContextNavigation current={{ label: goal.title, to: goalRoute }} fallbackBreadcrumbs={fallbackBreadcrumbs} fallbackReturnTo={project ? `/projects/${encodeURIComponent(project.id)}` : "/goals"} fallbackReturnLabel={project ? t("Projekt: {0}", project.name) : t("Wszystkie grupy")} showBack="outside-trail" includeCurrent />}
      action={<div className="detail-surface-tools">
      <Button variant="ghost" aria-label={t("Edytuj grupę")} onClick={openGoalEditor}><Pencil aria-hidden="true" /><span>{t("Edytuj")}</span></Button>
      <details className="goal-more-menu"><summary aria-label={t("Opcje grupy")} title={t("Opcje grupy")}><MoreHorizontal /><span className="sr-only">{t("Opcje grupy")}</span></summary><div>
      <div className="goal-menu-context"><span>{actionGroupTypeLabels[actionGroupType(goal)]} · {goalKindLabels[goal.kind]}</span><strong>{project?.name ?? t("Bez Projektu")}</strong>{!isCategory && <small>{priorityLabel} · {goal.targetDate ? t("Termin {0}", new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${goal.targetDate}T12:00:00Z`))) : t("Bez daty docelowej")}</small>}</div>
      <label className="goal-menu-field" htmlFor="goal-status"><span>{t("Stan grupy")}</span><select id="goal-status" value={goal.status} disabled={goalStatusSaving} aria-busy={goalStatusSaving} onChange={(event) => { const status = event.target.value as typeof goal.status; closeGoalMenu(event.currentTarget); if (status === "achieved" || status === "abandoned") { setGoalStatusError(""); setPendingGoalStatus(status); } else void changeGoalStatus(status); }}><option value="active">{t("Aktywny")}</option><option value="paused">{t("Wstrzymany")}</option>{!isCategory ? <><option value="achieved">{t("Ukończone")}</option><option value="abandoned">{t("Porzucone")}</option></> : null}</select></label>
      {!isCategory && goal.status === "active" && historicalActions.length > 0 && !openActions.length && (
        <Button onClick={event => {
          closeGoalMenu(event.currentTarget);
          setGoalStatusError("");
          setPendingGoalStatus("achieved");
        }}><Check />{t("Zamknij zadanie")}</Button>
      )}
      <AIContextExport target={{ type: "goal", id: goal.id }} />
      <Button loading={visibilitySaving} onClick={() => void changeGoalVisibility("archived")}><Archive />{t("Archiwizuj")}</Button>
      <Button variant="danger" disabled={visibilitySaving} onClick={(event) => { closeGoalMenu(event.currentTarget); setVisibilityError(""); setTrashOpen(true); }}><Trash2 />{t("Przenieś do kosza")}</Button>
    </div></details></div>} />
    <DetailSurface title={goal.title} metadata={<>
        <div className="goal-overview-metadata">
          {project && !breadcrumbs.slice(-3, -1).some(crumb => crumb.to?.split(/[?#]/, 1)[0] === `/projects/${encodeURIComponent(project.id)}`) ?
            <NavigationLink className="goal-project-link" to={`/projects/${encodeURIComponent(project.id)}`} {...actionNavigation}>
              <FolderKanban aria-hidden="true" />{project.name}
            </NavigationLink> : null}
          <span className="group-status" data-status={goal.status}>{({ active: t("Aktywna"), paused: t("Wstrzymana"), achieved: t("Ukończona"), abandoned: t("Porzucona") })[goal.status]}</span>
          {!isCategory && goal.targetDate && <time dateTime={goal.targetDate}>{t("Termin {0}", new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${goal.targetDate}T12:00:00Z`)))}</time>}
          {!isCategory && (goal.priority === "high" || goal.priority === "low") ? <Button variant="ghost" data-priority={goal.priority} aria-label={t("Zmień ważność: {0}", priorityLabel)} onClick={openGoalEditor}><Pencil aria-hidden="true" />{priorityLabel}</Button> : null}
        </div>
        {openActions.length > 5 && <div className="group-section-links">
          {!isCategory && criteria.length > 0 && <a href="#goal-criteria-title">{t("Kryteria sukcesu")}</a>}
          <a href="#group-progress">{t("Historia postępu")}</a>
        </div>}
    {goalStatusError && !pendingGoalStatus ? <p className="inline-mutation-error" role="alert">{goalStatusError}</p> : null}
    {visibilityError && !trashOpen ? <p className="inline-mutation-error" role="alert">{visibilityError} <button type="button" onClick={() => void changeGoalVisibility("archived")}>{t("Spróbuj ponownie")}</button></p> : null}
      </>}
      aside={(
    <Panel className="goal-secondary" aria-label={t("Szczegóły grupy")}>
      <div className="goal-secondary-list" id="group-progress" tabIndex={-1}>
        <details className="group-disclosure" open={searchParams.has("progress") || progressDraft.restored || undefined}>
          <DetailSummary icon={History}><span>{t("Historia postępu")}</span>{updates.length > 0 && <span>({updates.length}{progressPage.hasNextPage ? "+" : ""})</span>}</DetailSummary>
        <h3 className="sr-only">{t("Szybki wpis postępu")}</h3>
        <details className="goal-progress-section" open={progressOpen} onToggle={(event) => { const open = event.currentTarget.open; setProgressOpen(open); if (open) progressContentRef.current?.focus(); }}>
          <DetailSummary icon={Plus}>{t("Dodaj wpis postępu")}</DetailSummary>
          <div className="goal-secondary-content"><form className="progress-form" onSubmit={saveProgress}><label className="progress-form-field" htmlFor="goal-progress-kind"><span>{t("Rodzaj aktualizacji")}</span><select disabled={actionMutation.isBusy("goal-progress") || Boolean(progressCompletion.receipt)} id="goal-progress-kind" aria-label={t("Rodzaj aktualizacji")} value={progress.kind} onChange={(event) => setProgress((current) => ({ ...current, kind: event.target.value as typeof current.kind }))}>{Object.entries(progressKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="progress-form-field progress-form-content" htmlFor="goal-progress-content"><span>{t("Treść aktualizacji")}</span><textarea ref={progressContentRef} disabled={actionMutation.isBusy("goal-progress") || Boolean(progressCompletion.receipt)} id="goal-progress-content" aria-label={t("Treść aktualizacji")} placeholder={t("Co się zmieniło?")} rows={3} value={progress.content} onChange={(event) => setProgress((current) => ({ ...current, content: event.target.value }))} required /></label><div className="progress-form-feedback"><DraftStatus status={progressDraft.status} errorMessage={progressDraft.errorMessage} onRetry={() => void progressDraft.retry()} onCopy={() => void navigator.clipboard?.writeText(progress.content)} />{actionMutation.error("goal-progress") && !progressCompletion.receipt ? <p className="inline-mutation-error" role="alert">{actionMutation.error("goal-progress")} <button type="button" onClick={() => void actionMutation.retry("goal-progress")?.()}>{t("Spróbuj ponownie")}</button></p> : null}</div>{progressCompletion.receipt ? <Button type="button" onClick={() => progressCompletion.finish(() => progressDraft.clear({ kind: "note", content: "", commandId: crypto.randomUUID(), receipt: undefined }))}>{t("Usuń zapisany szkic")}</Button> : null}<Button type="submit" loading={actionMutation.isBusy("goal-progress")} disabled={!progress.content.trim() || Boolean(progressCompletion.receipt)}>{t("Zapisz postęp")}</Button></form></div>
        </details>
          <div className="goal-secondary-content"><div className="timeline">{updates.map((entry) => <div key={entry.id} tabIndex={-1} ref={node => { if (node && searchParams.get("progress") === entry.id && !node.dataset.visited) { node.dataset.visited = "true"; node.focus(); } }}><span>{progressKindLabels[entry.kind]}</span><p>{entry.content}</p><time>{new Date(entry.createdAt).toLocaleString(locale)}</time></div>)}{!updates.length && <p className="muted-copy">{t("Pierwsza krótka aktualizacja zbuduje historię postępu.")}</p>}</div>{progressPage.isError && updates.length ? <p className="inline-mutation-error" role="alert">{t("Nie udało się pobrać dalszej historii postępu.")}</p> : null}{updates.length && progressPage.hasNextPage ? <div className="list-pagination"><Button loading={progressPage.isFetchingNextPage} onClick={() => void progressPage.fetchNextPage()}>{t("Załaduj starsze")}</Button></div> : null}</div>
        </details>
        <details className="group-disclosure" open={(isCategory && linkedKnowledge.length > 0) || undefined}>
          <DetailSummary icon={Link2}><span>{t("Powiązana Wiedza")}</span>{linkedKnowledge.length > 0 && <span>({linkedKnowledge.length})</span>}</DetailSummary>
          <div className="goal-secondary-content">{linkedKnowledge.map(({ link, item }) => <div className="linked-knowledge" key={link.id} data-navigation-card-id={navigationCardId("knowledge", item!.id)} tabIndex={-1}><NavigationLink to={routeForEntity({ type: "knowledge", id: item!.id })} breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={t("Grupa: {0}", goal.title)} sourceCardId={navigationCardId("knowledge", item!.id)}>{item!.title}</NavigationLink><Button variant="ghost" aria-label={t("Odłącz {0}", item!.title)} onClick={() => void unlinkKnowledge(link.id)}>×</Button></div>)}<div className="inline-link"><select aria-label={t("Element Wiedzy")} value={knowledgeId} onChange={(event) => setKnowledgeId(event.target.value)}><option value="">{t("Wybierz materiał…")}</option>{state.knowledge.filter((item) => !links.some((link) => link.knowledgeItemId === item.id)).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Button disabled={!knowledgeId} onClick={() => void linkKnowledge(knowledgeId, { goalId: goal.id }, "material").then(() => setKnowledgeId(""))}>{t("Połącz")}</Button></div></div>
        </details>
        {legacySessions.length > 0 ? <details className="group-disclosure"><DetailSummary icon={History}>{t("Historia pracy")} ({legacySessions.length})</DetailSummary><div className="goal-secondary-content">{legacySessions.map((session) => <NavigationLink {...actionNavigation} className="history-link" key={session.id} to={`/history/focus/${session.id}`}>{new Date(session.startedAt).toLocaleString(locale)}<span>{session.endedAt ? t("Zakończona") : t("Historyczna")}</span></NavigationLink>)}</div></details> : null}
      </div>
    </Panel>
      )}>
      {goal.outcome && <p className="goal-description">{goal.outcome}</p>}
    <Panel className="goal-next-step group-actions-surface" aria-labelledby="group-actions-title">
      <div className="section-heading"><h2 id="group-actions-title">{t("Działania")}</h2><span>{t("Otwarte")} ({openActions.length}) · {t("Ukończone")} ({historicalActions.filter((action) => action.status === "completed").length})</span></div>
      {openActions.length ? <ActionStatusHoldHint /> : null}
      <div ref={actionsSectionRef} className="action-list" role="list">{openActions.map((action) => renderAction(action, action.id === nextAction?.id))}</div>
      <InlineGoalAction goal={goal} inputRef={newActionInputRef} />
      {historicalActions.length ? <details className="goal-action-history"><DetailSummary icon={History}><span>{t("Historia Działań")}</span> ({historicalActions.length})</DetailSummary><div className="action-list" role="list">{historicalActions.map((action) => renderAction(action))}</div></details> : null}

    </Panel>
    {!isCategory && criteria.length > 0 ? <section className="goal-criteria-surface" aria-labelledby="goal-criteria-title"><div className="goal-section-heading"><div><h2 id="goal-criteria-title" tabIndex={-1}>{t("Kryteria sukcesu")}</h2></div><strong>{t("{0} z {1}", completedCriteria, criteria.length)}</strong></div><ul className="plain-list">{visibleCriteria.map((item) => { const key = `criterion:${item.id}`; return <li key={item.id}><label className="criterion-check"><input type="checkbox" checked={item.completed} disabled={actionMutation.isBusy(key)} onChange={() => void actionMutation.run(key, () => updateGoal(goal.id, { criteria: criteria.map((criterion) => criterion.id === item.id ? { ...criterion, completed: !criterion.completed } : criterion) }))} />{item.completed ? <Check /> : <Circle />}<span>{item.title}</span></label>{actionMutation.error(key) ? <p className="inline-mutation-error" role="alert">{actionMutation.error(key)} <button type="button" onClick={() => void actionMutation.retry(key)?.()}>{t("Spróbuj ponownie")}</button></p> : null}</li>; })}</ul>{criteria.length > 3 ? <button type="button" className="show-more-link" onClick={() => setCriteriaExpanded((current) => !current)}>{criteriaExpanded ? t("Pokaż mniej") : t("Pokaż wszystkie ({0})", criteria.length)}</button> : null}</section> : null}
    </DetailSurface>
    <Modal open={Boolean(actionMenuId)} closeDisabled={Boolean(actionMenuId && actionMutation.isBusy(`goal-action:${actionMenuId}`))} title={t("Działanie — więcej opcji")} onClose={() => setActionMenuId(undefined)}>{(() => { const action = actions.find((candidate) => candidate.id === actionMenuId); if (!action) return null; const key = `goal-action:${action.id}`; return <div className="mobile-action-sheet"><Button disabled={actionMutation.isBusy(key)} onClick={() => { setActionMenuId(undefined); setStatusTarget({ action, menu: true }); }}><Circle />{t("Zmień status")}</Button><Button disabled={actionMutation.isBusy(key)} onClick={() => { setActionMenuId(undefined); openActionEditor(action); }}><Pencil />{t("Edytuj")}</Button>
      <Button onClick={() => {
        setActionMenuId(undefined);
        requestActionMaterial(action);
      }}><Plus />{t("Dodaj materiał")}</Button>
      <Button onClick={() => {
        setActionMenuId(undefined);
        setMaterialActionId(action.id);
      }}><Link2 />{t("Połącz wiedzę")}</Button>
      {action.id !== actions[0]?.id ? <Button disabled={actionMutation.isBusy(key)} onClick={() => void actionMutation.run(key, async () => { await move(action.id, -1); setActionMenuId(undefined); })}><ArrowUp />{t("Przesuń wyżej")}</Button> : null}{action.id !== actions.at(-1)?.id ? <Button disabled={actionMutation.isBusy(key)} onClick={() => void actionMutation.run(key, async () => { await move(action.id, 1); setActionMenuId(undefined); })}><ArrowDown />{t("Przesuń niżej")}</Button> : null}{["ready", "in_progress"].includes(action.status) && !action.isNext ? <Button disabled={actionMutation.isBusy(key)} onClick={() => void actionMutation.run(key, async () => { await setNextAction(goal.id, action.id); setActionMenuId(undefined); })}>{t("Ustaw jako następne")}</Button> : null}<Button loading={actionMutation.isBusy(key)} onClick={() => void actionMutation.run(key, async () => { await updateAction(action.id, { pinnedToToday: !action.pinnedToToday }); setActionMenuId(undefined); })}>{action.pinnedToToday ? t("Odepnij od Startu") : t("Przypnij do Startu")}</Button>{["ready", "in_progress", "testing"].includes(action.status) ? <Button disabled={actionMutation.isBusy(key)} onClick={() => { setActionMenuId(undefined); setDialogError(""); setBlockActionId(action.id); }}><LockKeyhole />{t("Zablokuj")}</Button> : null}{action.status === "blocked" ? <Button disabled={actionMutation.isBusy(key)} onClick={() => void actionMutation.run(key, async () => { await setActionStatus(action.id, "ready"); setActionMenuId(undefined); })}><RotateCcw />{t("Odblokuj")}</Button> : null}{action.recurringTemplateId ? <Button loading={actionMutation.isBusy(key)} onClick={() => { const previous = action.status; void actionMutation.run(key, async () => { await setActionStatus(action.id, "skipped"); setActionMenuId(undefined); notifyActionStatus({ status: "skipped", message: t("Działanie pominięte."), undo: () => setActionStatus(action.id, previous, action.blocker) }); }); }}><SkipForward />{t("Pomiń")}</Button> : null}{!["completed", "cancelled"].includes(action.status) ? <Button variant="danger" loading={actionMutation.isBusy(key)} onClick={() => { const previous = action.status; void actionMutation.run(key, async () => { await setActionStatus(action.id, "cancelled"); setActionMenuId(undefined); notifyActionStatus({ status: "cancelled", message: t("Działanie anulowane."), undo: () => setActionStatus(action.id, previous, action.blocker) }); }); }}><Ban />{t("Anuluj Działanie")}</Button> : null}{actionMutation.error(key) ? <p className="inline-mutation-error" role="alert">{actionMutation.error(key)} <button type="button" onClick={() => void actionMutation.retry(key)?.()}>{t("Spróbuj ponownie")}</button></p> : null}</div>; })()}</Modal>
    {(() => { const action = actions.find((candidate) => candidate.id === statusTarget?.action.id); const statusKey = action ? `goal-action-status:${action.id}` : ""; return <ActionStatusDialog action={action} open={Boolean(action)} menu={statusTarget?.menu} compact busy={Boolean(statusKey && actionMutation.isBusy(statusKey))} error={statusKey ? actionMutation.error(statusKey) : undefined} onClose={() => setStatusTarget(undefined)} onChange={(status, blocker, reviewOn) => action ? changeActionStatus(action, status, blocker, reviewOn) : false} />; })()}
    <Modal open={editGoal} initialFocus="none" closeDisabled={dialogSaving} className="action-form-dialog goal-edit-dialog" title={t("Edytuj grupę działań")} onClose={() => setEditGoal(false)}>
      <form className="action-edit-form" onSubmit={saveGoal}>
        <div className="action-form-body" data-modal-scroll-body>
          <label className="field-label" htmlFor="edit-goal-title">{t("Nazwa")}</label>
          <textarea id="edit-goal-title" rows={1} disabled={dialogSaving} value={goalForm.title}
            onChange={(event) => setGoalForm((current) => ({ ...current, title: event.target.value.replace(/\n/g, " ") }))} required />
          <label className="field-label" htmlFor="edit-goal-outcome">{editedGroupIsTask ? t("Opis i rezultat") : t("Opis")}</label>
          <textarea id="edit-goal-outcome" disabled={dialogSaving} rows={3} value={goalForm.outcome} onChange={(event) => setGoalForm((current) => ({ ...current, outcome: event.target.value }))} />
          <ActionGroupTypePicker value={editedGroupType} disabled={dialogSaving} conversionBlocker={conversionBlocker} onChange={(groupType) => setGoalForm((current) => ({ ...current, groupType }))} />
          {editedGroupType !== actionGroupType(goal) ? <p className="muted-copy">{t("Zmiana typu zachowuje opis, Działania, Wiedzę i historię.")}</p> : null}
          {editedGroupIsTask ? <>
            <label className="field-label" htmlFor="edit-goal-criteria">{t("Kryteria sukcesu")}{" "}<span className="optional-label">{t("jedno w linii")}</span></label>
            <textarea id="edit-goal-criteria" disabled={dialogSaving} rows={4} value={goalForm.criteria} onChange={(event) => setGoalForm((current) => ({ ...current, criteria: event.target.value }))} />
          </> : null}
          <div className="form-grid">
            <div>
              <label className="field-label" htmlFor="edit-goal-project">{t("Projekt")}</label>
              <select id="edit-goal-project" disabled={dialogSaving} value={goalForm.areaId} onChange={(event) => setGoalForm((current) => ({ ...current, areaId: event.target.value }))}>
                <option value="">{t("Bez Projektu")}</option>
                {state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="edit-goal-priority">{t("Ważność")}</label>
              <select id="edit-goal-priority" disabled={dialogSaving} value={goalForm.priority} onChange={(event) => setGoalForm((current) => ({ ...current, priority: event.target.value as typeof current.priority }))}>
                <option value="low">{t("Niska")}</option><option value="normal">{t("Normalna")}</option><option value="high">{t("Wysoka")}</option>
              </select>
            </div>
            {editedGroupIsTask ? <div>
              <label className="field-label" htmlFor="edit-goal-date">{t("Data docelowa")}</label>
              <input id="edit-goal-date" disabled={dialogSaving} type="date" value={goalForm.targetDate} onChange={(event) => setGoalForm((current) => ({ ...current, targetDate: event.target.value }))} />
            </div> : null}
          </div>
          {dialogError ? <p className="auth-message error" role="alert">{dialogError}</p> : null}
          {goalConflict ? <DraftConflictNotice onCopy={() => void navigator.clipboard?.writeText(`${goalForm.title}\n${goalForm.outcome}\n${goalForm.criteria}`)} onOpenCurrent={() => { goalDraft.clear(); setGoalConflict(false); setEditGoal(false); }} /> : null}
        </div>
        <div className="goal-edit-footer">
          {goalDraft.status !== "idle" || goalDraft.dirty ? <div className="goal-edit-draft">
            <DraftStatus status={goalDraft.status} errorMessage={goalDraft.errorMessage} onRetry={() => void goalDraft.retry()} onCopy={() => void navigator.clipboard?.writeText(`${goalForm.title}\n${goalForm.outcome}\n${goalForm.criteria}`)} />
            {goalDraft.dirty ? <Button type="button" variant="ghost" disabled={dialogSaving} onClick={() => goalDraft.clear(initialGoalForm)}>{t("Odrzuć szkic")}</Button> : null}
          </div> : null}
          <div className="modal-actions">
            <Button type="button" disabled={dialogSaving} onClick={() => setEditGoal(false)}>{t("Anuluj")}</Button>
            <Button type="submit" variant="primary" loading={dialogSaving} disabled={!goalForm.title.trim()}>{t("Zapisz grupę")}</Button>
          </div>
        </div>
      </form>
    </Modal>
    <Modal open={Boolean(blockActionId)} closeDisabled={dialogSaving} title={t("Co blokuje Działanie?")} onClose={() => setBlockActionId(undefined)}><textarea aria-label={t("Powód blokady")} rows={3} value={blocker} onChange={(event) => blockerDraft.setValue((current) => ({ ...current, content: event.target.value }))} /><label className="field-label" htmlFor="goal-blocker-review-on">{t("Sprawdź ponownie")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="goal-blocker-review-on" type="date" value={blockerReviewOn} onChange={(event) => blockerDraft.setValue((current) => ({ ...current, reviewOn: event.target.value }))} /><p className="muted-copy">{t("Data powrotu do blokady nie zmienia terminu wykonania Działania.")}</p>{dialogError ? <p className="auth-message error" role="alert">{dialogError}</p> : null}<div className="modal-actions"><DraftStatus status={blockerDraft.status} errorMessage={blockerDraft.errorMessage} onRetry={() => void blockerDraft.retry()} onCopy={() => void navigator.clipboard?.writeText(blocker)} />{blockerDraft.dirty ? <Button type="button" variant="ghost" onClick={blockerDraft.discard}>{t("Odrzuć szkic")}</Button> : null}<Button disabled={dialogSaving} onClick={() => setBlockActionId(undefined)}>{t("Anuluj")}</Button><Button variant="primary" loading={dialogSaving} disabled={!blocker.trim()} onClick={() => blockActionId && void runDialog(() => setActionStatus(blockActionId, "blocked", blocker, actions.find((action) => action.id === blockActionId)?.version, blockerReviewOn || null), () => { blockerDraft.clear(); setBlockActionId(undefined); })}>{t("Zapisz blokadę")}</Button></div></Modal>
    {(() => { const action = state.actions.find((candidate) => candidate.id === editActionId); const key = action ? `goal-action-edit:${action.id}` : ""; return <ActionEditDialog key={action?.id} action={action} open={Boolean(action)} busy={Boolean(key && actionMutation.isBusy(key))} error={key ? actionMutation.error(key) : undefined} onClose={() => setEditActionId(undefined)} onSave={(value, expectedVersion) => action ? saveActionEdit(action, value, expectedVersion) : false} />; })()}
    <Modal open={Boolean(pendingGoalStatus)} closeDisabled={goalStatusSaving} title={pendingGoalStatus === "achieved" ? t("Potwierdź ukończenie grupy") : t("Porzuć zadanie")} onClose={() => setPendingGoalStatus(undefined)}>{pendingGoalStatus === "achieved" ? <><p>{t("Kryteria:")}{" "}{criteria.filter((item) => item.completed).length}/{criteria.length}{t(". Otwarte Działania:")}{" "}{actions.filter((action) => !["completed", "cancelled", "skipped"].includes(action.status)).length}.</p><p className="muted-copy">{t("Potwierdź tylko wtedy, gdy rezultat jest faktycznie osiągnięty.")}</p></> : <><label className="field-label" htmlFor="goal-abandon-reason">{t("Powód porzucenia")}</label><textarea id="goal-abandon-reason" rows={3} value={statusReason} onChange={(event) => statusReasonDraft.setValue({ content: event.target.value })} required /></>}{goalStatusError ? <p className="auth-message error" role="alert">{goalStatusError}</p> : null}<div className="modal-actions"><DraftStatus status={statusReasonDraft.status} errorMessage={statusReasonDraft.errorMessage} onRetry={() => void statusReasonDraft.retry()} onCopy={() => void navigator.clipboard?.writeText(statusReason)} />{statusReasonDraft.dirty ? <Button type="button" variant="ghost" onClick={statusReasonDraft.discard}>{t("Odrzuć szkic")}</Button> : null}<Button disabled={goalStatusSaving} onClick={() => setPendingGoalStatus(undefined)}>{t("Anuluj")}</Button><Button variant={pendingGoalStatus === "abandoned" ? "danger" : "primary"} loading={goalStatusSaving} disabled={pendingGoalStatus === "abandoned" && !statusReason.trim()} onClick={() => { if (!pendingGoalStatus) return; void changeGoalStatus(pendingGoalStatus, statusReason); }}>{pendingGoalStatus === "achieved" ? t("Potwierdź ukończenie") : t("Porzuć zadanie")}</Button></div></Modal>
    <AlertDialog open={trashOpen} title={t("Przenieść grupę do Kosza?")} objectName={goal.title} consequence={t("Grupa działań zniknie z aktywnych widoków i trafi do sekcji odzyskiwania.")} preserved={t("Działania, kryteria, Wiedza i historia postępu pozostaną zachowane.")} recovery={t("Grupę można przywrócić z Kosza albo natychmiast użyć akcji Cofnij.")} confirmLabel={t("Przenieś do Kosza")} loading={visibilitySaving} error={visibilityError} onCancel={() => setTrashOpen(false)} onConfirm={() => changeGoalVisibility("trashed")} />
    <ActionResultDialog action={state.actions.find((candidate) => candidate.id === resultActionId)} open={Boolean(resultActionId)} onClose={() => setResultActionId(undefined)} />
  </AppShell>;
}
