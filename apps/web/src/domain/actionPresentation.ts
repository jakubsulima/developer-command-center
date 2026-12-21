import { locale, t } from "../i18n/language";
import { localDateForTimeZone } from "./activity";
import type { GoalAction, RecurringActionTemplate } from "./types";

export function actionPrimaryStep(action: Pick<GoalAction, "status" | "archivedAt" | "archivedContext" | "trashedAt">) {
  if (action.archivedAt || action.archivedContext || action.trashedAt) return null;
  if (action.status === "completed") return "reopen";
  if (action.status === "blocked") return "resolve";
  return null;
}

export type ScheduleChoice = "today" | "tomorrow" | "unscheduled" | "custom";

export function scheduleChoiceFor(date: string, today: string, tomorrow: string): ScheduleChoice {
  if (!date) return "unscheduled";
  if (date === today) return "today";
  if (date === tomorrow) return "tomorrow";
  return "custom";
}

export function formatOccurrence(date: string, timeZone: string) {
  const today = localDateForTimeZone(new Date(), timeZone);
  return new Intl.DateTimeFormat(locale, {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
    year: today.slice(0, 4) === date.slice(0, 4) ? undefined : "numeric"
  }).format(calendarDate(date));
}

export type ActionDateStyle = "compact" | "detail";

function calendarDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function formatActionDate(value: string, timeZone: string, options: { style?: ActionDateStyle; today?: string } = {}) {
  const style = options.style ?? "compact";
  const today = options.today ?? localDateForTimeZone(new Date(), timeZone);
  const includeYear = style === "detail" || value.slice(0, 4) !== today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: style === "detail" ? "long" : "short",
    year: includeYear ? "numeric" : undefined,
    timeZone
  }).format(calendarDate(value));
}

export function shiftActionDate(value: string, amount: number) {
  const date = calendarDate(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function describeActionSchedule(action: Pick<GoalAction, "scheduledFor">, today: string, timeZone: string, style: ActionDateStyle = "compact") {
  if (!action.scheduledFor) return t("Bez terminu");
  if (action.scheduledFor === today) return t("Dzisiaj");
  if (action.scheduledFor === shiftActionDate(today, 1)) return t("Jutro");
  const formatted = formatActionDate(action.scheduledFor, timeZone, { style, today });
  return action.scheduledFor < today ? t("Zaległe · {0}", formatted) : formatted;
}

export function describeActionOccurrence(action: Pick<GoalAction, "recurringTemplateId" | "occurrenceDate">) {
  if (!action.recurringTemplateId || !action.occurrenceDate) return undefined;
  return t("wystąpienie rutyny z {0}", formatActionDate(action.occurrenceDate, "UTC", { style: "detail" }));
}

export function actionDescription(action: Pick<GoalAction, "title" | "detail">) {
  const text = action.detail.trim();
  return text === action.title.trim() ? "" : text;
}

export function resolveRoutineTitle(action: Pick<GoalAction, "recurringTemplateId">, templates: readonly Pick<RecurringActionTemplate, "id" | "title">[]) {
  if (!action.recurringTemplateId) return undefined;
  const title = templates.find((template) => template.id === action.recurringTemplateId)?.title.trim();
  return title ? t("Rutyna: {0}", title) : t("Z Rutyny");
}

export function resolveCompactRoutineTitle(action: Pick<GoalAction, "recurringTemplateId" | "title">, templates: Parameters<typeof resolveRoutineTitle>[1], shortLabel = t("Z Rutyny")) {
  const label = resolveRoutineTitle(action, templates);
  return label === t("Rutyna: {0}", action.title.trim()) ? shortLabel : label;
}
