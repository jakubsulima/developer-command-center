import { t } from "../i18n/language";
import type { ReactNode } from "react";
import type { QuickAddDraft } from "./creationDraft";

export function RoutineCreationFields({ value, onChange, contextOptions }: { value: QuickAddDraft; onChange: (value: QuickAddDraft) => void; contextOptions: ReactNode }) {
  const update = (changes: Partial<QuickAddDraft>) => onChange({ ...value, ...changes });
  return <div className="creation-fields">
    <details><summary>{t("Zacznij od gotowej propozycji")}</summary><div className="preset-library">{[
      { title: t("Przegląd grup działań"), unit: "week" as const, checklist: t("Zadania nadrzędne bez następnego kroku\nBlokady i terminy\nPilne wpisy w Skrzynce") },
      { title: t("Przegląd budżetu"), unit: "week" as const, checklist: t("Sprawdź saldo\nZapisz jedną decyzję") },
      { title: t("Powtórka materiału"), unit: "week" as const, checklist: t("Otwórz materiały\nZapisz luki") },
      { title: "Backup", unit: "month" as const, checklist: t("Uruchom kopię\nZweryfikuj odtworzenie") },
      { title: t("Opróżnij Skrzynkę"), unit: "week" as const, checklist: t("Podejmij decyzję o każdym elemencie") }
    ].map((preset) => <button key={preset.title} type="button" onClick={() => update({ title: preset.title, routineUnit: preset.unit, routineChecklist: preset.checklist })}>{preset.title}</button>)}</div></details>
    <label className="field-label" htmlFor="quick-add-routine-unit">{t("Powtarzaj")}</label><select id="quick-add-routine-unit" value={value.routineUnit} onChange={(event) => update({ routineUnit: event.target.value as QuickAddDraft["routineUnit"] })}><option value="day">{t("Codziennie")}</option><option value="week">{t("Co tydzień")}</option><option value="month">{t("Co miesiąc")}</option></select>
    <label className="field-label" htmlFor="quick-add-routine-interval">{t("Co ile?")}</label><input id="quick-add-routine-interval" type="number" min="1" max="99" value={value.routineInterval} onChange={(event) => update({ routineInterval: event.target.value })} />
    <label className="field-label" htmlFor="quick-add-routine-start">{t("Początek")}</label><input id="quick-add-routine-start" type="date" value={value.routineStartsOn} onChange={(event) => update({ routineStartsOn: event.target.value })} />
    {value.routineUnit === "week" ? <fieldset className="quick-add-weekdays"><legend>{t("Dni tygodnia")}</legend><div>{([[t("Pn"), 1], [t("Wt"), 2], [t("Śr"), 3], [t("Cz"), 4], [t("Pt"), 5], [t("So"), 6], [t("Nd"), 0]] as const).map(([label, day]) => <label key={day}><input id={`quick-add-weekday-${day}`} type="checkbox" checked={value.routineWeekdays.includes(day)} onChange={(event) => update({ routineWeekdays: event.target.checked ? [...value.routineWeekdays, day].sort() : value.routineWeekdays.filter((entry) => entry !== day) })} />{label}</label>)}</div></fieldset> : null}
    <label className="field-label" htmlFor="quick-add-context-routine">{t("Grupa działań lub Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="quick-add-context-routine" value={value.context} onChange={(event) => update({ context: event.target.value })}>{contextOptions}</select>
    <details className="advanced-options"><summary>{t("Więcej opcji")}</summary><div className="creation-fields">
      <label className="field-label" htmlFor="quick-add-routine-end">{t("Koniec")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="quick-add-routine-end" type="date" min={value.routineStartsOn} value={value.routineEndsOn ?? ""} onChange={(event) => update({ routineEndsOn: event.target.value })} />
      <label className="field-label" htmlFor="quick-add-missed-policy">{t("Po dłuższej przerwie")}</label><select id="quick-add-missed-policy" value={value.routineMissedPolicy ?? "skip_missed"} onChange={(event) => update({ routineMissedPolicy: event.target.value as QuickAddDraft["routineMissedPolicy"] })}><option value="skip_missed">{t("Pomiń stare terminy (zalecane)")}</option><option value="carry_one">{t("Zachowaj najwyżej jeden zaległy")}</option></select>
      <label className="field-label" htmlFor="quick-add-routine-checklist">{t("Checklista")}{" "}<span className="optional-label">{t("jeden punkt w linii")}</span></label><textarea id="quick-add-routine-checklist" rows={3} value={value.routineChecklist ?? ""} onChange={(event) => update({ routineChecklist: event.target.value })} />
    </div></details>
  </div>;
}
