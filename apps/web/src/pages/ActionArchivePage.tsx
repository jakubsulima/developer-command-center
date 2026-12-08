import { Archive, ArrowLeft, RotateCcw } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../app/useStore";
import { ActionListRow } from "../components/ActionListRow";
import { AppShell, PageHeading } from "../components/AppShell";
import { Button, EmptyState } from "../components/ui";
import { resolveActionContext } from "../domain/actionContext";
import { formatActionDate, resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { localDateForTimeZone } from "../domain/activity";
import { actionArchivePath } from "../domain/routes";
import type { GoalAction } from "../domain/types";
import { useActionVisibility } from "../hooks/useActionVisibility";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { t } from "../i18n/language";

export function ActionArchivePage() {
  const { state } = useStore();
  const page = useWorkspaceInfinitePage<GoalAction>("archived-actions");
  const visibility = useActionVisibility();
  const listRef = useRef<HTMLUListElement>(null);
  const backRef = useRef<HTMLAnchorElement>(null);
  const today = localDateForTimeZone(new Date(), state.workspaceTimezone);
  const items = page.data?.items ?? [];
  const navigation = {
    breadcrumbs: [{ label: t("Działania"), to: "/actions" }, { label: t("Archiwum"), to: actionArchivePath }],
    returnTo: actionArchivePath,
    returnLabel: t("Archiwum")
  };

  function focusAfterRestore(index: number, trigger: HTMLButtonElement) {
    const neighbor = items[index + 1] ?? items[index - 1];
    // Move focus before the confirmed refresh can remove the restore button.
    const row = neighbor && Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-action-id]") ?? [])
      .find((element) => element.dataset.actionId === neighbor.id);
    if (trigger === document.activeElement) (row ?? backRef.current)?.focus({ preventScroll: true });
  }

  return <AppShell>
    <PageHeading title={t("Archiwum Działań")} className="actions-page-heading action-archive-heading" action={
      <Link ref={backRef} className="button button-ghost" to="/actions"><ArrowLeft aria-hidden="true" />{t("Działania")}</Link>
    } />
    {page.isPending ? <p role="status">{t("Ładowanie Działań…")}</p> : null}
    {page.isError ? <EmptyState icon={<Archive />} title={t("Nie udało się wczytać Archiwum Działań")} detail={t("Sprawdź połączenie i ponów odczyt.")} action={
      <Button onClick={() => void page.refetch()}>{t("Spróbuj ponownie")}</Button>
    } /> : null}
    {page.isSuccess && !items.length ? <EmptyState icon={<Archive />} title={t("Archiwum Działań jest puste")} detail={t("Archiwizuj Działanie z menu jego opcji.")} /> : null}
    {items.length > 0 ? <ul ref={listRef} className="actions-list workspace-list action-archive-list">
      {items.map((action, index) => {
        const context = resolveActionContext(action, state);
        const error = visibility.error(action.id);
        const archiveDay = localDateForTimeZone(new Date(action.archivedAt!), state.workspaceTimezone);
        return <ActionListRow key={action.id} action={action} navigation={navigation} showPriority showUnscheduled={false}
          timeZone={state.workspaceTimezone} today={today} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates)}
          context={context.name ? { label: context.name } : undefined}
          description={t("Archiwizacja · {0}", formatActionDate(archiveDay, "UTC", { style: "detail" }))}
          tools={<Button variant="ghost" loading={visibility.isBusy(action.id)} aria-label={t("Przywróć: {0}", action.title)} onClick={(event) => {
            focusAfterRestore(index, event.currentTarget);
            void visibility.change(action, "active");
          }}>
            <RotateCcw aria-hidden="true" />{t("Przywróć")}
          </Button>}>
          {error ? <span className="inline-mutation-error" role="alert">{error} <button type="button" onClick={(event) => {
            focusAfterRestore(index, event.currentTarget);
            void visibility.retry(action);
          }}>{t("Spróbuj ponownie")}</button></span> : null}
        </ActionListRow>;
      })}
    </ul> : null}
    {page.hasNextPage ? <div className="list-pagination"><Button loading={page.isFetchingNextPage} onClick={() => void page.fetchNextPage()}>{t("Pokaż więcej")}</Button></div> : null}
  </AppShell>;
}
