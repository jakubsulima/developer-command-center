import { t } from "../i18n/language";
import { actionGroupAssignment, actionProjectId } from "../domain/actionGroups";
import { AIContextExport } from "../components/AIContextExport";
import { KnowledgeSuggestions } from "../components/KnowledgeSuggestions";
import "./focus-detail.css";
import { CalendarDays, Flag, FolderKanban, Pin, PinOff, LockKeyhole, MoreHorizontal, Pencil } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { DetailSurface } from "../components/DetailSurface";
import { useActionFeedback } from "../components/action-feedback-context";
import { Button, EmptyState } from "../components/ui";
import { actionStatusLabels } from "../domain/labels";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { resolveActionContext } from "../domain/actionContext";
import { ActionResultDialog } from "../components/ActionResultDialog";
import { completeActionWithUndo } from "../components/completeActionWithUndo";
import { ActionKnowledgeRelations } from "../components/ActionKnowledgeRelations";
import { ContextNavigation, NavigationLink } from "../components/ContextNavigation";
import { breadcrumbsForPage, locationAddress, readNavigationBreadcrumbs, readNavigationState, type NavigationBreadcrumb } from "../domain/navigation";
import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { ActionStatusDialog, type ProjectActionStatus } from "../components/ActionStatusControls";
import { ActionSignals } from "../components/ActionSignals";
import { actionPriorityMenuItems, changeActionPriority } from "../components/actionPriorityMenu";
import { ActionEditDialog, type ActionEditValue } from "../components/ActionEditDialog";
import { ActionChecklist } from "../components/ActionChecklist";
import { setStartPinWithUndo } from "../components/setStartPinWithUndo";
import { localDateForTimeZone } from "../domain/activity";
import { resolveRoutineTitle } from "../domain/actionPresentation";

export function ActionDetailPage() {
  const { actionId } = useParams();
  const location = useLocation();
  const { state, mode, loading, updateAction, setActionStatus, undoActionCompletion } = useStore();
  const { notifyActionStatus, notifyUndo, notifySuccess } = useActionFeedback();
  const mutation = useKeyedMutation();
  const [resultOpen, setResultOpen] = useState(false);
  const [statusView, setStatusView] = useState<"statuses" | "blocker">();
  const [editOpen, setEditOpen] = useState(false);
  const actionQuery = useQuery({
    queryKey: ["workspace-action", mode, state.workspaceId, actionId],
    enabled: mode === "supabase" && !loading && Boolean(actionId && state.workspaceId) && !state.actions.some((candidate) => candidate.id === actionId),
    queryFn: () => createSupabaseWorkspaceRepository().loadAction(actionId!, state.workspaceId),
  });
  const action = state.actions.find((candidate) => candidate.id === actionId) ?? actionQuery.data;
  if (!action && (loading || actionQuery.isFetching)) return <AppShell><div role="status" className="app-loading">{t("Ładowanie Działania…")}</div></AppShell>;
  if (!action && actionQuery.isError) return <AppShell><EmptyState icon={<CalendarDays />} title={t("Nie udało się wczytać Działania")} detail={t("Sprawdź połączenie i ponów odczyt.")} action={<Button onClick={() => void actionQuery.refetch()}>{t("Spróbuj ponownie")}</Button>} /></AppShell>;
  if (!action) return <AppShell><EmptyState icon={<CalendarDays />} title={t("Działanie jest niedostępne")} detail={t("Sprawdź, czy adres jest aktualny i czy Działanie należy do tej przestrzeni pracy.")} action={<Link className="button button-primary" to="/actions">{t("Wróć do Działań")}</Link>} /></AppShell>;
  const pinKey = `action-detail:${action.id}`;
  const changePin = () => mutation.run(pinKey, () => setStartPinWithUndo(action, !action.pinnedToToday, updateAction, notifyUndo));
  const statusKey = `action-detail-status:${action.id}`;
  const changeStatus = (status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => mutation.run(statusKey, async () => {
    if (status === "completed") {
      await completeActionWithUndo({
        action,
        setActionStatus,
        undoActionCompletion,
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
    await updateAction(action.id, { ...actionGroupAssignment(state, action, value.areaId, value.goalId), title: value.title, detail: value.detail, scheduledFor: value.scheduledFor || null, checklist: value.checklist }, expectedVersion);
    notifySuccess(t("Zapisano zmiany w Działaniu."));
  });
  const today = localDateForTimeZone(new Date(), state.workspaceTimezone);

  const context = resolveActionContext(action, state);
  const incomingNavigation = readNavigationState(location.state);
  const projectId = actionProjectId(state, action);
  const project = projectId ? state.areas.find((candidate) => candidate.id === projectId) : undefined;
  const returnProjectPath = projectId ? `/projects/${encodeURIComponent(projectId)}` : undefined;
  const projectName = project?.name ?? (returnProjectPath && incomingNavigation?.returnTo.split(/[?#]/, 1)[0] === returnProjectPath && incomingNavigation.returnLabel.startsWith(t("Projekt:")) ? incomingNavigation.returnLabel.slice(t("Projekt:").length).trim() : undefined);
  const fallbackBreadcrumbs: NavigationBreadcrumb[] = context.kind === "goal"
    ? [{ label: t("Grupy działań"), to: "/goals" }, ...(projectName ? [{ label: projectName, to: returnProjectPath }] : []), { label: t("Grupa: {0}", context.name), to: context.to }]
    : context.kind === "project" && projectName ? [{ label: t("Projekty"), to: "/projects" }, { label: projectName, to: context.to }]
      : [{ label: t("Start"), to: "/" }];
  const actionRoute = `/actions/${encodeURIComponent(action.id)}`;
  const currentBreadcrumb = { label: t("Działanie: {0}", action.title), to: actionRoute };
  const breadcrumbs = breadcrumbsForPage(location.state, fallbackBreadcrumbs, currentBreadcrumb);
  const parentLabel = context.kind === "goal" ? t("Grupa działań") : context.kind === "project" ? t("Projekt") : undefined;
  const returnTo = incomingNavigation?.returnTo ?? readNavigationBreadcrumbs(location.state)?.at(-2)?.to ?? context.to;
  const returningToParent = returnTo.split(/[?#]/, 1)[0] === context.to;
  const parentInBreadcrumbs = breadcrumbs.slice(-3, -1).some((breadcrumb) => breadcrumb.to?.split(/[?#]/, 1)[0] === context.to);
  const blocked = action.status === "blocked";
  const openEditor = () => setEditOpen(true);

  return <AppShell appearance="focus-detail" addAction={{ label: t("Dodaj"), ariaLabel: t("Dodaj") }}>
    <PageHeading className="detail-surface-toolbar"
      context={<ContextNavigation current={{ label: action.title, to: actionRoute }} fallbackBreadcrumbs={fallbackBreadcrumbs} fallbackReturnTo={context.to} fallbackReturnLabel={parentLabel && context.name ? context.name : t("Start")} showBack="outside-trail" includeCurrent />}
      action={<div className="detail-surface-tools action-heading-tools">
          <Button variant="ghost" aria-label={t("Edytuj")} onClick={openEditor}><Pencil aria-hidden="true" /><span>{t("Edytuj")}</span></Button>
          <details className="detail-tools-menu">
            <summary aria-label={t("Więcej opcji Działania")}><MoreHorizontal aria-hidden="true" /></summary>
            <div>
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
                <Button key={item.label} variant="ghost" aria-pressed={item.checked} disabled={priorityBusy} onClick={(event) => {
                  const menu = event.currentTarget.closest("details");
                  if (menu) {
                    menu.open = false;
                    menu.querySelector("summary")?.focus();
                  }
                  item.onClick();
                }}>{item.icon}{item.label}</Button>
              )}
              <AIContextExport target={{ type: "action", id: action.id }} />
            </div>
          </details>
        </div>}
    />
    <DetailSurface title={action.title}
      metadata={<div className="action-detail-metadata">
        <ActionSignals action={action} timeZone={state.workspaceTimezone} today={today} routineTitle={resolveRoutineTitle(action, state.recurringActionTemplates)} density="detail" showPriority disabled={mutation.isBusy(statusKey)} onOpenStatus={() => setStatusView("statuses")} />
        {parentLabel && context.name && !parentInBreadcrumbs ? <NavigationLink aria-label={`${parentLabel}: ${context.name}`} className="action-parent-link" data-hide-mobile={returningToParent || undefined} to={context.to} breadcrumbs={breadcrumbs} returnTo={locationAddress(location)} returnLabel={currentBreadcrumb.label}>
          {context.kind === "goal" ? <Flag aria-hidden="true" /> : <FolderKanban aria-hidden="true" />}
          <span>{context.name}</span>
        </NavigationLink> : null}
        {context.kind === "missing-project" ? <p className="muted-copy action-missing-parent" role="status">{t("Projekt tego Działania jest niedostępny.")}</p> : null}
      </div>}
      aside={<div className="action-detail-related">
        <ActionKnowledgeRelations action={action} variant="detail" onAddResult={() => setResultOpen(true)} navigation={{ breadcrumbs, returnTo: locationAddress(location), returnLabel: currentBreadcrumb.label }} />
        <KnowledgeSuggestions projectId={projectId} target={{ actionId: action.id }} />
      </div>}
    >
      {blocked ? <section className="action-blocker-card" aria-labelledby="action-blocker-title">
        <div className="action-blocker-card-heading">
          <LockKeyhole aria-hidden="true" />
          <h2 id="action-blocker-title">{t("Powód blokady")}</h2>
          <Button variant="ghost" aria-label={t("Edytuj blokadę")} onClick={() => setStatusView("blocker")}><Pencil aria-hidden="true" />{t("Edytuj")}</Button>
        </div>
        <p>{action.blocker || t("Nie podano powodu.")}</p>
      </section> : null}
      {mutation.error(pinKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(pinKey)} <button type="button" onClick={() => void mutation.retry(pinKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
      {mutation.error(priorityKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(priorityKey)} <button type="button" onClick={() => void mutation.retry(priorityKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
      <section className="action-description-block" aria-labelledby="action-description-title">
        <h2 id="action-description-title">{t("Opis")}</h2>
        {action.detail ? <p>{action.detail}</p> : <Button variant="ghost" onClick={openEditor}>{t("Dodaj opis")}</Button>}
      </section>
      {action.checklist.length ? <section className="action-checklist-block" aria-labelledby="action-checklist-title">
        <h2 id="action-checklist-title">{t("Lista kroków")}</h2>
        <ActionChecklist key={action.id} action={action} busy={mutation.isBusy(statusKey) || mutation.isBusy(editKey)} />
      </section> : null}
    </DetailSurface>
    <ActionStatusDialog action={action} open={Boolean(statusView)} initialView={statusView} busy={mutation.isBusy(statusKey)} error={mutation.error(statusKey)} onClose={() => setStatusView(undefined)} onChange={changeStatus} />
    {editOpen && <ActionEditDialog key={action.id} action={action} open busy={mutation.isBusy(editKey)} error={mutation.error(editKey)} onClose={() => setEditOpen(false)} onSave={saveEdit} />}
    <ActionResultDialog action={action} open={resultOpen} onClose={() => setResultOpen(false)} />
  </AppShell>;
}
