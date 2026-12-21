import { CalendarClock } from "lucide-react";
import { formatOccurrence } from "../domain/actionPresentation";
import { t } from "../i18n/language";

type Schedule = {
  unit: "day" | "week" | "month";
  interval: string;
  startsOn: string;
  weekdays: number[];
};

type Props = {
  prefix: string;
  value: Schedule;
  onChange: (value: Schedule) => void;
  preview: string[];
  timezone: string;
  today: string;
};

const weekdays = [t("Nd"), t("Pn"), t("Wt"), t("Śr"), t("Cz"), t("Pt"), t("So")];

export function RoutineScheduleFields({ prefix, value, onChange, preview, timezone, today }: Props) {
  const update = (patch: Partial<Schedule>) => onChange({ ...value, ...patch });
  const validInterval = Number.isInteger(Number(value.interval)) && Number(value.interval) >= 1 && Number(value.interval) <= 99;
  const unitLabel = value.unit === "day" ? t("Co ile dni?") : value.unit === "week" ? t("Co ile tygodni?") : t("Co ile miesięcy?");
  const tomorrow = new Date(`${today}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const nextDay = tomorrow.toISOString().slice(0, 10);

  return <section className="routine-schedule" aria-label={t("Jak często?")}>
    <div className="routine-schedule-cycle">
      <label className="field-label">{t("Powtarzaj")}
        <select id={prefix + "-unit"} value={value.unit} onChange={(event) => update({ unit: event.target.value as Schedule["unit"] })}>
          <option value="day">{t("Codziennie")}</option>
          <option value="week">{t("Co tydzień")}</option>
          <option value="month">{t("Co miesiąc")}</option>
        </select>
      </label>
      <label className="field-label">{unitLabel}
        <input id={prefix + "-interval"} type="number" min="1" max="99" value={value.interval} onChange={(event) => update({ interval: event.target.value })} />
      </label>
    </div>
    {value.unit === "week" && <fieldset className="quick-add-weekdays">
      <legend>{t("Dni tygodnia")}</legend>
      <div>{[1, 2, 3, 4, 5, 6, 0].map(day => <label key={day}>
        <input id={prefix + "-weekday-" + day} type="checkbox" checked={value.weekdays.includes(day)}
          onChange={(event) => update({ weekdays: event.target.checked
            ? [...value.weekdays, day].sort()
            : value.weekdays.filter(current => current !== day) })} />
        {weekdays[day]}
      </label>)}</div>
    </fieldset>}
    <div className="routine-schedule-start">
      <label className="field-label">{t("Początek")}
        <input id={prefix + "-start"} type="date" value={value.startsOn} onChange={(event) => update({ startsOn: event.target.value })} />
      </label>
      <div className="quick-choice-row" role="group" aria-label={t("Szybki początek")}>
        <button type="button" aria-pressed={value.startsOn === today} onClick={() => update({ startsOn: today })}>{t("Od dzisiaj")}</button>
        <button type="button" aria-pressed={value.startsOn === nextDay} onClick={() => update({ startsOn: nextDay })}>{t("Od jutra")}</button>
      </div>
    </div>
    <p className="routine-preview" aria-live="polite">
      <CalendarClock aria-hidden="true" />
      <span>{t("Najbliższe:")} {preview.length && value.startsOn && validInterval && (value.unit !== "week" || value.weekdays.length)
        ? preview.map(date => formatOccurrence(date, timezone)).join(" · ")
        : t("brak przy wybranym harmonogramie")}</span>
    </p>
  </section>;
}
