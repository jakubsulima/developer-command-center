import { locale, t } from "../i18n/language";
import { CurrentWeekPlanNotice } from "../components/CurrentWeekPlanNotice";
import { InlineGoalAction } from "../components/InlineGoalAction";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { WeeklyKnowledge } from "../components/WeeklyKnowledge";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { useCurrentWeekPlan } from "../hooks/useCurrentWeekPlan";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { WeeklyMetricsNotice } from "../components/WeeklyMetricsNotice";
import { ArrowDown, BookMarked, CalendarCheck, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Lightbulb, ListChecks, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { NavigationLink } from "../components/ContextNavigation";
import { locationAddress, navigationCardId, readNavigationRestore, type NavigationRestoreState } from "../domain/navigation";
import { useNavigationRestoration } from "../hooks/useNavigationRestoration";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { DraftStatus } from "../components/DraftStatus";
import { horizontalTabIndex } from "../components/horizontalTabIndex";
import { Badge, Button, Panel } from "../components/ui";
import { isOpenAction, blockedActions, deriveWeeklyReview } from "../domain/weeklyReview";
import { isVisibleWorkspaceAction, formatWorkspaceDateRange, localDateForTimeZone } from "../domain/activity";
import { pluralForm } from "../domain/labels";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import type { ReviewRecord, WeeklyReviewSnapshot } from "../domain/types";
import { WeeklyPlanPanel, type WeeklyPlanDraft } from "../components/WeeklyPlanPanel";
import { currentWorkspaceWeek, nextWorkspaceWeek, selectedReviewGoalIds, weeklyPlanActions } from "../domain/weeklyPlan";
import type { WeeklyActivityDetail, WeeklyActivityKind } from "../data/workspaceRepository";
import { buildWeeklyReviewMarkdown, weeklyReviewTrendPoints, type WeeklyTrendMetric } from "../domain/weeklyReviewTrends";
import "./review-workspace.css";

const reviewFormatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
const reviewTabs = [
  { id: "summary", label: t("Tydzień"), icon: CalendarCheck },
  { id: "plan", label: "Plan", icon: CalendarDays },
  { id: "history", label: t("Historia"), icon: RefreshCw }
] as const;
type ReviewTab = typeof reviewTabs[number]["id"];
type PlanningPeriod = "current" | "next";

const activityMetrics = {
  actions: { label: t("Ukończone działania"), icon: CheckCircle2 },
  knowledge: { label: t("Dodana wiedza"), icon: BookMarked },
  progress: { label: t("Aktualizacje postępu"), icon: ListChecks }
} satisfies Record<WeeklyActivityKind, { label: string; icon: typeof CheckCircle2 }>;
const activityKinds = Object.keys(activityMetrics) as WeeklyActivityKind[];
const suggestionCategories: Partial<Record<string, string>> = {
  blocked: t("Blokady"),
  overdue: t("Zaległe działania"),
  inbox: t("Skrzynka")
};

interface WeeklyReviewNoteDraft { note: string; pendingRevisionId?: string }

export function ReviewPage() {
  const desktop = useDesktopLayout();
  const { state, mode, setNextAction, completeReview, updateAction, setActionStatus, createAction } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const reviewsPage = useWorkspaceInfinitePage<ReviewRecord>("reviews", 100);
  const now = useWorkspaceClock();
  const weekly = useMemo(() => deriveWeeklyReview(state, now, mode), [state, mode, now]);
  const planRead = useCurrentWeekPlan(now);
  const currentPlan = planRead.plan;
  const draft = usePersistentDraft<WeeklyReviewNoteDraft>("weekly-review-note", { note: "" }, 450, { targetId: weekly.startDate, migrateFrom: { kind: "weekly-review-note" } });
  const today = localDateForTimeZone(now, state.workspaceTimezone);
  const currentWeek = currentWorkspaceWeek(now, state.workspaceTimezone);
  const nextWeek = nextWorkspaceWeek(now, state.workspaceTimezone);
  const searchParams = new URLSearchParams(location.search);
  const requestedTab = searchParams.get("tab");
  const planningPeriod: PlanningPeriod = searchParams.get("week") === "current" ? "current" : "next";
  const activeTab = reviewTabs.find((tab) => tab.id === requestedTab)?.id ?? "summary";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [activityKind, setActivityKind] = useState<WeeklyActivityKind | null>(null);
  const closeHeadingRef = useRef<HTMLHeadingElement>(null);
  const [activityProjectFilter, setActivityProjectFilter] = useState("");
  const [activityGoalFilter, setActivityGoalFilter] = useState("");
  const historyReviewId = searchParams.get("review");
  const [trendWeeks, setTrendWeeks] = useState<4 | 8 | 12>(4);
  const [trendMetric, setTrendMetric] = useState<WeeklyTrendMetric>("completedActions");
  const [exportIncludePlan, setExportIncludePlan] = useState(true);
  const [exportIncludeDecision, setExportIncludeDecision] = useState(false);
  const latestThisWeek = state.reviews
    .filter((review) => review.type === "weekly" && (review.periodStart ? review.periodStart === weekly.startDate : new Date(review.completedAt) >= weekly.start && new Date(review.completedAt) < weekly.end))
    .sort((left, right) => right.completedAt.localeCompare(left.completedAt) || (right.revision ?? 0) - (left.revision ?? 0))[0];
  const completedThisWeek = Boolean(latestThisWeek);
  const planDraft = usePersistentDraft<WeeklyPlanDraft>(`weekly-plan-${nextWeek.startDate}`, { selectedGoalIds: selectedReviewGoalIds(latestThisWeek?.answers ?? {}), includeStandalone: false, changes: {} });
  const currentPlanDraft = usePersistentDraft<WeeklyPlanDraft>("current-week-plan-dates", { selectedGoalIds: [], includeStandalone: false, changes: {} }, 450, { targetId: `${state.workspaceTimezone}/${currentWeek.startDate}` });
  const activeGoalCount = state.goals.filter((goal) => goal.status === "active" && goal.visibility === "active").length;
  const blockedCount = blockedActions(state).length;
  const inboxCount = state.inbox.filter((item) => item.status === "unprocessed").length;
  const pagedReviews = reviewsPage.data?.items ?? [];
  const reviewMap = new Map(pagedReviews.map((review) => [review.id, review]));
  for (const review of state.reviews) {
    const paged = reviewMap.get(review.id);
    reviewMap.set(review.id, review.snapshot && !paged?.snapshot ? review : paged ?? review);
  }
  const reviewHistory = [...reviewMap.values()]
    .filter((review) => review.type === "weekly")
    .sort((left, right) => right.completedAt.localeCompare(left.completedAt));
  const historyWeeks = [...reviewHistory.reduce((groups, review) => {
    const key = review.periodStart && review.periodEndExclusive
      ? `${review.periodStart}/${review.periodEndExclusive}/${review.workspaceTimezone ?? ""}`
      : `legacy:${review.id}`;
    const records = groups.get(key) ?? [];
    records.push(review);
    groups.set(key, records);
    return groups;
  }, new Map<string, ReviewRecord[]>())].map(([key, records]) => ({
    key,
    records: records.sort((left, right) => (right.revision ?? 1) - (left.revision ?? 1) || right.completedAt.localeCompare(left.completedAt)),
    label: records[0]?.periodStart && records[0]?.periodEndExclusive
      ? t("Tydzień {0} · {1}", formatWorkspaceDateRange(records[0].periodStart, records[0].periodEndExclusive), records[0].workspaceTimezone ?? t("strefa nie zapisana"))
      : t("Starszy zapis · {0}", reviewFormatter.format(new Date(records[0]!.completedAt)))
  })).sort((left, right) => (right.records[0]?.completedAt ?? "").localeCompare(left.records[0]?.completedAt ?? ""));
  const selectedHistoryWeek = historyReviewId === null ? historyWeeks[0]
    : historyWeeks.find((week) => week.records.some((review) => review.id === historyReviewId));
  const selectedHistoryReview = historyReviewId === null ? selectedHistoryWeek?.records[0]
    : selectedHistoryWeek?.records.find((review) => review.id === historyReviewId);
  const missingRevision = activeTab === "history" && historyReviewId !== null && !selectedHistoryReview;
  const { fetchNextPage, isFetching, hasNextPage, isError } = reviewsPage;
  const loadedPages = reviewsPage.data?.pages.length;
  useEffect(() => {
    if (missingRevision && hasNextPage && !isFetching && !isError) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [missingRevision, hasNextPage, isFetching, isError, fetchNextPage, loadedPages]);
  const historyTrend = weeklyReviewTrendPoints(reviewHistory, trendWeeks, state.workspaceTimezone);
  const planForThisWeek = currentPlan;
  const executionPage = useWorkspaceInfinitePage<WeeklyActivityDetail>("weekly-activity", 100, {
    activityKind: planForThisWeek ? "actions" : undefined,
    periodStart: weekly.startDate,
    periodEndExclusive: weekly.endDate,
    periodTimeZone: state.workspaceTimezone
  });
  const activityPage = useWorkspaceInfinitePage<WeeklyActivityDetail>("weekly-activity", 100, {
    activityKind: activityKind ?? undefined,
    periodStart: weekly.startDate,
    periodEndExclusive: weekly.endDate,
    periodTimeZone: state.workspaceTimezone,
    activityProjectId: activityKind ? activityProjectFilter || undefined : undefined,
    activityGoalId: activityKind ? activityGoalFilter || undefined : undefined
  });
  const executionItems = executionPage.data?.items ?? [];
  const executionListComplete = executionPage.isSuccess && !executionPage.hasNextPage;
  const activityItems = activityPage.data?.items ?? [];
  const completedIds = new Set(executionItems.filter((item) => item.kind === "actions").map((item) => item.id));
  const plannedActions = planForThisWeek?.snapshot?.plan.actions ?? [];
  const plannedGoals = planForThisWeek?.snapshot?.plan.selectedGoals ?? [];
  const plannedCompleted = plannedActions.filter((action) => completedIds.has(action.id)).length;
  const unfinishedActions = plannedActions.filter((action) => !completedIds.has(action.id));
  const additionalCompleted = Math.max(0, (executionPage.data?.totalCount ?? 0) - plannedCompleted);
  const weekLabel = formatWorkspaceDateRange(weekly.startDate, weekly.endDate);
  const nextWeekLabel = formatWorkspaceDateRange(nextWeek.startDate, nextWeek.endDateExclusive);
  const activityCounts = { actions: weekly.completedActions, knowledge: weekly.knowledgeAdded, progress: weekly.progressUpdates };
  const ideas = weekly.suggestions.find(suggestion => suggestion.id === "someday")?.items;
  const [primarySuggestion, ...remaining] = weekly.suggestions.filter(suggestion => suggestion.id !== "continue" && suggestion.id !== "someday");
  const groups = weekly.suggestions.find(suggestion => suggestion.id === "next-actions");
  const otherSuggestions = remaining.filter(suggestion => suggestion !== groups);
  const primaryAction = primarySuggestion?.primaryAction;
  const returnTo = locationAddress(location);
  const returnLabel = t("Podsumowanie tygodnia");
  const [restoreId] = useState(() => readNavigationRestore(returnTo)?.sourceCardId
    ?? (location.state as Partial<NavigationRestoreState> | null)?.navigationRestore?.sourceCardId);
  const [expanded, setExpanded] = useState(Boolean(restoreId?.startsWith("goal-")));
  const restoreKnowledge = Boolean(restoreId?.startsWith("knowledge-"));
  useNavigationRestoration(activeTab === "summary" && !restoreKnowledge);
  const items = groups?.items ?? [];
  const decisions = useKeyedMutation();
  const [decisionId, setDecisionId] = useState<string>();
  const focusAfterDecision = (index: number) => requestAnimationFrame(() => {
    const links = document.querySelectorAll<HTMLElement>("#weekly-review-panel-summary:not([hidden]) .weekly-group-link");
    const target = links[index] ?? links[links.length - 1] ?? document.querySelector<HTMLElement>("#weekly-attention-title");
    target?.focus();
  });
  const groupLinks = items.map((item, index) => {
    const goal = state.goals.find(candidate => candidate.id === item.id);
    const choosing = item.id === decisionId;
    const actions = choosing ? state.actions.filter(action => action.goalId === item.id && isVisibleWorkspaceAction(state, action) && isOpenAction(action)) : [];
    const key = "weekly-next:" + item.id;
    const choose = (actionId: string) => decisions.run(key, async () => {
      await setNextAction(item.id, actionId, true);
      focusAfterDecision(index);
    });
    const cardId = navigationCardId("goal", item.id);
    return <div key={item.id} className="weekly-decision"><NavigationLink className="weekly-overview-row weekly-group-link" to={item.to}
      returnTo={returnTo} returnLabel={returnLabel} breadcrumbs={[{ label: returnLabel, to: returnTo }]}
      sourceCardId={cardId} data-navigation-card-id={cardId}>
      <span><strong>{item.title}</strong><small className="sr-only">{item.label}</small></span>
      <ChevronRight aria-hidden="true" />
    </NavigationLink>
    {activeTab === "summary" && (items.length === 1 || expanded) && <>
      <Button variant="ghost" aria-expanded={choosing} aria-label={t("Wybierz krok dla grupy {0}", item.title)}
        onClick={() => setDecisionId(choosing ? undefined : item.id)}>{item.label}{choosing ? <ChevronDown /> : <ChevronRight />}</Button>
      {choosing && <div>
      {goal && !actions.length && <InlineGoalAction goal={goal} onWeeklyCreated={() => focusAfterDecision(index)} />}
      {actions.map(action => <div key={action.id} className="weekly-decision-action">
        <NavigationLink to={"/actions/" + encodeURIComponent(action.id)} returnTo={returnTo} returnLabel={returnLabel}
          breadcrumbs={[{ label: returnLabel, to: returnTo }]} sourceCardId={cardId}>
          {action.title}{action.status === "blocked" && <small>{t("Zablokowane")} · {action.blocker}</small>}
        </NavigationLink>
        {["ready", "in_progress"].includes(action.status) && <Button disabled={decisions.isBusy(key)}
          onClick={() => void choose(action.id)}>{t("Ustaw jako następne")}</Button>}
      </div>)}
      </div>}
    </>}
    {activeTab === "summary" && decisions.error(key) && <p role="alert" className="inline-mutation-error">{decisions.error(key)} <Button onClick={() => void decisions.retry(key)?.()}>{t("Spróbuj ponownie")}</Button></p>}
    </div>;
  });
  const hasPendingPlanChanges = Object.keys(planDraft.value.changes).length > 0;
  const selectedGoals = planDraft.value.selectedGoalIds
    .filter((id) => state.goals.some((goal) => goal.id === id && goal.status === "active" && goal.visibility === "active"))
    .slice(0, 3)
    .map((id) => state.goals.find((goal) => goal.id === id))
    .filter((goal): goal is (typeof state.goals)[number] => Boolean(goal));

  const tabHref = (tab: ReviewTab, period?: PlanningPeriod, reviewId?: string) => {
    const params = new URLSearchParams(location.search);
    params.set("tab", tab);
    if (period === "current") params.set("week", period);
    if (period === "next") params.delete("week");
    if (tab === "history" && reviewId) params.set("review", reviewId); else params.delete("review");
    return `${location.pathname}?${params.toString()}${location.hash}`;
  };
  const updateTab = (tab: ReviewTab) => {
    navigate(tabHref(tab), { state: location.state });
  };
  const selectHistoryReview = (id: string) => navigate(tabHref("history", undefined, id), { replace: true, state: location.state });

  const toggleActivityDetail = (kind: WeeklyActivityKind) => {
    setActivityProjectFilter("");
    setActivityGoalFilter("");
    setActivityKind((current) => current === kind ? null : kind);
  };

  const activityRoute = (item: WeeklyActivityDetail) => item.kind === "actions"
    ? `/actions/${item.id}`
    : item.kind === "knowledge"
      ? `/knowledge/${item.id}`
      : item.goalId ? `/goals/${item.goalId}` : "/goals";

  const downloadWeeklyReview = (review: ReviewRecord) => {
    if (!review.snapshot) return;
    const contents = buildWeeklyReviewMarkdown(review, { includeDecision: exportIncludeDecision, includePlan: exportIncludePlan });
    const blobUrl = URL.createObjectURL(new Blob([contents], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = `podsumowanie-tygodnia-${review.periodStart ?? review.snapshot.period.startDate}-r${review.revision ?? 1}.md`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 0);
  };

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const nextIndex = horizontalTabIndex(event.key, currentIndex, reviewTabs.length);
    if (nextIndex === undefined) return;
    event.preventDefault();
    const nextTab = reviewTabs[nextIndex]!;
    updateTab(nextTab.id);
    document.getElementById(`weekly-review-tab-${nextTab.id}`)?.focus({ preventScroll: true });
  };

  const complete = async () => {
    if (saving || !weekly.metricsAvailable || hasPendingPlanChanges) return;
    setError("");
    const note = draft.value.note.trim();
    const summary = note ? t("{0}\n\nDecyzja na kolejny tydzień: {1}", weekly.generatedSummary, note) : weekly.generatedSummary;
    const selectedGoalIds = selectedGoals.map((goal) => goal.id);
    const planActions = weeklyPlanActions(state, selectedGoalIds, planDraft.value.includeStandalone, nextWeek.dates);
    const snapshot: WeeklyReviewSnapshot = {
      version: 1,
      period: { startDate: weekly.startDate, endDateExclusive: weekly.endDate, timeZone: state.workspaceTimezone },
      metrics: { completedActions: weekly.completedActions, knowledgeAdded: weekly.knowledgeAdded, progressUpdates: weekly.progressUpdates },
      summary,
      note,
      plan: {
        startDate: nextWeek.startDate,
        endDateExclusive: nextWeek.endDateExclusive,
        selectedGoals: selectedGoals.map((goal) => ({
          id: goal.id,
          title: goal.title,
          outcome: goal.outcome,
          criteria: state.goalCriteria.filter((criterion) => criterion.goalId === goal.id).map((criterion) => ({ id: criterion.id, title: criterion.title, completed: criterion.completed }))
        })),
        includeStandalone: planDraft.value.includeStandalone,
        actions: planActions.map((action) => ({ id: action.id, title: action.title, goalId: action.goalId, scheduledFor: action.scheduledFor, status: action.status, version: action.version }))
      }
    };
    const pendingRevisionId = draft.value.pendingRevisionId ?? crypto.randomUUID();
    if (!draft.value.pendingRevisionId) draft.setValue({ ...draft.value, pendingRevisionId });
    if (!draft.flush()) {
      setError(t("Nie udało się przygotować zapisu na tym urządzeniu. Spróbuj ponownie."));
      return;
    }
    setSaving(true);
    const saved = await completeReview(summary, "weekly", {
      completedActions: String(weekly.completedActions),
      knowledgeAdded: String(weekly.knowledgeAdded),
      progressUpdates: String(weekly.progressUpdates),
      selectedGoalIds
    }, 3, pendingRevisionId, {
      periodStart: weekly.startDate,
      periodEndExclusive: weekly.endDate,
      workspaceTimezone: state.workspaceTimezone,
      snapshot
    }).catch(() => false);
    if (saved) draft.clear({ note: "" });
    else setError(t("Nie udało się zapisać podsumowania. Twoja notatka pozostała zachowana."));
    setSaving(false);
  };

  return (
    <AppShell navigationReady={!restoreKnowledge} addAction={{ label: t("Dodaj"), ariaLabel: t("Dodaj") }}>
      <PageHeading mobileTitle={t("Podsumowanie")} title={t("Podsumowanie tygodnia")} />
      <div className="weekly-review-workspace">
        {!desktop ? <div className="weekly-review-tablist" role="tablist" aria-label={t("Widoki podsumowania tygodnia")}>
          {reviewTabs.map((tab, index) => {
            const Icon = tab.icon;
            return <button
              key={tab.id}
              id={`weekly-review-tab-${tab.id}`}
              className="weekly-review-tab"
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`weekly-review-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => updateTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            ><Icon /><span>{tab.label}</span></button>;
          })}
        </div> : null}

        <div className="weekly-review-tabpanels">
          {activeTab !== "summary" && <CurrentWeekPlanNotice read={planRead} />}
          <div id="weekly-review-panel-summary" className="weekly-review-tabpanel weekly-overview" role={desktop ? undefined : "tabpanel"} aria-labelledby={desktop ? undefined : "weekly-review-tab-summary"} hidden={activeTab !== "summary"} tabIndex={desktop ? undefined : 0}>
            <header className="weekly-overview-heading">
              <h2>{t("Ten tydzień w skrócie")}</h2>
              <p>{weekLabel}</p>
              <span className="weekly-overview-status" aria-live="polite">
                {latestThisWeek ? <Badge tone="success"><Check aria-hidden="true" />{t("Zapisano · rew.")}{" "}{latestThisWeek.revision ?? 1}</Badge> : <Badge tone="neutral">{t("Do zapisania")}</Badge>}
              </span>
              <Button className="weekly-overview-jump" variant="ghost" onClick={() => closeHeadingRef.current?.focus()}>
                {t("Przejdź do zamknięcia tygodnia")}<ArrowDown aria-hidden="true" />
              </Button>
            </header>
            <div className="weekly-overview-layout">
              <Panel className="weekly-overview-results">
                <WeeklyMetricsNotice available={weekly.metricsAvailable} />
                {weekly.metricsAvailable && activityKinds.every(kind => activityCounts[kind] === 0)
                  ? <p className="muted-copy">{t("W tym tygodniu nie ukończono działań ani nie dodano wiedzy lub postępów.")}</p>
                  : <div className="weekly-overview-metrics" role="group" aria-label={t("Wyniki tego tygodnia")}>
                  {activityKinds.map((kind) => {
                    const { label, icon: Icon } = activityMetrics[kind];
                    const count = activityCounts[kind];
                    return <button
                      key={kind}
                      id={`weekly-metric-${kind}`}
                      className="weekly-overview-metric"
                      type="button"
                      aria-label={`${label}: ${weekly.metricsAvailable ? count : t("brak aktualnych danych")}`}
                      aria-controls="weekly-activity-panel"
                      aria-expanded={activityKind === kind}
                      onClick={() => toggleActivityDetail(kind)}
                    >
                      <span className="weekly-overview-metric-value"><Icon aria-hidden="true" /><strong>{weekly.metricsAvailable ? count : "—"}</strong></span>
                      <span>{label}</span>
                      <ChevronDown className="weekly-metric-chevron" aria-hidden="true" />
                    </button>;
                  })}
                </div>}
                <div id="weekly-activity-panel" hidden={!activityKind}>
                  {activityKind ? <section className="weekly-activity-detail" aria-labelledby="weekly-activity-title">
                    <div className="weekly-activity-detail-heading">
                      <h3 id="weekly-activity-title">{activityMetrics[activityKind].label}</h3>
                      <Button variant="ghost" onClick={() => {
                        document.getElementById(`weekly-metric-${activityKind}`)?.focus();
                        setActivityKind(null);
                      }}>{t("Zamknij")}</Button>
                    </div>
                    <div className="weekly-activity-filters">
                      <label>{t("Projekt")}
                        <select aria-label={t("Filtruj szczegóły po Projekcie")} value={activityProjectFilter} onChange={(event) => setActivityProjectFilter(event.target.value)}>
                          <option value="">{t("Wszystkie Projekty")}</option>
                          {state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                        </select>
                      </label>
                      <label>{t("Grupa działań")}
                        <select aria-label={t("Filtruj szczegóły po grupie")} value={activityGoalFilter} onChange={(event) => setActivityGoalFilter(event.target.value)}>
                          <option value="">{t("Wszystkie grupy")}</option>
                          {state.goals.filter((goal) => goal.visibility === "active").map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
                        </select>
                      </label>
                    </div>
                    {activityPage.isPending && <p className="muted-copy" role="status">{t("Wczytuję szczegóły tego tygodnia…")}</p>}
                    {activityPage.isError && <p className="inline-mutation-error" role="alert">
                      {t("Nie udało się pobrać szczegółów.")}{" "}<Button variant="ghost" onClick={() => void activityPage.refetch()}>{t("Spróbuj ponownie")}</Button>
                    </p>}
                    {activityPage.isSuccess && activityItems.length === 0 && <p className="muted-copy">{t("Brak pasujących wpisów w tym okresie.")}</p>}
                    {activityItems.length > 0 && <ul className="weekly-activity-list">
                      {activityItems.map((item) => <li key={item.id}>
                        <Link to={activityRoute(item)}>
                          <span><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span>
                          <time dateTime={item.occurredAt}>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: state.workspaceTimezone }).format(new Date(item.occurredAt))}</time>
                        </Link>
                      </li>)}
                    </ul>}
                    {activityPage.data ? <p className="weekly-activity-count">{t("Wyświetlono")}{" "}{activityItems.length} {t("z")}{" "}{activityPage.data.totalCount ?? activityItems.length} {t("wpisów.")}</p> : null}
                    {activityPage.hasNextPage ? <Button loading={activityPage.isFetchingNextPage} onClick={() => void activityPage.fetchNextPage()}>{t("Pokaż kolejne")}</Button> : null}
                  </section> : null}
                </div>
                <section className="weekly-overview-section" aria-labelledby="weekly-attention-title">
                  <h3 id="weekly-attention-title" tabIndex={-1}
                    data-navigation-card-id={restoreKnowledge || items.some(item => navigationCardId("goal", item.id) === restoreId) ? undefined : restoreId}>{t("Wymaga decyzji")}</h3>
                  {primarySuggestion && primarySuggestion !== groups && <Link className="weekly-overview-row weekly-overview-primary" to={primaryAction?.to ?? primarySuggestion.to}>
                    <Lightbulb aria-hidden="true" />
                    <span><strong>{primaryAction?.title ?? primarySuggestion.title}</strong><small>{primaryAction?.reason?.trim() || primarySuggestion.detail}</small></span>
                    <ChevronRight aria-hidden="true" />
                  </Link>}
                  {!primarySuggestion && <p className="muted-copy">{t("Brak spraw wymagających decyzji.")}</p>}
                  {items.length === 1 && groupLinks[0]}
                  {items.length > 1 && <div className="weekly-groups" onKeyDown={event => {
                    if (event.key === "Escape" && expanded) {
                      setExpanded(false);
                      event.currentTarget.querySelector("button")?.focus();
                    }
                  }}>
                    <Button type="button" variant="ghost" className="weekly-overview-row weekly-overview-primary"
                      aria-expanded={expanded} aria-controls="weekly-groups" onClick={() => setExpanded(!expanded)}>
                      <Lightbulb aria-hidden="true" /><strong>{groups?.title}</strong>
                      {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
                    </Button>
                    <ul id="weekly-groups" hidden={!expanded}>{groupLinks.map(link => <li key={link.key}>{link}</li>)}</ul>
                  </div>}
                  {otherSuggestions.length > 0 && <details className="weekly-overview-details">
                    <summary>{t("Pozostałe sprawy")}<ChevronDown aria-hidden="true" /></summary>
                    <div className="weekly-overview-categories">
                      {otherSuggestions.map((suggestion) => <div className="weekly-overview-category" key={suggestion.id}>
                        <Link className="weekly-overview-row" to={suggestion.to}>
                          <span><strong>{suggestionCategories[suggestion.id] ?? suggestion.title}</strong><small>{suggestion.detail}</small></span>
                          {suggestion.count !== undefined && <span className="weekly-overview-category-count">{suggestion.count}</span>}
                          <ChevronRight aria-hidden="true" />
                        </Link>
                      </div>)}
                    </div>
                  </details>}
                </section>
                {activeTab === "summary" && ideas?.length ? <section className="weekly-overview-section">
                  <h3>{t("Kiedyś / Może")}</h3>
                  {ideas.map(idea => <Link className="weekly-overview-row" key={idea.id} to={idea.to}><Lightbulb aria-hidden="true"/><span>{idea.title}</span><ChevronRight aria-hidden="true"/></Link>)}
                </section> : null}
                {activeTab === "summary" && <WeeklyKnowledge today={today} returnTo={returnTo} restore={restoreKnowledge} />}
                <section className="weekly-overview-section" aria-labelledby="weekly-execution-title">
                  <h3 id="weekly-execution-title">{t("Realizacja planu")}</h3>
                  <CurrentWeekPlanNotice read={planRead} />
                  {!planForThisWeek ? !planRead.pending && !planRead.error && <div className="weekly-overview-plan-empty">
                    <p className="muted-copy">{t("Brak planu na ten tydzień.")}</p>
                    <Link className="weekly-overview-text-link" to={tabHref("plan", "current")}>{t("Otwórz plan tego tygodnia")}<ChevronRight aria-hidden="true" /></Link>
                  </div> : executionPage.isPending ? <p className="muted-copy" role="status">{t("Wczytuję wykonanie zapisanego Planu…")}</p>
                    : executionPage.isError ? <p className="muted-copy" role="alert">
                      {t("Nie udało się pobrać wykonania Planu.")}{" "}<Button variant="ghost" onClick={() => void executionPage.refetch()}>{t("Spróbuj ponownie")}</Button>
                    </p> : !executionListComplete ? <>
                      <p className="muted-copy">{t("Do dokładnego porównania potrzebuję wczytać wszystkie ukończone Działania.")}</p>
                      <Button variant="secondary" loading={executionPage.isFetchingNextPage} onClick={() => void executionPage.fetchNextPage()}>{t("Wczytaj dalsze Działania")}</Button>
                    </> : plannedActions.length ? <>
                    <p className="weekly-overview-comparison">
                      <span><strong>{plannedCompleted} {t("z")}{" "}{plannedActions.length}</strong> {t("zaplanowanych działań ukończono")}</span>
                      <span><strong>{additionalCompleted}</strong> {t("ukończono poza planem")}</span>
                    </p>
                    {unfinishedActions.length > 0 && <details className="weekly-overview-details weekly-unfinished-plan">
                      <summary>{t("Nierozstrzygnięte kroki (")}{unfinishedActions.length})<ChevronDown aria-hidden="true" /></summary>
                      <ul>
                        {unfinishedActions.map((planned) => {
                          const current = state.actions.find((action) => action.id === planned.id);
                          const dateChanged = current && (current.scheduledFor ?? null) !== (planned.scheduledFor ?? null);
                          const status = current?.status === "cancelled" ? t("anulowano") : current?.status === "skipped" ? t("pominięto") : current?.status === "blocked" ? t("zablokowane") : dateChanged ? current.scheduledFor ? t("termin zmieniono na {0}", current.scheduledFor) : t("usunięto termin") : t("nieukończone");
                          return <li key={planned.id}>{current ? <Link to={`/actions/${planned.id}`}>{planned.title}</Link> : planned.title}<span>{status}</span></li>;
                        })}
                      </ul>
                    </details>}
                  </> : <p className="muted-copy">{t("Plan nie zawierał działań. Poza planem ukończono")}{" "}<strong>{additionalCompleted}</strong>.</p>}
                  {plannedGoals.length > 0 && <details className="weekly-overview-details">
                    <summary>{t("Grupy działań z planu (")}{plannedGoals.length})<ChevronDown aria-hidden="true" /></summary>
                    <div className="weekly-overview-goals">
                      {plannedGoals.map((savedGoal) => {
                        const currentGoal = state.goals.find((goal) => goal.id === savedGoal.id);
                        const criteria = state.goalCriteria.filter((criterion) => criterion.goalId === savedGoal.id);
                        const savedCriteria = savedGoal.criteria;
                        const completedForGoal = executionItems.filter((item) => item.goalId === savedGoal.id).length;
                        const changedCriteria = savedCriteria?.filter((before) => criteria.some((now) => now.id === before.id && now.completed !== before.completed)).length ?? 0;
                        const addedCriteria = savedCriteria ? criteria.filter((now) => !savedCriteria.some((before) => before.id === now.id)).length : 0;
                        return <article className="weekly-goal-result" key={savedGoal.id}>
                          {currentGoal ? <Link to={`/goals/${savedGoal.id}`}><strong>{savedGoal.title}</strong><span>{currentGoal.outcome || savedGoal.outcome || t("Grupa działań bez opisanego rezultatu")}</span></Link> : <><strong>{savedGoal.title}</strong><span>{t("Grupa działań niedostępna w bieżącej przestrzeni.")}</span></>}
                          <p>{executionListComplete ? t("{0} {1} w tym tygodniu", completedForGoal, pluralForm(completedForGoal, t("ukończone działanie"), t("ukończone działania"), t("ukończonych działań"))) : t("Liczba ukończonych działań pojawi się po wczytaniu wyników.")}</p>
                          <details className="weekly-overview-details"><summary>{t("Kryteria · stan bieżący")}<ChevronDown aria-hidden="true" /></summary>{savedCriteria === undefined ? <p>{t("Brak historycznego zapisu kryteriów.")}</p> : !criteria.length && !savedCriteria.length ? <p>{t("Nie zdefiniowano kryteriów.")}</p> : <><p>{changedCriteria} {t("zmienionych ·")}{" "}{addedCriteria} {t("dodanych od zapisu Planu.")}</p><ul>{criteria.map((criterion) => <li key={criterion.id}>{criterion.completed ? "✓" : "○"} {criterion.title}{savedCriteria.find((before) => before.id === criterion.id)?.completed !== undefined && savedCriteria.find((before) => before.id === criterion.id)?.completed !== criterion.completed ? t(" · zmieniono") : ""}</li>)}</ul>{savedCriteria.filter((before) => !criteria.some((now) => now.id === before.id)).map((criterion) => <p key={criterion.id}>{t("Usunięto kryterium:")}{" "}{criterion.title}</p>)}</>}</details>
                        </article>;
                      })}
                    </div>
                  </details>}
                </section>
              </Panel>

              <div className="weekly-overview-side">
              <Panel className="weekly-overview-close" aria-labelledby="weekly-review-close-title">
                <h3 id="weekly-review-close-title" ref={closeHeadingRef} tabIndex={-1}>{t("Zamknięcie tygodnia")}</h3>
                <div className="weekly-overview-note">
                  <label className="field-label" htmlFor="review-note">{t("Najważniejsza decyzja")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label>
                  <textarea id="review-note" rows={2} disabled={saving} placeholder={t("Np. W poniedziałek odblokuję budżet.")} value={draft.value.note} onChange={(event) => draft.setValue({ ...draft.value, note: event.target.value })} />
                  {draft.status !== "idle" || draft.dirty ? <div className="weekly-overview-draft">
                    <DraftStatus status={draft.status} errorMessage={draft.errorMessage} restored={draft.restored} compact />
                    {draft.dirty && <Button variant="ghost" disabled={saving} onClick={draft.discard}>{t("Wyczyść")}</Button>}
                  </div> : null}
                </div>
                <details className="weekly-overview-details weekly-overview-preview">
                  <summary>{t("Podgląd zapisu")}<ChevronDown aria-hidden="true" /></summary>
                  <dl>
                    <div><dt>{t("Tydzień")}</dt><dd>{weekLabel}</dd></div>
                    <div><dt>{t("Podsumowanie systemowe")}</dt><dd>{weekly.metricsAvailable ? weekly.generatedSummary : t("Brak aktualnych danych tygodnia.")}</dd></div>
                    <div><dt>{t("Grupy działań na kolejny tydzień")}</dt><dd>{selectedGoals.length ? selectedGoals.map((goal) => goal.title).join(", ") : t("Nie wybrano grup działań")}</dd></div>
                    <div><dt>{t("Twoja decyzja")}</dt><dd>{draft.value.note.trim() || t("Brak dodatkowej notatki")}</dd></div>
                  </dl>
                  <p className="muted-copy">{t("Treść analizy AI nie jest dopisywana do historii zamknięć.")}</p>
                </details>
                {hasPendingPlanChanges && <p className="muted-copy" role="status">{t("Aby zapisać podsumowanie, zapisz lub cofnij zmiany terminów w Planie.")}</p>}
                {error && <p className="auth-message error" role="alert">{error}</p>}
                <div className="weekly-overview-close-actions">
                  <Button variant="primary" loading={saving} disabled={!weekly.metricsAvailable || hasPendingPlanChanges} onClick={() => void complete()}>
                    <Check aria-hidden="true" />{completedThisWeek ? t("Zapisz nową rewizję") : t("Zapisz podsumowanie")}
                  </Button>
                  {!desktop && <Link className="button button-secondary" to={tabHref("plan", "next")}><CalendarDays aria-hidden="true" />{t("Zaplanuj kolejny tydzień")}</Link>}
                </div>
              </Panel>
              {desktop && <Panel className="weekly-overview-section" aria-labelledby="weekly-overview-next-plan">
                <h3 id="weekly-overview-next-plan">{t("Plan na kolejny tydzień")}</h3>
                <p className="muted-copy">{nextWeekLabel}</p>
                {selectedGoals.length ? <ul className="weekly-overview-priorities" aria-label={t("Priorytety planu")}>
                  {selectedGoals.map((goal) => <li key={goal.id}>{goal.title}</li>)}
                </ul> : <p className="muted-copy">{t("Nie wybrano priorytetów.")}</p>}
                <Link className="button button-secondary" to={tabHref("plan", "next")} aria-label={t("Edytuj plan na {0}", nextWeekLabel)}><CalendarDays aria-hidden="true" />{t("Edytuj plan")}</Link>
              </Panel>}
              </div>
              {desktop && <Panel className={`weekly-overview-section weekly-overview-history${reviewHistory.length ? "" : " is-empty"}`} aria-labelledby="weekly-overview-history-title">
                <h3 id="weekly-overview-history-title">{t("Historia tygodni")}</h3>
                {reviewHistory.length ? <ul>
                  {reviewHistory.slice(0, 3).map((review) => <li key={review.id}>
                    <Link state={location.state} to={tabHref("history", undefined, review.id)}>
                      {review.periodStart && review.periodEndExclusive ? t("{0} · rew. {1}", formatWorkspaceDateRange(review.periodStart, review.periodEndExclusive), review.revision ?? 1) : reviewFormatter.format(new Date(review.completedAt))}
                    </Link>
                  </li>)}
                </ul> : !reviewsPage.isError && <p className="muted-copy">{reviewsPage.isPending ? t("Ładowanie historii…") : t("Brak zapisanych podsumowań.")}</p>}
                {reviewHistory.length > 3 || reviewsPage.hasNextPage ? <Link className="weekly-overview-text-link" to={tabHref("history")}>{t("Pełna historia")}<ChevronRight aria-hidden="true" /></Link> : null}
                {reviewsPage.isError && <p className="inline-mutation-error" role="alert">{t("Nie udało się pobrać historii.")}{" "}<Button variant="ghost" onClick={() => void reviewsPage.refetch()}>{t("Spróbuj ponownie")}</Button></p>}
              </Panel>}
            </div>
            <details className="weekly-overview-details weekly-overview-state">
              <summary>{t("Stan przestrzeni na teraz")}<ChevronDown aria-hidden="true" /></summary>
              <div className="review-state-list"><p><strong>{activeGoalCount}</strong><span>{pluralForm(activeGoalCount, t("aktywna grupa"), t("aktywne grupy"), t("aktywnych grup"))}</span></p><p><strong>{blockedCount}</strong><span>{pluralForm(blockedCount, "blokada", "blokady", "blokad")}</span></p><p><strong>{inboxCount}</strong><span>{pluralForm(inboxCount, t("element w Skrzynce"), t("elementy w Skrzynce"), t("elementów w Skrzynce"))}</span></p></div>
            </details>
          </div>

          <div id="weekly-review-panel-plan" className="weekly-review-tabpanel" role={desktop ? undefined : "tabpanel"} aria-labelledby={desktop ? undefined : "weekly-review-tab-plan"} hidden={activeTab !== "plan"} tabIndex={desktop ? undefined : 0}>
            {desktop && <Link className="weekly-plan-text-link" to={tabHref("summary")}>{t("Wróć do podsumowania")}</Link>}
            <div className="weekly-plan-week-picker" role="group" aria-label={t("Tydzień planu")}>
              <button type="button" aria-pressed={planningPeriod === "current"} onClick={() => navigate(tabHref("plan", "current"), { state: location.state })}>{t("Ten tydzień")}</button>
              <button type="button" aria-pressed={planningPeriod === "next"} onClick={() => navigate(tabHref("plan", "next"), { state: location.state })}>{t("Następny")}</button>
            </div>
            <div hidden={planningPeriod !== "current"}>
              <WeeklyPlanPanel key={`${state.workspaceTimezone}/${currentWeek.startDate}`} state={state} week={currentWeek} period="current" plannedActionIds={plannedActions.map((action) => action.id)} today={today} value={currentPlanDraft.value} onChange={currentPlanDraft.setValue} updateAction={updateAction} setActionStatus={setActionStatus} createAction={createAction} />
            </div>
            <div hidden={planningPeriod !== "next"}>
              <WeeklyPlanPanel key={`${state.workspaceTimezone}/${nextWeek.startDate}`} state={state} week={nextWeek} today={today} value={planDraft.value} onChange={planDraft.setValue} updateAction={updateAction} setActionStatus={setActionStatus} createAction={createAction} />
            </div>
            {!desktop && <Link className="weekly-plan-text-link" to={tabHref("summary")}>
              {t("Wróć do podsumowania")}<ChevronRight aria-hidden="true" />
            </Link>}
          </div>

          <div id="weekly-review-panel-history" className="weekly-review-tabpanel weekly-history-grid" role={desktop ? undefined : "tabpanel"} aria-labelledby={desktop ? undefined : "weekly-review-tab-history"} hidden={activeTab !== "history"} tabIndex={desktop ? undefined : 0}>
            {desktop && <Link className="weekly-plan-text-link weekly-history-return" to={tabHref("summary")}>{t("Wróć do podsumowania")}</Link>}
            <Panel>
              <h2>{t("Historia tygodni")}</h2>
              {reviewsPage.isPending ? <p className="muted-copy">{t("Ładowanie historii…")}</p> : missingRevision ? <div className="review-history-empty">
                {!isError && <p role="status">{hasNextPage ? t("Wczytywanie wskazanej rewizji…") : t("Nie znaleziono wskazanej rewizji.")}</p>}
                <Link className="button button-secondary" to={tabHref("history")}>{t("Pokaż historię tygodni")}</Link>
              </div> : historyWeeks.length ? <>
                <div className="review-history-selectors">
                  <label>{t("Tydzień")}<select aria-label={t("Wybierz tydzień historii")} value={selectedHistoryWeek?.key ?? ""} onChange={(event) => {
                    const nextWeek = historyWeeks.find((candidate) => candidate.key === event.target.value);
                    if (nextWeek?.records[0]) selectHistoryReview(nextWeek.records[0].id);
                  }}>{historyWeeks.map((week) => <option key={week.key} value={week.key}>{week.label}</option>)}</select></label>
                  {selectedHistoryWeek ? <label>{t("Rewizja")}<select aria-label={t("Wybierz rewizję podsumowania")} value={selectedHistoryReview?.id ?? ""} onChange={(event) => selectHistoryReview(event.target.value)}>{selectedHistoryWeek.records.map((review) => <option key={review.id} value={review.id}>{t("Rewizja")}{" "}{review.revision ?? 1} · {reviewFormatter.format(new Date(review.completedAt))}</option>)}</select></label> : null}
                </div>
                {selectedHistoryReview ? <div className="review-history-item" aria-live="polite">
                  <strong>{selectedHistoryReview.periodStart && selectedHistoryReview.periodEndExclusive ? t("Tydzień {0} · {1} · rewizja {2}", formatWorkspaceDateRange(selectedHistoryReview.periodStart, selectedHistoryReview.periodEndExclusive), selectedHistoryReview.workspaceTimezone ?? t("strefa nie zapisana"), selectedHistoryReview.revision ?? 1) : t("Okres historyczny nie zapisany")}</strong>
                  <small>{t("Zapisano")}{" "}{reviewFormatter.format(new Date(selectedHistoryReview.completedAt))}</small>
                  <p>{selectedHistoryReview.summary || t("Bez dodatkowej decyzji.")}</p>
                  {selectedHistoryReview.snapshot ? <>
                    <div className="review-history-snapshot"><strong>{t("Stan zapisany w tej rewizji")}</strong><span>{selectedHistoryReview.snapshot.metrics.completedActions} {t("ukończonych Działań ·")}{" "}{selectedHistoryReview.snapshot.metrics.knowledgeAdded} {t("elementów Wiedzy ·")}{" "}{selectedHistoryReview.snapshot.metrics.progressUpdates} {t("aktualizacji postępu")}</span></div>
                    {selectedHistoryReview.snapshot.note ? <p><strong>{t("Decyzja:")}</strong> {selectedHistoryReview.snapshot.note}</p> : null}
                    {selectedHistoryReview.snapshot.plan.selectedGoals.length ? <small>{t("Kierunek:")}{" "}{selectedHistoryReview.snapshot.plan.selectedGoals.map((goal) => goal.title).join(", ")}</small> : null}
                    {selectedHistoryReview.snapshot.plan.actions.length ? <details className="review-history-plan"><summary>{t("Zapisany Plan (")}{selectedHistoryReview.snapshot.plan.actions.length})</summary><ul>{selectedHistoryReview.snapshot.plan.actions.map((action) => <li key={action.id}>{action.title}{action.scheduledFor ? ` · ${action.scheduledFor}` : t(" · bez terminu")}</li>)}</ul></details> : <p className="muted-copy">{t("Ta rewizja nie zawiera kroków Planu.")}</p>}
                    <details className="review-export-options"><summary>{t("Eksportuj tę rewizję do Markdown")}</summary>
                      <label><input type="checkbox" checked={exportIncludePlan} onChange={(event) => setExportIncludePlan(event.target.checked)} />{t("Dołącz zapisany Plan")}</label>
                      <label><input type="checkbox" checked={exportIncludeDecision} onChange={(event) => setExportIncludeDecision(event.target.checked)} />{t("Dołącz prywatną decyzję")}</label>
                      <p>{t("Analiza AI nie jest częścią migawki i nie trafi do tego eksportu.")}</p>
                      <Button variant="secondary" onClick={() => downloadWeeklyReview(selectedHistoryReview)}>{t("Pobierz Markdown")}</Button>
                    </details>
                  </> : <p className="muted-copy">{t("Starszy format zapisu nie zawiera migawki. Zachowano tylko dostępną treść podsumowania.")}</p>}
                </div> : null}
                <section className="weekly-review-trends" aria-labelledby="weekly-review-trends-title">
                  <div className="weekly-review-trends-heading"><div><span className="section-kicker">{t("Tylko zapisane migawki")}</span><h3 id="weekly-review-trends-title">{t("Trendy tygodniowe")}</h3></div></div>
                  <div className="weekly-review-trend-filters"><label>{t("Zakres")}<select aria-label={t("Zakres trendów tygodniowych")} value={trendWeeks} onChange={(event) => setTrendWeeks(Number(event.target.value) as 4 | 8 | 12)}><option value={4}>{t("4 tygodnie")}</option><option value={8}>{t("8 tygodni")}</option><option value={12}>{t("12 tygodni")}</option></select></label><label>{t("Metryka")}<select aria-label={t("Metryka trendu")} value={trendMetric} onChange={(event) => setTrendMetric(event.target.value as WeeklyTrendMetric)}><option value="completedActions">{t("Ukończone Działania")}</option><option value="knowledgeAdded">{t("Dodana Wiedza")}</option><option value="progressUpdates">{t("Aktualizacje postępu")}</option></select></label></div>
                  <div className="weekly-review-trend-chart" role="img" aria-label={t("Wykres: {0} na tydzień", trendMetric === "completedActions" ? t("ukończone Działania") : trendMetric === "knowledgeAdded" ? t("dodana Wiedza") : t("aktualizacje postępu"))}>
                    {historyTrend.map((point) => {
                      const value = point.metrics?.[trendMetric];
                      const max = Math.max(1, ...historyTrend.map((entry) => entry.metrics?.[trendMetric] ?? 0));
                      return <div className={`weekly-review-trend-row${point.missing ? " is-missing" : ""}${point.partial ? " is-partial" : ""}`} key={point.startDate}><span>{point.startDate.slice(5)}</span><span className="weekly-review-trend-track"><span style={{ width: value === undefined ? "0%" : `${Math.max(value ? 4 : 0, (value / max) * 100)}%` }} /></span><strong>{value ?? "—"}</strong></div>;
                    })}
                  </div>
                  <div className="weekly-review-trend-table-wrap"><table className="weekly-review-trend-table"><thead><tr><th scope="col">{t("Tydzień")}</th><th scope="col">{t("Działania")}</th><th scope="col">{t("Wiedza")}</th><th scope="col">{t("Postęp")}</th><th scope="col">{t("Stan")}</th></tr></thead><tbody>{historyTrend.map((point) => <tr key={point.startDate}><th scope="row">{formatWorkspaceDateRange(point.startDate, point.endDateExclusive)}</th><td>{point.metrics?.completedActions ?? "—"}</td><td>{point.metrics?.knowledgeAdded ?? "—"}</td><td>{point.metrics?.progressUpdates ?? "—"}</td><td>{point.differentTimeZone ? t("Inna strefa{0}", point.timeZone ? ` (${point.timeZone})` : "") : point.missing ? point.partial ? t("W toku · brak migawki") : t("Brak zapisu") : point.partial ? t("W toku · rewizja {0}", point.revision ?? 1) : t("Pełny · rewizja {0}", point.revision ?? 1)}</td></tr>)}</tbody></table></div>
                  {reviewsPage.hasNextPage ? <div className="weekly-review-trend-more"><p>{t("Wczytano pierwszą stronę zapisów. Użyj przycisku poniżej, aby uzupełnić starsze tygodnie.")}</p></div> : null}
                  <p className="muted-copy">{t("Brak zapisu i inna strefa są oznaczone oddzielnie. Liczniki opisują aktywność, nie wartość ani skuteczność pracy.")}</p>
                </section>
              </> : <div className="review-history-empty"><p className="muted-copy">{t("Pierwsze zapisane podsumowanie pojawi się tutaj.")}</p>{!desktop && <Link className="button button-secondary" to={tabHref("summary")}>{t("Wróć do tygodnia")}</Link>}</div>}
              {reviewsPage.isError ? <div className="inline-mutation-error" role="alert">{t("Nie udało się pobrać")}{" "}{reviewHistory.length ? t("dalszej historii") : t("historii tygodni")}. <Button variant="ghost" onClick={() => void (reviewsPage.isFetchNextPageError ? fetchNextPage() : reviewsPage.refetch())}>{t("Spróbuj ponownie")}</Button></div> : null}
              {reviewsPage.hasNextPage && !missingRevision ? <Button loading={reviewsPage.isFetchingNextPage} onClick={() => void reviewsPage.fetchNextPage()}>{reviewHistory.length ? t("Załaduj starsze zapisy") : t("Wczytaj wcześniejsze tygodnie")}</Button> : null}
            </Panel>
          </div>
        </div>

      </div>
    </AppShell>
  );
}
