import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { t } from "../i18n/language";
import { ActionStatusHoldHint } from "./ActionStatusControls";
import { Skeleton } from "./ui/skeleton";
import "./action-list-row.css";

export function ActionsListHeader({ pending = false }: { pending?: boolean }) {
  const desktop = useDesktopLayout();
  return <>
    {!desktop && <ActionStatusHoldHint pending={pending} />}
    <div className="actions-list-columns" aria-hidden="true"><span /><span>{t("Działanie")}</span><span>{t("Projekt / Grupa działań")}</span><span>{t("Termin")}</span></div>
  </>;
}

export function ActionsLoading({ grouped, overdue }: { grouped: boolean; overdue: boolean }) {
  return <div role="status" aria-label={t("Ładowanie Działań")}>
    {overdue && <div className="actions-overdue-toolbar"><Skeleton className="h-[44px] w-40" /></div>}
    <ActionsListHeader pending />
    <div className="actions-groups" aria-hidden="true">
      <div className="actions-group">
        {grouped && <h2><span className="invisible">{t("Dzisiaj")}</span><small className="invisible">0</small></h2>}
        <div className="actions-list workspace-list">
          {Array.from({ length: 5 }, (_, index) => <div key={index} className="action-list-row actions-list-row actions-loading-row">
            <Skeleton className="size-5 place-self-center rounded-full" />
            <Skeleton className="my-4 h-3 w-3/4" />
            <Skeleton className="action-list-row-context my-4 h-3 w-1/2" />
          </div>)}
        </div>
      </div>
    </div>
  </div>;
}
