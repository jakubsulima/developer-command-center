import type { ScheduleChoice } from "../domain/actionPresentation";
import { t } from "../i18n/language";
import { CalendarClock, ChevronDown, SlidersHorizontal } from "lucide-react";
import type { Area, Goal } from "../domain/types";
import type { QuickAddDraft } from "./creationDraft";

type Props = {
  draft: { value: QuickAddDraft; setValue: (next: QuickAddDraft | ((current: QuickAddDraft) => QuickAddDraft)) => void };
  saving: boolean;
  currentDate: string;
  tomorrowDate: string;
  scheduledFor: string;
  scheduleChoice: ScheduleChoice;
  setScheduleChoiceOverride: (value: ScheduleChoice) => void;
  contextExpanded: boolean;
  setContextExpanded: (next: (value: boolean) => boolean) => void;
  activeAreas: Area[];
  activeGoals: Goal[];
};

const dates = [["today", t("Dzisiaj")], ["tomorrow", t("Jutro")], ["unscheduled", t("Bez terminu")], ["custom", t("Inna data")]] as const;

export function ActionCreationFields({ draft, saving, currentDate, tomorrowDate, scheduledFor, scheduleChoice, setScheduleChoiceOverride, contextExpanded, setContextExpanded, activeAreas, activeGoals }: Props) {
  const context = draft.value.context;
  const goalId = context.startsWith("goal:") ? context.slice(5) : "";
  const areaId = context.startsWith("area:") ? context.slice(5) : (activeGoals.find((goal) => goal.id === goalId)?.areaId ?? "");
  const groups = activeGoals.filter((goal) => (goal.areaId ?? "") === areaId);
  const setContext = (value: string) => draft.setValue((current) => ({ ...current, context: value }));

  return <>
    <ActionScheduleFields id="quick-add-date" {...{ saving, currentDate, tomorrowDate, scheduledFor, scheduleChoice, setScheduleChoiceOverride }}
      onChange={date => draft.setValue(current => ({ ...current, scheduledFor: date }))} />
    <details className="quick-add-options quick-add-action-options" open={contextExpanded}>
      <summary aria-expanded={contextExpanded} onClick={(event) => { event.preventDefault(); setContextExpanded((expanded) => !expanded); }}>
        <span className="quick-add-options-leading">
          <span className="quick-add-options-icon"><SlidersHorizontal aria-hidden="true" /></span>
          <span><strong>{t("Projekt, grupa i przypięcie")}</strong><small>{t("Opcjonalnie")}</small></span>
        </span>
        <ChevronDown className="quick-add-options-chevron" aria-hidden="true" />
      </summary>
      <div className="quick-add-options-panel">
        <label className="field-label" htmlFor="quick-add-action-project">{t("Projekt")}</label>
        <select id="quick-add-action-project" disabled={saving} value={areaId} onChange={(event) => setContext(event.target.value ? `area:${event.target.value}` : "")}>
          <option value="">{t("Bez Projektu")}</option>
          {areaId && !activeAreas.some((area) => area.id === areaId) && <option value={areaId}>{t("Projekt niedostępny")}</option>}
          {activeAreas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
        </select>
        <label className="field-label" htmlFor="quick-add-action-group">{t("Grupa działań")}</label>
        <select id="quick-add-action-group" disabled={saving} value={goalId} onChange={(event) => setContext(event.target.value ? `goal:${event.target.value}` : areaId ? `area:${areaId}` : "")}>
          <option value="">{t("Bez grupy")}</option>
          {goalId && !groups.some((goal) => goal.id === goalId) && <option value={goalId}>{t("Grupa niedostępna")}</option>}
          {groups.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
        </select>
        <p className="muted-copy">{t("Możesz zapisać Działanie bez grupy, również w Projekcie.")}</p>
        <label className="switch-card quick-add-today">
          <input type="checkbox" disabled={saving} checked={draft.value.pinnedToToday} onChange={(event) => draft.setValue((current) => ({ ...current, pinnedToToday: event.target.checked }))} />
          <span><strong>{t("Przypnij do Startu")}</strong><small>{t("Pokaż na Starcie niezależnie od terminu.")}</small></span>
        </label>
      </div>
    </details>
  </>;
}

export function ActionScheduleFields({ id, saving, currentDate, tomorrowDate, scheduledFor, scheduleChoice, setScheduleChoiceOverride, onChange }:
  Pick<Props, "saving" | "currentDate" | "tomorrowDate" | "scheduledFor" | "scheduleChoice" | "setScheduleChoiceOverride"> & { id: string; onChange: (date: string) => void }) {
  const setDate = (choice: ScheduleChoice) => {
    setScheduleChoiceOverride(choice);
    if (choice === "custom") return;
    const date = choice === "today" ? currentDate : choice === "tomorrow" ? tomorrowDate : "";
    onChange(date);
  };

  return <>
    <span className="field-label" id={id + "-label"}>{t("Kiedy?")}</span>
    <div className="quick-add-date-choices" role="radiogroup" aria-labelledby={id + "-label"}>
      {dates.map(([value, label]) => <label key={value}>
        <input type="radio" name={id + "-schedule"} value={value} disabled={saving} checked={scheduleChoice === value} onChange={() => setDate(value)} />
        {label}
      </label>)}
    </div>
    {scheduleChoice === "custom" && <>
      <label className="field-label action-custom-date-label" htmlFor={id}><CalendarClock aria-hidden="true" />{t("Dokładna data")}</label>
      <input id={id} type="date" disabled={saving} value={scheduledFor} onChange={(event) => onChange(event.target.value)} />
    </>}
  </>;
}
