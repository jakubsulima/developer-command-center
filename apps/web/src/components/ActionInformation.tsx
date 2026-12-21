import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DetailSummary } from "./DetailSurface";
import { History, Info } from "lucide-react";
import { useStore } from "../app/useStore";
import { locale, t } from "../i18n/language";
import { formatActionDate } from "../domain/actionPresentation";
import { actionStatusLabels } from "../domain/labels";
import type { GoalAction } from "../domain/types";
import { Button } from "./ui";

export function ActionInformation({ action }: { action: GoalAction }) {
  const { mode, state } = useStore();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const remote = mode === "supabase" && Boolean(state.workspaceId);
  const history = useQuery({
    queryKey: ["action-history", mode, state.workspaceId, action.id, action.version],
    enabled: open && remote,
    queryFn: async () => (await import("../data/actionHistory")).loadActionHistory(state.workspaceId!, action.id),
    retry: false
  });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: state.workspaceTimezone });
  const time = (at?: string) => at && Number.isFinite(Date.parse(at)) ? <time dateTime={at}>{date.format(new Date(at))}</time> : "—";
  const events: { at: string; label: string }[] = [];
  function add(at: string | undefined, label: string) {
    if (at && Number.isFinite(Date.parse(at))) events.push({ at, label });
  }
  add(action.createdAt, t("Utworzono działanie"));
  const changes = history.data ?? action.changeHistory ?? [];
  for (const event of changes) {
    if (event.kind === "schedule") {
      add(event.at, event.date ? t("Termin · {0}", formatActionDate(event.date, "UTC", { style: "detail" })) : t("Usunięto termin"));
    } else {
      add(event.at, event.from === "completed" ? t("Wznowiono działanie · {0}", actionStatusLabels[event.to]) :
        t("Status · {0} → {1}", actionStatusLabels[event.from], actionStatusLabels[event.to]));
    }
  }
  if (!changes.some(event => event.kind === "status" && event.to === action.status)) {
    add(action.completedAt ?? action.cancelledAt ?? action.skippedAt, actionStatusLabels[action.status]);
  }
  for (const link of state.knowledgeLinks) {
    if (link.actionId !== action.id) continue;
    const title = state.knowledge.find(item => item.id === link.knowledgeItemId)?.title;
    const label = link.meaning === "result" ? t("Dodano rezultat") : t("Połączono wiedzę");
    add(link.createdAt, title ? label + " · " + title : label);
  }
  for (const event of state.actionVisibilityEvents ?? []) {
    if (event.actionId === action.id) add(event.changedAt, event.visibility === "archived" ? t("Zarchiwizowano działanie") : t("Przywrócono działanie"));
  }
  events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const routine = state.recurringActionTemplates.find(item => item.id === action.recurringTemplateId);
  return <div className="action-information">
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <DetailSummary icon={History}>{t("Historia aktywności")}</DetailSummary>
      {history.isFetching && <p role="status">{t("Wczytywanie historii…")}</p>}
      {history.isError && <p role="alert">{t("Nie udało się pobrać zmian statusu i terminu.")} <Button variant="ghost" onClick={() => void history.refetch()}>{t("Spróbuj ponownie")}</Button></p>}
      {!events.length && !history.isFetching && !history.isError && <p>{t("Brak zapisanych zdarzeń.")}</p>}
      <ol>{events.slice(0, all ? undefined : 5).map((event, index) =>
        <li key={index}><span>{event.label}</span>{time(event.at)}</li>)}</ol>
      {events.length > 5 && <Button variant="ghost" onClick={() => setAll(!all)}>{all ? t("Pokaż mniej") : t("Pokaż wszystkie ({0})", events.length)}</Button>}
    </details>
    <details>
      <DetailSummary icon={Info}>{t("Szczegóły")}</DetailSummary>
      <dl>
        <dt>{t("Utworzono")}</dt><dd>{time(action.createdAt)}</dd>
        <dt>{t("Ostatnia zmiana")}</dt><dd>{time(action.updatedAt)}</dd>
        <dt>{t("Priorytet")}</dt><dd>{action.priority === "high" ? t("Wysoki") : t("Normalny")}</dd>
        {routine && <><dt>{t("Rutyna")}</dt><dd>{routine.title}</dd></>}
      </dl>
    </details>
  </div>;
}
