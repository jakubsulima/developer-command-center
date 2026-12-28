import { t } from "../i18n/language";
import { BookOpen, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "../app/useStore";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { localDateForTimeZone } from "../domain/activity";
export function KnowledgeRevisitSignal({ now, waitingCount }: { now: Date; waitingCount: number }) {
  const { state } = useStore();
  const page = useWorkspaceInfinitePage("knowledge", 1, { revisitOnOrBefore: localDateForTimeZone(now, state.workspaceTimezone), knowledgeVisibility: "active" });
  const count = page.data?.totalCount ?? 0;
  if (!waitingCount && !count && !page.isError) return null;
  return <section className="start-checks" aria-labelledby="start-checks-title">
    <h2 id="start-checks-title">{t("Do sprawdzenia dzisiaj")}</h2>
    <div>
      {waitingCount > 0 && <Link to="/actions?view=waiting"><ShieldAlert aria-hidden="true" />{t("Blokady")} <strong>{waitingCount}</strong></Link>}
      {count > 0 && <Link to="/knowledge?revisit=due"><BookOpen aria-hidden="true" />{t("Wiedza do powrotu")} <strong>{count}</strong></Link>}
    </div>
    {page.isError && <p role="alert">{t("Nie udało się wczytać powrotów do Wiedzy.")} <button type="button" disabled={page.isFetching} onClick={() => void page.refetch()}>{t("Ponów")}</button></p>}
  </section>;
}
