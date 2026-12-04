import { language, t } from "../i18n/language";
import { RecentWorkTracker } from "../components/ReturnToWork";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Link, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { SearchX } from "lucide-react";
import { AppShell, PageHeading } from "../components/AppShell";
import { Button, EmptyState } from "../components/ui";
import { AppRouteLoading } from "../components/AppRouteLoading";
import { MobileNavPositionContext, type MobileNavPosition } from "../components/mobile-nav-position";
import { StartPage } from "../pages/StartPage";
import { ActionFeedbackProvider } from "../components/ActionFeedback";
import { ScrollToTop } from "../components/ScrollToTop";
import { useStore } from "./useStore";
import { markStartupPhase } from "../lib/startupMetrics";
import { performanceNow, recordPerformanceTiming, viewportBucket } from "../lib/performanceMetrics";
import { readNavigationState } from "../domain/navigation";

function LegacyGoalActionRedirect() {
  const { goalId } = useParams();
  const location = useLocation();
  const { state } = useStore();
  const actionId = new URLSearchParams(location.search).get("action");
  const currentState = readNavigationState(location.state);
  const goal = goalId ? state.goals.find((item) => item.id === goalId) : undefined;
  const fallbackState = goalId ? {
    breadcrumbs: [{ label: t("Grupy działań"), to: "/goals" }, { label: t("Grupa: {0}", goal?.title ?? goalId), to: `/goals/${encodeURIComponent(goalId)}` }],
    returnTo: `/goals/${encodeURIComponent(goalId)}`,
    returnLabel: t("Grupa: {0}", goal?.title ?? goalId),
  } : undefined;
  if (!actionId) return <Navigate to="/goals" replace />;
  return <Navigate replace to={`/actions/${encodeURIComponent(actionId)}`} state={currentState || fallbackState ? { ...(currentState ?? fallbackState), language } : undefined} />;
}

function LegacyGoalActionRedirectOrDetail() {
  const location = useLocation();
  return new URLSearchParams(location.search).has("action") ? <LegacyGoalActionRedirect /> : <GoalDetailPage />;
}

function timedImport<T>(route: string, loader: () => Promise<T>) {
  const startedAt = performanceNow();
  return loader().then((module) => {
    recordPerformanceTiming("lazy-route-transition", performanceNow() - startedAt, { route, viewport: viewportBucket() });
    return module;
  });
}

const CapturePage = lazy(() => import("../pages/CapturePage").then((module) => ({ default: module.CapturePage })));
const InboxPage = lazy(() => timedImport("inbox", () => import("../pages/InboxPage").then((module) => ({ default: module.InboxPage }))));
const KnowledgePage = lazy(() => timedImport("knowledge", () => import("../pages/KnowledgePage").then((module) => ({ default: module.KnowledgePage }))));
const GoalsPage = lazy(() => timedImport("goals", () => import("../pages/GoalsPage").then((module) => ({ default: module.GoalsPage }))));
const GoalDetailPage = lazy(() => timedImport("goal-detail", () => import("../pages/GoalDetailPage").then((module) => ({ default: module.GoalDetailPage }))));
const LegacyFocusHistoryPage = lazy(() => timedImport("focus-history", () => import("../pages/LegacyFocusHistoryPage").then((module) => ({ default: module.LegacyFocusHistoryPage }))));
const KnowledgeDetailPage = lazy(() => timedImport("knowledge-detail", () => import("../pages/KnowledgeDetailPage").then((module) => ({ default: module.KnowledgeDetailPage }))));
const ActionDetailPage = lazy(() => timedImport("action-detail", () => import("../pages/ActionDetailPage").then((module) => ({ default: module.ActionDetailPage }))));
const ActionsPage = lazy(() => timedImport("actions", () => import("../pages/ActionsPage").then((module) => ({ default: module.ActionsPage }))));
const RoutinesPage = lazy(() => timedImport("routines", () => import("../pages/RoutinesPage").then((module) => ({ default: module.RoutinesPage }))));
const ProjectsPage = lazy(() => timedImport("projects", () => import("../pages/ProjectsPage").then((module) => ({ default: module.ProjectsPage }))));
const ProjectDetailPage = lazy(() => timedImport("project-detail", () => import("../pages/ProjectDetailPage").then((module) => ({ default: module.ProjectDetailPage }))));
const ReviewPage = lazy(() => timedImport("review", () => import("../pages/ReviewPage").then((module) => ({ default: module.ReviewPage }))));
const AIReviewPage = lazy(() => timedImport("ai-review", () => import("../pages/AIReviewPage").then((module) => ({ default: module.AIReviewPage }))));
const SettingsPage = lazy(() => timedImport("settings", () => import("../pages/SettingsPage").then((module) => ({ default: module.SettingsPage }))));

function WeeklyReviewRoute() {
  const { search, hash, state } = useLocation();
  const params = new URLSearchParams(search);
  if (params.get("tab") !== "ai") return <ReviewPage />;
  params.delete("tab");
  return <Navigate to={{ pathname: "/ai", search: params.toString(), hash }} state={state} replace />;
}

function focusWorkspaceSearch() {
  if (window.matchMedia("(max-width: 767px)").matches) {
    const input = document.getElementById("page-inline-search");
    if (input) input.focus();
    else document.getElementById("page-inline-search-trigger")?.click();
    return;
  }
  document.getElementById("global-search")?.focus();
}

export function App() {
  const location = useLocation();
  const { loading } = useStore();
  const appStartRecorded = useRef(false);
  const mobileNavPosition = useRef<MobileNavPosition>({});
  useEffect(() => {
    if (loading || appStartRecorded.current) return;
    appStartRecorded.current = true;
    markStartupPhase("app-interactive");
    recordPerformanceTiming("app-start", performanceNow(), { route: "start", viewport: viewportBucket() });
  }, [loading]);
  return (
    <ActionFeedbackProvider>
      <ScrollToTop />
      <RecentWorkTracker />
      <MobileNavPositionContext.Provider value={mobileNavPosition}>
      <Suspense fallback={location.pathname === "/capture" ? <main className="capture-page" role="status">{t("Otwieranie szybkiego zapisu…")}</main> : <AppRouteLoading />}><Routes>
        <Route path="/" element={<StartPage />} />
        <Route path="/capture" element={<CapturePage />} />
        <Route path="/routines" element={<RoutinesPage />} />
        <Route path="/focus" element={<Navigate to="/" replace />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/skrzynka" element={<Navigate to="/knowledge?section=inbox" replace />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/goals/:goalId" element={<LegacyGoalActionRedirectOrDetail />} />
        <Route path="/actions/:actionId" element={<ActionDetailPage />} />
        <Route path="/actions" element={<ActionsPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
        <Route path="/learning" element={<Navigate to="/goals?kind=learning" replace />} />
        <Route path="/knowledge" element={<KnowledgePage />} />
        <Route path="/knowledge/:knowledgeId" element={<KnowledgeDetailPage />} />
        <Route path="/review" element={<WeeklyReviewRoute />} />
        <Route path="/ai" element={<AIReviewPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/history/focus/:sessionId" element={<LegacyFocusHistoryPage />} />
        <Route path="*" element={<AppShell><PageHeading title={t("Nie znaleziono strony")} /><EmptyState icon={<SearchX />} title={t("Sprawdź adres")} detail={t("Możesz też wyszukać element, którego szukasz.")} action={<div className="button-row"><Link className="button button-primary" to="/">{t("Wróć do Startu")}</Link><Button onClick={focusWorkspaceSearch}>{t("Wyszukaj")}</Button></div>} /></AppShell>} />
      </Routes></Suspense>
      </MobileNavPositionContext.Provider>
    </ActionFeedbackProvider>
  );
}
