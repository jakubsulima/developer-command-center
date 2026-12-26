import { t } from "../i18n/language";
import { useLocation } from "react-router-dom";
import { savedActionFilters } from "../domain/savedActionViews";
import { Skeleton } from "./ui/skeleton";
import { ActionsLoading } from "./ActionsLoading";
import { AppShell } from "./AppShell";

export function AppRouteLoading() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  if (pathname === "/actions" && params.get("view") !== "archived") {
    const { view, schedule, priority, projectId, goalId } = savedActionFilters(params);
    const filtered = view !== "open" || schedule || priority || projectId || goalId;
    return <AppShell loadingView>
      <div className="page-heading actions-page-heading"><div className="page-heading-copy"><h1>{t("Działania")}</h1></div></div>
      <section className="actions-toolbar" role="status" aria-label={t("Ładowanie widoku")}>
        <div className="actions-toolbar-topline">
          <div className="actions-view-tabs"><Skeleton className="h-[44px] w-full max-w-96" /></div>
          <Skeleton className="size-[44px]" />
        </div>
        {filtered && <Skeleton className="h-[44px] w-40" />}
        <div className="actions-results-summary"><span>{t("Ładowanie Działań…")}</span></div>
      </section>
      <div className="actions-workspace"><div className="actions-collection">
        <ActionsLoading grouped={view === "open" && schedule !== "today"} overdue={(schedule ?? view) === "overdue"} />
      </div></div>
    </AppShell>;
  }
  return <AppShell loadingView><section className="route-loading" role="status" aria-label={t("Ładowanie widoku")}>
    <div className="route-loading-heading"><span /><span /></div>
    <div className="route-loading-card"><span /><span /><span /></div>
    <div className="route-loading-card"><span /><span /><span /></div>
    <div className="route-loading-card"><span /><span /></div>
  </section></AppShell>;
}
