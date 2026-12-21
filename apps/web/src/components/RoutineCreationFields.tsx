import { RoutineScheduleFields } from "./RoutineScheduleFields";
import { t } from "../i18n/language";
import type { ReactNode } from "react";
import type { QuickAddDraft } from "./creationDraft";

export function RoutineCreationFields({ value, onChange, contextOptions, today, preview, timezone }: { today: string; preview: string[]; timezone: string; value: QuickAddDraft; onChange: (value: QuickAddDraft) => void; contextOptions: ReactNode }) {
  const update = (changes: Partial<QuickAddDraft>) => onChange({ ...value, ...changes });
  return <div className="creation-fields">
    <details><summary>{t("Zacznij od gotowej propozycji")}</summary><div className="preset-library">{[
      { title: t("Przegląd grup działań"), unit: "week" as const, checklist: t("Zadania nadrzędne bez następnego kroku\nBlokady i terminy\nPilne wpisy w Skrzynce") },
      { title: t("Przegląd budżetu"), unit: "week" as const, checklist: t("Sprawdź saldo\nZapisz jedną decyzję") },
      { title: t("Powtórka materiału"), unit: "week" as const, checklist: t("Otwórz materiały\nZapisz luki") },
      { title: "Backup", unit: "month" as const, checklist: t("Uruchom kopię\nZweryfikuj odtworzenie") },
      { title: t("Opróżnij Skrzynkę"), unit: "week" as const, checklist: t("Podejmij decyzję o każdym elemencie") }
    ].map((preset) => <button key={preset.title} type="button" onClick={() => update({ title: preset.title, routineUnit: preset.unit, routineChecklist: preset.checklist })}>{preset.title}</button>)}</div></details>
    <RoutineScheduleFields prefix="quick-add-routine" today={today} preview={preview} timezone={timezone}
      value={{ unit: value.routineUnit, interval: value.routineInterval, startsOn: value.routineStartsOn, weekdays: value.routineWeekdays }}
      onChange={({ unit, interval, startsOn, weekdays }) => update({
        routineUnit: unit, routineInterval: interval, routineStartsOn: startsOn, routineWeekdays: weekdays
      })} />
    <label className="field-label" htmlFor="quick-add-context-routine">{t("Grupa działań lub Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="quick-add-context-routine" value={value.context} onChange={(event) => update({ context: event.target.value })}>{contextOptions}</select>
    <details className="advanced-options"><summary>{t("Więcej opcji")}</summary><div className="creation-fields">
      <label className="field-label" htmlFor="quick-add-routine-end">{t("Koniec")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="quick-add-routine-end" type="date" min={value.routineStartsOn} value={value.routineEndsOn ?? ""} onChange={(event) => update({ routineEndsOn: event.target.value })} />
      <label className="field-label" htmlFor="quick-add-missed-policy">{t("Po dłuższej przerwie")}</label><select id="quick-add-missed-policy" value={value.routineMissedPolicy ?? "skip_missed"} onChange={(event) => update({ routineMissedPolicy: event.target.value as QuickAddDraft["routineMissedPolicy"] })}><option value="skip_missed">{t("Pomiń stare terminy (zalecane)")}</option><option value="carry_one">{t("Zachowaj najwyżej jeden zaległy")}</option></select>
      <label className="field-label" htmlFor="quick-add-routine-checklist">{t("Checklista")}{" "}<span className="optional-label">{t("jeden punkt w linii")}</span></label><textarea id="quick-add-routine-checklist" rows={3} value={value.routineChecklist ?? ""} onChange={(event) => update({ routineChecklist: event.target.value })} />
    </div></details>
  </div>;
}
