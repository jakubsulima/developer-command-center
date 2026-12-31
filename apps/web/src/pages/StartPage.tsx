import { knowledgeSearchText } from "../domain/knowledgeFilters";
import { actionProjectId } from "../domain/actionGroups";
import { AddMenu } from "../components/AddMenu";
import { ActionDecisionMenu } from "../components/ActionDecisionMenu";
import { locale, t } from "../i18n/language";
import { useRecentWork, useResumeAction } from "../hooks/useRecentWork";
import { StartActionSource } from "../components/StartActionSource";
import { ReturnToWork, RecentWorkReminder } from "../components/ReturnToWork";
import { CurrentWeekPlanNotice } from "../components/CurrentWeekPlanNotice";
import { KnowledgeRevisitSignal } from "../components/KnowledgeRevisitSignal";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { useCurrentWeekPlan } from "../hooks/useCurrentWeekPlan";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { useEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, CalendarClock, ChevronDown, ListRestart, Pin, ListPlus, ShieldAlert, Sparkles, SquarePen } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { requestAppQuickAdd } from "../components/appQuickAddRequest";
import { AppShell, PageHeading } from "../components/AppShell";
import { ActionStatusDialog, ActionStatusHoldHint, type ActionStatusTarget, type ProjectActionStatus } from "../components/ActionStatusControls";
import { ActionListRow } from "../components/ActionListRow";
import { useActionFeedback } from "../components/action-feedback-context";
import { Modal } from "../components/Modal";
import { Button } from "../components/ui";
import { deriveHomeSummary } from "../domain/homeSummary";
import type { GoalAction } from "../domain/types";
import { resolveActionContext, type ActionContext } from "../domain/actionContext";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { ActionResultDialog } from "../components/ActionResultDialog";
import { completeActionWithUndo } from "../components/completeActionWithUndo";
import { getFirstFlowSnapshot, recordFirstFlowStage } from "../lib/firstFlow";
import { locationAddress } from "../domain/navigation";
import { actionStatusLabels, formatCount } from "../domain/labels";
import { AIStartGuidance } from "../components/AIStartGuidance";
import { describeActionSchedule, resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { isActionVisibleInList } from "../domain/actionsList";
import { isOpenAction } from "../domain/weeklyReview";
import { setStartPinWithUndo } from "../components/setStartPinWithUndo";
import "./start-workspace.css";

function StartActionRow({ suggested, action, context, knowledgeCount, openSchedule, openStatus, onToggleComplete, busy, error, retry, breadcrumbs, returnTo, timeZone, today, routineTitle, showSchedule, focused, resumeLabel, resumeFocus, recentPath }: {
  recentPath?: string;
  focused: boolean;
  resumeLabel?: string;
  resumeFocus: boolean;
  suggested: boolean;
  action: GoalAction;
  context: ActionContext;
  knowledgeCount: number;
  openSchedule: () => void;
  openStatus: () => void;
  onToggleComplete: (keyboardTrigger?: HTMLButtonElement) => void;
  busy: boolean;
  error?: string;
  retry?: () => Promise<boolean>;
  breadcrumbs: Array<{ label: string; to?: string }>;
  returnTo: string;
  timeZone: string;
  today: string;
  routineTitle?: string;
  showSchedule: boolean;
}) {
  const navigation = { breadcrumbs, returnTo, returnLabel: t("Start") };
  const highlighted = (focused && !suggested) || Boolean(resumeLabel);
  return <ActionListRow action={action} navigation={navigation} resumeFocus={resumeFocus} showPriority showPin={!highlighted}
    timeZone={timeZone} today={today} routineTitle={routineTitle} showUnscheduled={false} showSchedule={showSchedule}
    busy={busy} onOpenStatus={openStatus} onToggleComplete={onToggleComplete}
    context={context.kind === "standalone" ? undefined : { label: context.name ?? context.label, to: context.to === "/" ? undefined : context.to }}
    tools={<AddMenu iconOnly label={t("Opcje działania")} ariaLabel={t("Opcje działania: {0}", action.title)} disabled={busy}
      items={[
        { label: t("Zmień termin"), icon: <CalendarClock aria-hidden="true" />, onClick: openSchedule },
        { label: t("Zmień status"), icon: <CircleCheck aria-hidden="true" />, onClick: openStatus }
      ]} />}
    description={knowledgeCount ? t("Wiedza: {0}", knowledgeCount) : undefined}
    eyebrow={highlighted && <strong className="start-focus-label">
      {resumeLabel ?? t("Najważniejsze teraz")}
      {action.pinnedToToday && <Pin aria-label={t("Przypięte do Startu")} role="img" />}
    </strong>}>
    {focused && <StartActionSource action={action} navigation={navigation} recentPath={recentPath} />}
    {error ? <p className="inline-mutation-error" role="alert">{error} <button type="button" onClick={() => void retry?.()}>{t("Spróbuj ponownie")}</button></p> : null}
  </ActionListRow>;
}

export function StartPage() {
  const recent = useRecentWork();
  const resume = useResumeAction();
  const resumePath = resume.action && `/actions/${encodeURIComponent(resume.action.id)}`;
  const resumeLabel = resume.focus ? t("Wznów skupienie") : t("Kontynuuj");
  const desktop = useDesktopLayout();
  const { state, mode, updateAction, setActionStatus, undoActionCompletion, materializeRecurring } = useStore();
  const { notifyActionStatus, notifyUndo } = useActionFeedback();
  const mutation = useKeyedMutation({ inlineErrors: true });
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const materializeOnMount = useRef(materializeRecurring);
  const [scheduleTarget, setScheduleTarget] = useState<GoalAction>();
  const [statusTarget, setStatusTarget] = useState<ActionStatusTarget>();
  const [resultActionId, setResultActionId] = useState<string>();
  const [pickId, setPickId] = useState<string>();
  const todayHeading = useRef<HTMLHeadingElement>(null);
  const now = useWorkspaceClock();
  const planRead = useCurrentWeekPlan(now);
  const currentPlan = planRead.plan;
  const currentDate = new Intl.DateTimeFormat("en-CA", { timeZone: state.workspaceTimezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const summary = useMemo(() => deriveHomeSummary(state, now, mode, currentPlan?.snapshot?.plan.selectedGoals.map((goal) => goal.id)), [state, now, mode, currentPlan]);
  const firstFlow = getFirstFlowSnapshot();
  const hasCompletedAction = state.actions.some((action) => action.status === "completed");
  const showAll = (key: string) => searchParams.get("show") === key;

  useEffect(() => { void materializeOnMount.current(currentDate); }, [currentDate]);
  useEffect(() => {
    if (summary.isPristineWorkspace) recordFirstFlowStage("empty-workspace");
    if (hasCompletedAction && firstFlow.stage !== "unknown") recordFirstFlowStage("first-action-completed");
  }, [firstFlow.stage, hasCompletedAction, summary.isPristineWorkspace]);

  const changeActionStatus = (action: GoalAction, status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => mutation.run(`start-status:${action.id}`, async () => {
    const previous = { status: action.status, blocker: action.blocker, reviewOn: action.reviewOn };
    await setActionStatus(action.id, status, blocker, action.version, reviewOn);
    notifyActionStatus({ status, message: t("Status zmieniono na „{0}”.", actionStatusLabels[status]), undo: () => setActionStatus(action.id, previous.status, previous.blocker, action.version + 1, previous.reviewOn ?? null), action: status === "completed" && !state.knowledgeLinks.some((link) => link.actionId === action.id && link.meaning === "result") ? { label: t("Dodaj rezultat"), onClick: () => setResultActionId(action.id) } : undefined });
  });
  const completeAction = (action: GoalAction, keyboardTrigger?: HTMLButtonElement) => mutation.run(`start-status:${action.id}`, () => completeActionWithUndo({
    keyboardTrigger,
    action,
    setActionStatus,
    undoActionCompletion,
    notifyActionStatus,
    hasResult: state.knowledgeLinks.some((link) => link.actionId === action.id && link.meaning === "result"),
    onAddResult: () => setResultActionId(action.id),
  }));
  const startBreadcrumbs = [{ label: t("Start"), to: "/" }];
  const startAddress = locationAddress(location);
  const choice = summary.recommendation.action;
  const renderAction = (action: GoalAction, showSchedule = true) => {
    const statusKey = `start-status:${action.id}`;
    return <StartActionRow key={action.id} action={action} recentPath={recent?.path} focused={choice?.id === action.id}
      resumeLabel={resume.action?.id === action.id ? resumeLabel : undefined} resumeFocus={Boolean(resume.focus && resume.action?.id === action.id)} suggested={summary.recommendation.kind === "next_action"} context={resolveActionContext(action, state)}
      knowledgeCount={state.knowledgeLinks.filter((link) => link.actionId === action.id).length}
      openSchedule={() => setScheduleTarget(action)}
      openStatus={() => setStatusTarget({ action, menu: true })}
      onToggleComplete={keyboardTrigger => void (action.status === "completed" ? changeActionStatus(action, "ready") : completeAction(action, keyboardTrigger))}
      busy={mutation.isBusy(statusKey)} error={statusTarget?.action.id === action.id ? undefined : mutation.error(statusKey)} retry={mutation.retry(statusKey)}
      breadcrumbs={startBreadcrumbs} returnTo={startAddress} timeZone={state.workspaceTimezone} today={currentDate}
      routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates)} showSchedule={showSchedule} />;
  };

  const todayItems = summary.dayPlan.filter((action, index) => showAll("today") || index < 5 || choice?.id === action.id || resume.action?.id === action.id);
  const visibleToday = new Set(summary.todayActions.map(action => action.id));
  const candidates = state.actions.filter((action) => !visibleToday.has(action.id) &&
    isOpenAction(action) && action.status !== "blocked" && isActionVisibleInList(state, action)
  );
  const [pinQuery, setPinQuery] = useState("");
  const query = knowledgeSearchText(pinQuery.trim());
  const options = pickId === undefined ? [] : candidates.flatMap(action => {
    const context = resolveActionContext(action, state);
    const projectId = actionProjectId(state, action);
    const project = context.kind === "goal" ? state.areas.find(area => area.id === projectId)?.name : undefined;
    const label = [action.title, context.name, project === context.name ? undefined : project].filter(Boolean).join(" · ");
    if (query && !knowledgeSearchText(label).includes(query)) return [];
    const date = action.scheduledFor ? describeActionSchedule(action, currentDate, state.workspaceTimezone) : t("Bez terminu");
    return [{ action, label: label + " · " + date }];
  });
  const selected = options.find(option => option.action.id === pickId)?.action;
  const pinKey = "start-pin";
  const pinning = mutation.isBusy(pinKey);
  const pinError = mutation.error(pinKey);
  const closePinPicker = () => {
    mutation.clearError(pinKey);
    setPickId(undefined);
    setPinQuery("");
  };
  const pinSelected = async (action: GoalAction) => {
    const saved = await mutation.run(pinKey, () => setStartPinWithUndo(action, true, updateAction, notifyUndo));
    if (saved) {
      closePinPicker();
      window.requestAnimationFrame(() => todayHeading.current?.focus({ preventScroll: true }));
    }
  };

  const suggestion = summary.recommendation.kind === "next_action" ? choice : undefined;
  const resumeRoutine = summary.routines.some(action => action.id === resume.action?.id);
  const resumeInPlan = resumeRoutine || todayItems.some(action => action.id === resume.action?.id)
    || Boolean(suggestion && suggestion.id === resume.action?.id);
  const showGuidance = showAll("attention") || showAll("upcoming");

  return <AppShell addAction={{ label: t("Dodaj Działanie"), shortLabel: t("Działanie"), ariaLabel: t("Dodaj nowe Działanie na Starcie"), quickAdd: { mode: "action", scheduledFor: currentDate, draftKey: "start" } }}>
    <PageHeading className="start-page-heading" mobileTitle={t("Start")} title={t("Start")} eyebrow={new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: state.workspaceTimezone }).format(now)} />

    <div className="start-workspace">
      <button type="button" className="start-capture-link" onClick={() => requestAppQuickAdd({ mode: "inbox" })}>
        <SquarePen aria-hidden="true" />
        <strong>{summary.isPristineWorkspace ? t("Zapisz do Skrzynki") : t("Zapisz myśl lub link")}</strong>
      </button>

      <section className="start-layout" aria-labelledby="start-today-title">
        <header className="start-section-heading">
          <h2 id="start-today-title" ref={todayHeading} tabIndex={-1}>{t("Na dziś")}</h2>
          <span className="start-today-count" aria-label={t("{0} na dziś", formatCount(summary.todayActions.length, t("Działanie"), t("Działania"), t("Działań")))}>{summary.todayActions.length}</span>
          <div className="start-today-actions">
            {summary.overdueActions.length > 0 && <Link to="/actions?view=overdue" className="start-overdue-count" aria-label={t("Zaległe Działania") + " " + summary.overdueActions.length}>
              <CalendarClock aria-hidden="true" />{t("Zaległe")} {summary.overdueActions.length}
            </Link>}
            {candidates.length > 0 && <Button variant="ghost" aria-label={t("Przypnij istniejące")} title={t("Przypnij istniejące")} aria-haspopup="dialog" onClick={() => setPickId("")}>
              <ListPlus aria-hidden="true" />
            </Button>}
          </div>
        </header>
        {summary.routines.length > 0 && <p className="start-plan-hint">{t("Działania: {0} · Rutyny: {1}", summary.dayPlan.length, summary.routines.length)}</p>}
        {summary.planCompleted && <p className="start-plan-complete" role="status"><CircleCheck aria-hidden="true" />{t("Plan na dziś wykonany")}</p>}
        {!summary.planCompleted && !summary.todayActions.length && !summary.isPristineWorkspace && <p className="start-plan-hint">{t("Brak zaplanowanych działań na dziś")}</p>}
        {(summary.isPristineWorkspace || todayItems.length > 0) && <div className="start-plan">
          {summary.isPristineWorkspace && <p className="start-plan-hint">{t("Zacznij od jednego kroku")}</p>}
          {todayItems.length > 0 && <>
            <ActionStatusHoldHint />
            <ul className="workspace-list" role="list">{todayItems.map((action) => renderAction(action, !desktop || action.scheduledFor !== currentDate))}</ul>
            {summary.dayPlan.length > 5 && (showAll("today") || todayItems.length < summary.dayPlan.length) ? <Link className="section-link" to={showAll("today") ? "/" : "/?show=today"}>{showAll("today") ? t("Zwiń listę") : t("Zobacz wszystkie")}</Link> : null}
          </>}
        </div>}
        {summary.routines.length > 0 && <details className="start-routines" open={resumeRoutine || undefined}>
          <summary><ListRestart aria-hidden="true" />{t("Rutyny")} · {summary.routines.length}<ChevronDown aria-hidden="true" /></summary>
          {!todayItems.length && !suggestion && <ActionStatusHoldHint />}
          <ul className="workspace-list" role="list">{summary.routines.map(action => renderAction(action, !desktop || action.scheduledFor !== currentDate))}</ul>
        </details>}
      </section>

      <div className="start-context">
        {resume.action && resumePath && !resumeInPlan &&
          <ReturnToWork resumeLabel={resumeLabel} recent={{ title: resume.action.title, path: resumePath + (resume.focus ? "?focus=1" : "") }} />}
        {!resume.action && Boolean(resume.count) && <Link className="start-context-link" to="/actions?view=in_progress"><ListRestart aria-hidden="true" /><span>{t("W toku")} · {resume.count}</span></Link>}
        <KnowledgeRevisitSignal now={now} waitingCount={summary.waitingCount} />
        {suggestion && <section className="start-suggestion" aria-labelledby="start-suggestion-title">
          <h2 id="start-suggestion-title">{t("Propozycja poza planem")}</h2>
          {!todayItems.length && <ActionStatusHoldHint />}
          <ul className="workspace-list" role="list">{renderAction(suggestion)}</ul>
          <Button variant="ghost" onClick={() => setPickId(suggestion.id)}><Pin aria-hidden="true" />{t("Przypnij na dziś")}</Button>
        </section>}
        {recent?.path !== resumePath && <ReturnToWork recent={recent} />}
        {summary.recommendation.kind === "blocked" && !summary.waitingCount ? <Link className="start-context-link" to={summary.recommendation.to}><ShieldAlert aria-hidden="true" /><span>{summary.recommendation.title}</span></Link> : null}
        <details className="start-ai-help" open={showGuidance || undefined}>
          <summary><Sparkles aria-hidden="true" /><span>{t("Plan i podpowiedzi")}</span><ChevronDown aria-hidden="true" /></summary>
          {recent && <RecentWorkReminder key={recent.path} path={recent.path} />}
          <CurrentWeekPlanNotice read={planRead} />
          <AIStartGuidance homeSummary={summary} renderUpcomingAction={(action) => renderAction(action)} />
        </details>
      </div>
    </div>
    <Modal initialFocus="input" open={pickId !== undefined} title={t("Przypnij na dziś")} closeDisabled={pinning} onClose={closePinPicker}>
      <form className="start-pick-action" onSubmit={(event) => {
        event.preventDefault();
        if (selected) void pinSelected(selected);
      }}>
        {selected ? <p>{options.find(option => option.action.id === selected.id)?.label}</p> : <>
          <label className="field-label" htmlFor="pin-search">{t("Szukaj po tytule, Projekcie lub grupie")}</label>
          <input id="pin-search" type="search" value={pinQuery} disabled={pinning} onChange={event => setPinQuery(event.target.value)} />
          <div className="start-pin-results" role="group" aria-label={t("Wybierz istniejące Działanie")}>
            {options.length === 0 && <p role="status">{t("Brak wyników.")}</p>}
            {options.map(({ action, label }) => <button key={action.id} type="button" disabled={pinning} onClick={() => void pinSelected(action)}>
              <ListPlus aria-hidden="true" />{label}
            </button>)}
          </div>
        </>}
        {pinError && <p className="inline-mutation-error" role="alert">{pinError}</p>}
        <div className="modal-actions">
          <Button type="button" disabled={pinning} onClick={closePinPicker}>{t("Anuluj")}</Button>
          {selected && <Button type="submit" variant="primary" loading={pinning}>{t("Przypnij na dziś")}</Button>}
        </div>
      </form>
    </Modal>
    {(() => { const action = state.actions.find((candidate) => candidate.id === statusTarget?.action.id); const statusKey = action ? `start-status:${action.id}` : ""; return <ActionStatusDialog action={action} open={Boolean(action)} menu={statusTarget?.menu} compact busy={Boolean(statusKey && mutation.isBusy(statusKey))} error={statusKey ? mutation.error(statusKey) : undefined} onClose={() => setStatusTarget(undefined)} onChange={(status, blocker, reviewOn) => action ? changeActionStatus(action, status, blocker, reviewOn) : false} />; })()}
    {scheduleTarget && <ActionDecisionMenu action={scheduleTarget} today={currentDate} onClose={() => setScheduleTarget(undefined)} />}
    <ActionResultDialog action={state.actions.find((candidate) => candidate.id === resultActionId)} open={Boolean(resultActionId)} onClose={() => setResultActionId(undefined)} />
  </AppShell>;
}
