import { isOpenAction } from "../domain/weeklyReview";
import { locale, t } from "../i18n/language";
import { requestAppQuickAdd } from "../components/appQuickAddRequest";
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, ChevronDown, Folder, Layers3, ListChecks, Pause, Play, Repeat2, Settings2 } from "lucide-react";
import { NavigationLink } from "../components/ContextNavigation";
import { Link, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { routeForEntity } from "../domain/routes";
import { AppShell, PageHeading } from "../components/AppShell";
import { useActionFeedback } from "../components/action-feedback-context";
import { Button, EmptyState, Panel } from "../components/ui";
import { describeRecurringSchedule, nextOccurrenceDates } from "../domain/recurrence";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { RecurringActionForm } from "../components/RecurringActionForm";
import { formatCount } from "../domain/labels";
import "./routines-workspace.css";

const localDate = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const formatDate = (date: string, timeZone: string, weekday = false) => new Intl.DateTimeFormat(locale, { weekday: weekday ? "short" : undefined, day: "numeric", month: "short", year: weekday ? undefined : "numeric", timeZone }).format(new Date(`${date}T12:00:00Z`));

export function RoutinesPage() {
  const desktop = useDesktopLayout();
  const { state, setRecurringStatus } = useStore();
  const { notifyUndo } = useActionFeedback();
  const mutation = useKeyedMutation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string>();
  const [filter, setFilter] = useState<"all" | "active" | "paused">("all");
  const currentDate = localDate(state.workspaceTimezone);
  const allRoutines = useMemo(() => state.recurringActionTemplates
    .filter((item) => item.status !== "archived")
    .sort((a, b) => a.title.localeCompare(b.title, locale)), [state.recurringActionTemplates]);
  const activeCount = allRoutines.filter((item) => item.status === "active").length;
  const pausedCount = allRoutines.length - activeCount;
  const groupByStatus = desktop && allRoutines.length > 0 && allRoutines.length <= 6;
  const routines = groupByStatus || filter === "all" ? allRoutines : allRoutines.filter((item) => item.status === filter);
  const filters = [
    { value: "all", label: t("Wszystkie"), count: activeCount + pausedCount },
    { value: "active", label: t("Aktywne"), count: activeCount },
    { value: "paused", label: t("Wstrzymane"), count: pausedCount }
  ] as const;
  const routineGroups = groupByStatus
    ? filters.slice(1).filter(({ count }) => count > 0).map(({ value, label, count }) => ({
      key: value, label: `${label} (${count})`, routines: routines.filter((routine) => routine.status === value)
    }))
    : [{ key: "all", label: undefined, routines }];
  const RoutineTitle = groupByStatus ? "h3" : "h2";

  useEffect(() => {
    const newRoutine = searchParams.get("newRecurring") === "1";
    const editSeries = searchParams.get("editSeries");
    if (newRoutine || editSeries) {
      if (newRoutine) requestAppQuickAdd({ mode: "routine", draftKey: "routines-list" });
      else { setEditingTemplateId(editSeries ?? undefined); setFormOpen(true); }
      const next = new URLSearchParams(searchParams);
      next.delete("newRecurring");
      next.delete("editSeries");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const requestedSeries = searchParams.get("series");
  useEffect(() => {
    if (!requestedSeries || formOpen || searchParams.has("editSeries")) return;
    const target = document.getElementById(`routine-${requestedSeries}`);
    if (target instanceof HTMLDetailsElement) {
      target.open = true;
      target.querySelector("summary")?.focus();
    }
  }, [requestedSeries, allRoutines.length, formOpen, searchParams]);

  const openNew = () => requestAppQuickAdd({ mode: "routine", draftKey: "routines-list" });
  const closeForm = () => { setFormOpen(false); setEditingTemplateId(undefined); };

  const changeStatus = async (routine: typeof state.recurringActionTemplates[number]) => {
    const nextStatus = routine.status === "active" ? "paused" : "active";
    await mutation.run(`routine:${routine.id}`, async () => {
      await setRecurringStatus(routine.id, nextStatus);
      notifyUndo({
        message: nextStatus === "paused" ? t("Rutynę wstrzymano.") : t("Rutynę wznowiono."),
        undo: () => setRecurringStatus(routine.id, routine.status)
      });
    });
  };

  return <AppShell addAction={{ label: t("Nowa Rutyna"), shortLabel: t("Rutyna"), ariaLabel: t("Dodaj nową Rutynę"), active: formOpen && !editingTemplateId, quickAdd: { mode: "routine", pinnedToToday: false, draftKey: "routines-list" }, onClick: openNew }}>
    <PageHeading title={t("Rutyny")} />
    <div className="routines-workspace">
      <div className="routine-page-title" aria-hidden="true">{t("Rutyny")}</div>
      {!groupByStatus && <div className="routine-toolbar" role="group" aria-label={t("Stan Rutyn")}>
        {filters.map(({ value, label, count }) => <Button key={value} variant="ghost" aria-pressed={filter === value} onClick={() => setFilter(value)}>
          {label}<span className={count ? "routine-filter-count" : "routine-filter-count is-empty"}>{count}</span>
        </Button>)}
      </div>}
      <p className="sr-only" role="status">{formatCount(routines.length, "rutyna", "rutyny", "rutyn")}</p>
      {routines.length ? routineGroups.map((group) => <div className="routine-status-group" key={group.key}>
        {group.label && <h2 className="routine-status-heading">{group.label}</h2>}
        <div className="routine-grid">{group.routines.map((routine) => {
        const key = `routine:${routine.id}`;
        const paused = routine.status === "paused";
        const goal = state.goals.find((item) => item.id === routine.goalId);
        const area = state.areas.find((item) => item.id === routine.areaId);
        const [nextDate, ...laterDates] = paused ? [] : nextOccurrenceDates(routine, currentDate, 3);
        const occurrenceDate = (action: typeof state.actions[number]) => action.scheduledFor ?? action.occurrenceDate ?? "";
        const occurrence = !paused && state.actions.filter(action => action.recurringTemplateId === routine.id &&
          occurrenceDate(action) >= currentDate && isOpenAction(action) && !action.trashedAt && !action.archivedAt && !action.archivedContext)
          .sort((a, b) => occurrenceDate(a).localeCompare(occurrenceDate(b)))[0];
        const seriesPath = `/routines?series=${encodeURIComponent(routine.id)}`;
        const rangeLabel = t("Od {0}{1}", formatDate(routine.startsOn, state.workspaceTimezone), routine.rule.endsOn ? t(" do {0}", formatDate(routine.rule.endsOn, state.workspaceTimezone)) : t(" · bez daty końcowej"));
        const missedLabel = routine.missedPolicy === "skip_missed" ? t("Pomiń zaległe terminy") : t("Zachowaj najwyżej jeden zaległy termin");
        const checklistCount = routine.checklist.length;
        const error = mutation.error(key);
        const busy = mutation.isBusy(key);
        const statusAction = paused ? t("Wznów") : t("Wstrzymaj");
        const StatusIcon = paused ? Play : Pause;

        return <Panel className="routine-card" key={routine.id} data-status={routine.status}>
          <div className="routine-card-head">
            <span className="routine-card-icon"><Repeat2 aria-hidden="true" /></span>
            <div>
              <RoutineTitle>{routine.title}</RoutineTitle>
              <div className="routine-card-meta">
                <span>{describeRecurringSchedule(routine)}</span>
                {paused ? !groupByStatus && <span className="routine-card-status">{t("Wstrzymana")}</span> : <span className="routine-next">
                  <CalendarClock aria-hidden="true" /><span className="sr-only">{t("Najbliższy termin")}</span>
                  {nextDate ? <time dateTime={nextDate}>{formatDate(nextDate, state.workspaceTimezone, true)}</time> : t("Brak terminów")}
                </span>}
              </div>
            </div>
          </div>

          {goal || area ? <div className="routine-assignment">
            {goal ? <><Layers3 aria-hidden="true" /><Link to={routeForEntity({ type: "goal", id: goal.id })}>{goal.title}</Link></> :
              <><Folder aria-hidden="true" /><span>{area?.name}</span></>}
          </div> : null}

          {error ? <p className="inline-mutation-error" role="alert">{error} <button type="button" onClick={() => void mutation.retry(key)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
          <div className="routine-card-footer">
            <details className="routine-disclosure" id={`routine-${routine.id}`}>
              <summary>
                <span>{t("Szczegóły")}</span>
                <ChevronDown aria-hidden="true" />
                {checklistCount > 0 ? <small>{formatCount(checklistCount, "krok", "kroki", t("kroków"))}</small> : null}
              </summary>
              <div className="routine-disclosure-content">
                {occurrence && <NavigationLink to={`/actions/${encodeURIComponent(occurrence.id)}`} returnTo={seriesPath}
                  returnLabel={t("Rutyna: {0}", routine.title)} breadcrumbs={[{ label: routine.title, to: seriesPath }]}>
                  {t("Otwórz najbliższe wystąpienie")}{occurrenceDate(occurrence) !== nextDate && " · " + formatDate(occurrenceDate(occurrence), state.workspaceTimezone, true)}
                </NavigationLink>}
                <dl className="routine-details">
                  {laterDates.length ? <div><dt>{t("Kolejne terminy")}</dt><dd className="routine-later-dates">{laterDates.map((date) => <time key={date} dateTime={date}>{formatDate(date, state.workspaceTimezone, true)}</time>)}</dd></div> : null}
                  <div><dt>{t("Zakres")}</dt><dd>{rangeLabel}</dd></div>
                  <div><dt>{t("Po przerwie")}</dt><dd>{missedLabel}</dd></div>
                </dl>
                {checklistCount > 0 ? <div className="routine-checklist">
                  <h3><ListChecks aria-hidden="true" />{t("Kroki rutyny")}</h3>
                  <p>{t("Kroki odznaczysz w konkretnym wystąpieniu rutyny.")}</p>
                  <ul>{routine.checklist.map((item, index) => <li key={index}>{item.title}</li>)}</ul>
                </div> : null}
              </div>
            </details>
            <div className="routine-card-actions">
              <Link className="button button-ghost" title={t("Ustawienia")} aria-label={t("Edytuj ustawienia rutyny: {0}", routine.title)} to={`/routines?editSeries=${encodeURIComponent(routine.id)}`}><Settings2 aria-hidden="true" /></Link>
              <Button variant="ghost" className="routine-status-action" loading={busy} title={statusAction} aria-label={`${statusAction}: ${routine.title}`} onClick={() => void changeStatus(routine)}>
                {busy ? null : <StatusIcon aria-hidden="true" />}
              </Button>
            </div>
          </div>
        </Panel>;
      })}</div></div>) : <EmptyState icon={<Repeat2 />} title={t("Brak Rutyn w tym widoku")} detail={filter === "all" ? t("Użyj przycisku + w nagłówku, aby dodać pierwsze powtarzalne Działanie.") : t("Zmień filtr albo utwórz nową Rutynę.")} />}
    </div>
    {formOpen && editingTemplateId ? <RecurringActionForm open templateId={editingTemplateId} onClose={closeForm} /> : null}
  </AppShell>;
}
