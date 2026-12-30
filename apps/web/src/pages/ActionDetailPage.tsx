import { useActionStatusPress } from "../components/useActionStatusPress";
import { t } from "../i18n/language";
import { actionGroupAssignment, actionProjectId } from "../domain/actionGroups";
import { AIContextExport } from "../components/AIContextExport";
import { KnowledgeSuggestions } from "../components/KnowledgeSuggestions";
import "./focus-detail.css";
import { Repeat2, Focus, Minimize2, Archive, CalendarDays, Flag, FolderKanban, Pin, PinOff, LockKeyhole, MoreHorizontal, Pencil, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { DetailSurface } from "../components/DetailSurface";
import { useActionFeedback } from "../components/action-feedback-context";
import { Badge, Button, EmptyState } from "../components/ui";
import { actionStatusLabels } from "../domain/labels";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useActionVisibility } from "../hooks/useActionVisibility";
import { actionContextVisibility } from "../domain/actionArchive";
import { resolveActionContext } from "../domain/actionContext";
import { ActionResultDialog } from "../components/ActionResultDialog";
import { completeActionWithUndo } from "../components/completeActionWithUndo";
import { ActionKnowledgeRelations } from "../components/ActionKnowledgeRelations";
import { ContextNavigation, NavigationLink } from "../components/ContextNavigation";
import { breadcrumbsForPage, locationAddress, readNavigationState, type NavigationBreadcrumb } from "../domain/navigation";
import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { ActionOriginMarker, ActionStatusToggle, ActionStatusTrigger, ActionStatusDialog, type ProjectActionStatus } from "../components/ActionStatusControls";
import { ActionSignals } from "../components/ActionSignals";
import { actionPriorityMenuItems, changeActionPriority } from "../components/actionPriorityMenu";
import { ActionEditDialog, type ActionEditValue } from "../components/ActionEditDialog";
import { ActionWorkingNote } from "../components/ActionWorkingNote";
import { ActionInformation } from "../components/ActionInformation";
import { isOpenAction } from "../domain/weeklyReview";
import { ActionChecklist } from "../components/ActionChecklist";
import { setStartPinWithUndo } from "../components/setStartPinWithUndo";
import { localDateForTimeZone } from "../domain/activity";
import { actionPrimaryStep, formatActionDate, resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { actionArchivePath } from "../domain/routes";
import { useMobileLayout } from "../hooks/useDesktopLayout";

export function ActionDetailPage() {
  const mobile = useMobileLayout();
  const { actionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const focused = new URLSearchParams(location.search).get("focus") === "1";
  const { state, mode, loading, updateAction, setActionStatus, undoActionCompletion } = useStore();
  const { notifyActionStatus, notifyUndo, notifySuccess } = useActionFeedback();
  const mutation = useKeyedMutation();
  const visibility = useActionVisibility();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [statusView, setStatusView] = useState<"statuses" | "blocker">();
  const statusPress = useActionStatusPress(() => setStatusView("statuses"));
  const [editOpen, setEditOpen] = useState(false);
  const actionQuery = useQuery({
    queryKey: ["workspace-action", mode, state.workspaceId, actionId],
    enabled: mode === "supabase" && !loading && Boolean(actionId && state.workspaceId),
    queryFn: async () => await createSupabaseWorkspaceRepository().loadAction(actionId!, state.workspaceId) ?? null,
  });
  const inState = state.actions.find((candidate) => candidate.id === actionId);
  const requested = actionQuery.data;
  const candidate = !inState || (requested && requested.version >= inState.version) ? requested : inState;
  const contextVisibility = candidate ? actionContextVisibility(state, candidate) : undefined;
  const action = candidate && !candidate.trashedAt && contextVisibility !== "trashed" ? candidate : undefined;
  if (!action && (loading || actionQuery.isFetching)) return <AppShell><div role="status" className="app-loading">{t("Ładowanie Działania…")}</div></AppShell>;
  if (!action && actionQuery.isError) return <AppShell><EmptyState icon={<CalendarDays />} title={t("Nie udało się wczytać Działania")} detail={t("Sprawdź połączenie i ponów odczyt.")} action={<Button onClick={() => void actionQuery.refetch()}>{t("Spróbuj ponownie")}</Button>} /></AppShell>;
  if (!action) return <AppShell><EmptyState icon={<CalendarDays />} title={t("Działanie jest niedostępne")} detail={t("Sprawdź, czy adres jest aktualny i czy Działanie należy do tej przestrzeni pracy.")} action={<Link className="button button-primary" to="/actions">{t("Wróć do Działań")}</Link>} /></AppShell>;
  const pinKey = `action-detail:${action.id}`;
  const changePin = () => mutation.run(pinKey, () => setStartPinWithUndo(action, !action.pinnedToToday, updateAction, notifyUndo));
  const statusKey = `action-detail-status:${action.id}`;
  const changeStatus = (status: ProjectActionStatus, blocker?: string, reviewOn?: string | null, keyboardTrigger?: HTMLButtonElement) => mutation.run(statusKey, async () => {
    if (status === "completed") {
      await completeActionWithUndo({
        action,
        setActionStatus,
        undoActionCompletion,
        keyboardTrigger,
        notifyActionStatus,
        hasResult: state.knowledgeLinks.some((link) => link.actionId === action.id && link.meaning === "result"),
        onAddResult: () => setResultOpen(true),
      });
      return;
    }
    const previous = { status: action.status, blocker: action.blocker, reviewOn: action.reviewOn };
    await setActionStatus(action.id, status, blocker, action.version, reviewOn);
    notifyActionStatus({ status, message: t("Status zmieniono na „{0}”.", actionStatusLabels[status]), undo: () => setActionStatus(action.id, previous.status, previous.blocker, action.version + 1, previous.reviewOn ?? null) });
  });
  const editKey = `action-detail-edit:${action.id}`;
  const priorityKey = `action-priority:${action.id}`;
  const priorityBusy = mutation.isBusy(priorityKey);
  const saveEdit = (value: ActionEditValue, expectedVersion?: number) => mutation.run(editKey, async () => {
    await updateAction(action.id, {
      ...actionGroupAssignment(state, action, value.areaId, value.goalId),
      title: value.title, detail: value.detail, checklist: value.checklist,
      ...(value.scheduledFor !== (action.scheduledFor ?? "") && { scheduledFor: value.scheduledFor || null })
    }, expectedVersion);
    notifySuccess(t("Zapisano zmiany w Działaniu."));
  });
  const today = localDateForTimeZone(new Date(), state.workspaceTimezone);

  const context = resolveActionContext(action, state);
  const incomingNavigation = readNavigationState(location.state);
  const projectId = actionProjectId(state, action);
  const project = projectId ? state.areas.find((candidate) => candidate.id === projectId) : undefined;
  const returnProjectPath = projectId ? `/projects/${encodeURIComponent(projectId)}` : undefined;
  const projectName = project?.name ?? (returnProjectPath && incomingNavigation?.returnTo.split(/[?#]/, 1)[0] === returnProjectPath && incomingNavigation.returnLabel.startsWith(t("Projekt:")) ? incomingNavigation.returnLabel.slice(t("Projekt:").length).trim() : undefined);
  const archived = Boolean(action.archivedAt);
  const fallbackBreadcrumbs: NavigationBreadcrumb[] = archived
    ? [{ label: t("Archiwum"), to: actionArchivePath }]
    : context.kind === "goal"
      ? [{ label: t("Grupy działań"), to: "/goals" }, ...(projectName ? [{ label: projectName, to: returnProjectPath }] : []), { label: t("Grupa: {0}", context.name), to: context.to }]
      : context.kind === "project" && projectName ? [{ label: t("Projekty"), to: "/projects" }, { label: projectName, to: context.to }]
        : [...(mobile ? [] : [{ label: t("Start"), to: "/" }]), { label: t("Działania"), to: "/actions" }];
  const actionRoute = focused ? locationAddress(location) : `/actions/${encodeURIComponent(action.id)}`;
  const toggleFocus = () => {
    const params = new URLSearchParams(location.search);
    if (focused) params.delete("focus");
    else params.set("focus", "1");
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, {
      replace: true, state: location.state
    });
    requestAnimationFrame(() => {
      const toggle = toolbarRef.current?.querySelector<HTMLButtonElement>("[data-focus-toggle]");
      const menu = toggle?.closest("details");
      if (menu) menu.open = true;
      toggle?.focus({ preventScroll: true });
    });
  };
  const currentBreadcrumb = { label: t("Działanie: {0}", action.title), to: actionRoute };
  const breadcrumbs = breadcrumbsForPage(location.state, fallbackBreadcrumbs, currentBreadcrumb);
  const parentLabel = context.kind === "goal" ? t("Grupa działań") : context.kind === "project" ? t("Projekt") : undefined;
  const visibleParents = breadcrumbs.slice(-3, -1).map(crumb => crumb.to?.split(/[?#]/, 1)[0]);
  const fallbackParent = fallbackBreadcrumbs.at(-1);
  const blocked = action.status === "blocked";
  const openEditor = () => setEditOpen(true);
  const readOnly = archived || contextVisibility === "archived";
  const visibilityBusy = visibility.isBusy(action.id);
  const archivedGroup = state.goals.find(group => group.id === action.goalId && group.visibility === "archived");
  const actionForDisplay = readOnly ? { ...action, archivedContext: true } : action;
  const finishVisibilityChange = async (result: Promise<boolean | void> | undefined) => {
    if (await result) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) toolbarRef.current?.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
      });
    }
  };

  const canAddSteps = !focused && !readOnly && isOpenAction(action);
  const step = actionPrimaryStep(actionForDisplay);
  const routine = state.recurringActionTemplates.find(series => series.id === action.recurringTemplateId && series.status !== "archived");
  const openStatus = readOnly ? undefined : () => setStatusView("statuses");
  const statusBusy = visibilityBusy || mutation.isBusy(statusKey);
  const primary = step && <Button variant="secondary" disabled={statusBusy}
    onClick={step === "resolve" ? openStatus : () => void changeStatus("ready")}>
    {step === "resolve" ? t("Rozwiąż blokadę") : t("Wznów działanie")}
  </Button>;
  return <AppShell appearance="focus-detail">
    <PageHeading className="detail-surface-toolbar"
      context={<ContextNavigation current={{ label: action.title, to: actionRoute }}
        fallbackBreadcrumbs={fallbackBreadcrumbs}
        fallbackReturnTo={fallbackParent?.to ?? context.to}
        fallbackReturnLabel={fallbackParent?.label ?? t("Start")}
        showBack="outside-trail" compact={mobile} includeCurrent />}
      action={<div ref={toolbarRef} className="detail-surface-tools action-heading-tools">
        {focused ? <Button variant="ghost" data-focus-toggle aria-label={t("Wyjdź ze skupienia")} onClick={toggleFocus}>
          <Minimize2 aria-hidden="true" /><span>{t("Wyjdź ze skupienia")}</span>
        </Button> : null}
        {!focused && archived ? <Button variant="ghost" loading={visibilityBusy} onClick={() => void finishVisibilityChange(visibility.change(action, "active"))}><RotateCcw aria-hidden="true" />{t("Przywróć")}</Button> : null}
        {!focused && !readOnly ? <>
          <Button variant="ghost" aria-label={t("Edytuj")} disabled={visibilityBusy} onClick={openEditor}><Pencil aria-hidden="true" /><span>{t("Edytuj")}</span></Button>
          <details className="detail-tools-menu" onKeyDown={event => {
            if (event.key === "Escape") {
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}>
            <summary aria-label={t("Więcej opcji Działania")}><MoreHorizontal aria-hidden="true" /></summary>
            <div>
              <Button variant="ghost" data-focus-toggle onClick={toggleFocus}><Focus aria-hidden="true" />{t("Skupienie")}</Button>
              {routine && <NavigationLink className="button button-ghost" to={`/routines?editSeries=${encodeURIComponent(routine.id)}&series=${encodeURIComponent(routine.id)}`}
                breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={action.title}>
                <Repeat2 aria-hidden="true" />{t("Ustawienia rutyny")}
              </NavigationLink>}
              {state.actions.some((candidate) => candidate.id === action.id) ? <Button variant="ghost" disabled={mutation.isBusy(pinKey)} onClick={(event) => {
                const menu = event.currentTarget.closest("details");
                if (menu) {
                  menu.open = false;
                  menu.querySelector("summary")?.focus();
                }
                void changePin();
              }}>
                {action.pinnedToToday ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
                {action.pinnedToToday ? t("Odepnij od Startu") : t("Przypnij do Startu")}
              </Button> : null}
              {actionPriorityMenuItems(action, (priority) => void changeActionPriority(action, priority, updateAction, mutation.run)).map((item) =>
                <Button key={item.label} variant="ghost" disabled={priorityBusy} onClick={(event) => {
                  const menu = event.currentTarget.closest("details");
                  if (menu) {
                    menu.open = false;
                    menu.querySelector("summary")?.focus();
                  }
                  item.onClick();
                }}>{item.icon}{item.label}</Button>
              )}
              <Button variant="ghost" disabled={visibilityBusy} onClick={(event) => {
                const menu = event.currentTarget.closest("details");
                if (menu) {
                  menu.open = false;
                  menu.querySelector("summary")?.focus();
                }
                void finishVisibilityChange(visibility.change(action, "archived"));
              }}><Archive aria-hidden="true" />{t("Archiwizuj")}</Button>
              <AIContextExport target={{ type: "action", id: action.id }} />
            </div>
          </details>
        </> : null}
        </div>}
    />
    <DetailSurface title={action.title}
      titleAction={focused && readOnly ? <Badge>{t("W Archiwum")}</Badge> :
        <div className="detail-status-actions" {...(openStatus && !statusBusy && !blocked && !noteSaving && isOpenAction(action) ? statusPress : {})}>
          {openStatus && !blocked && isOpenAction(action) && <ActionStatusToggle action={action} disabled={statusBusy || noteSaving}
            onOpenStatus={openStatus} onToggleComplete={trigger => void changeStatus("completed", undefined, undefined, trigger)} />}
          <ActionStatusTrigger action={action} density="detail" disabled={statusBusy || noteSaving} onClick={openStatus} />
        </div>}
      metadata={focused ? primary : <div className="action-detail-metadata">
        <ActionSignals action={action} timeZone={state.workspaceTimezone} today={today} density="detail"
          showStatus={false} showUnscheduled={false} showPriority />
        {primary}
        {action.occurrenceDate && action.occurrenceDate !== action.scheduledFor &&
          <span className="action-signal">{t("Wystąpienie z {0}", formatActionDate(action.occurrenceDate, "UTC", { style: "detail" }))}</span>}
        {archived && <Badge>{t("W Archiwum")}</Badge>}
        {archived && action.scheduledFor && action.scheduledFor < today && <span>{t("Po przywróceniu miniony termin zostanie usunięty.")}</span>}
        {archived && contextVisibility === "archived" && <span>{t("Po przywróceniu działanie pozostanie ukryte do czasu przywrócenia grupy lub projektu.")}</span>}
        <div className="action-detail-context">
          {mobile && context.kind === "goal" && projectName && returnProjectPath && !visibleParents.includes(returnProjectPath) ?
            <NavigationLink className="action-parent-link" to={returnProjectPath} breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={currentBreadcrumb.label}>
              <FolderKanban aria-hidden="true" /><span>{projectName}</span>
            </NavigationLink> : null}
          {parentLabel && context.name && !visibleParents.includes(context.to) ? <NavigationLink aria-label={`${parentLabel}: ${context.name}`} className="action-parent-link" to={context.to} breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={currentBreadcrumb.label}>
            {context.kind === "goal" ? <Flag aria-hidden="true" /> : <FolderKanban aria-hidden="true" />}
            <span>{context.name}</span>
          </NavigationLink> : null}
          <ActionOriginMarker action={action} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates, t("Rutyna"))} />
        </div>
        {contextVisibility === "archived" ? <p className="muted-copy action-missing-parent" role="status">
          {archivedGroup ? <NavigationLink to={`/goals/${encodeURIComponent(archivedGroup.id)}`} breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={currentBreadcrumb.label}>{t("Grupa w archiwum: {0}", archivedGroup.title)}</NavigationLink>
            : project?.visibility === "archived" && returnProjectPath ? <NavigationLink to={returnProjectPath} breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={currentBreadcrumb.label}>{t("Projekt w archiwum: {0}", project.name)}</NavigationLink>
            : t("Projekt lub grupa tego Działania są w Archiwum.")}
        </p> : context.kind === "missing-project" ? <p className="muted-copy action-missing-parent" role="status">{t("Projekt tego Działania jest niedostępny.")}</p> : null}
      </div>}
      aside={<div key={action.id} className="action-detail-related">
        <ActionKnowledgeRelations action={actionForDisplay} variant={focused ? "focus" : "detail"}
          suggestions={projectId && !focused && !readOnly ? <KnowledgeSuggestions projectId={projectId} target={{ actionId: action.id }} /> : null}
          onAddResult={readOnly ? undefined : () => setResultOpen(true)} navigation={{ breadcrumbs, returnTo: locationAddress(location), returnLabel: currentBreadcrumb.label }} />
        {!focused && <ActionInformation action={action} />}
      </div>}
    >
      {action.status === "completed" && !state.knowledgeLinks.some(link => link.actionId === action.id && link.meaning === "result") &&
        <p className="muted-copy">{t("Brak zapisanego rezultatu.")}</p>}
      {mutation.error(statusKey) && !statusView ? <p role="alert">{mutation.error(statusKey)}</p> : null}
      {blocked ? <section className="action-blocker-card" aria-labelledby="action-blocker-title">
        <div className="action-blocker-card-heading">
          <LockKeyhole aria-hidden="true" />
          <h2 id="action-blocker-title">{t("Powód blokady")}</h2>
          {!readOnly ? <Button variant="ghost" aria-label={t("Edytuj blokadę")} onClick={() => setStatusView("blocker")}><Pencil aria-hidden="true" />{t("Edytuj")}</Button> : null}
        </div>
        <p>{action.blocker || t("Nie podano powodu.")}</p>
      </section> : null}
      {mutation.error(pinKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(pinKey)} <button type="button" onClick={() => void mutation.retry(pinKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
      {mutation.error(priorityKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(priorityKey)} <button type="button" onClick={() => void mutation.retry(priorityKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
      {visibility.error(action.id) ? <p className="inline-mutation-error" role="alert">{visibility.error(action.id)} <button type="button" onClick={() => void finishVisibilityChange(visibility.retry(action))}>{t("Spróbuj ponownie")}</button></p> : null}
      {!focused && action.previousScheduledFor ? <p className="muted-copy">{t("Termin przed przywróceniem: {0}", formatActionDate(action.previousScheduledFor, "UTC", { style: "detail" }))}</p> : null}
      <ActionWorkingNote key={action.id} action={action} readOnly={readOnly} onSavingChange={setNoteSaving} />
      {(action.checklist.length > 0 || canAddSteps) && <section className="action-checklist-block" aria-labelledby="action-checklist-title">
        <h2 id="action-checklist-title">{t("Lista kroków")}</h2>
        <ActionChecklist key={action.id} action={actionForDisplay} inline={!focused}
          busy={visibilityBusy || mutation.isBusy(statusKey) || mutation.isBusy(editKey)} />
      </section>}
    </DetailSurface>
    <ActionStatusDialog action={action} open={!readOnly && Boolean(statusView)} initialView={statusView} busy={statusBusy || noteSaving} error={mutation.error(statusKey)} onClose={() => setStatusView(undefined)} onChange={changeStatus} />
    {!readOnly && editOpen && <ActionEditDialog key={action.id} action={action} open busy={mutation.isBusy(editKey)} error={mutation.error(editKey)} onClose={() => setEditOpen(false)} onSave={saveEdit} />}
    <ActionResultDialog action={action} open={!readOnly && resultOpen} onClose={() => setResultOpen(false)} />
  </AppShell>;
}
