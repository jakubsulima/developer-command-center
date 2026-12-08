import { locale, t } from "../i18n/language";
import { CalendarClock, CalendarDays, Flag, LockKeyhole, Pin, Repeat2 } from "lucide-react";
import { describeActionSchedule, formatActionDate } from "../domain/actionPresentation";
import type { GoalAction } from "../domain/types";
import { ActionStatusTrigger } from "./ActionStatusControls";

export function ActionSignals({ action, timeZone, today, routineTitle, density = "list", showUnscheduled = true, showSchedule = true, showStatus = true, showPriority = false, disabled = false, onOpenStatus }: {
  action: GoalAction;
  timeZone: string;
  today: string;
  routineTitle?: string;
  density?: "compact" | "list" | "detail";
  showUnscheduled?: boolean;
  showSchedule?: boolean;
  showStatus?: boolean;
  showPriority?: boolean;
  disabled?: boolean;
  onOpenStatus?: () => void;
}) {
  const style = density === "detail" ? "detail" : "compact";
  const archived = Boolean(action.archivedAt);
  const schedule = archived && action.scheduledFor
    ? formatActionDate(action.scheduledFor, "UTC", { style, today })
    : describeActionSchedule(action, today, timeZone, style);
  return <div className={`action-signals action-signals-${density}`}>
    {showStatus ? <ActionStatusTrigger action={action} density={density} disabled={disabled} onClick={onOpenStatus} /> : null}
    {showSchedule && (showUnscheduled || action.scheduledFor) ? <span className={`action-signal action-schedule${!archived && action.scheduledFor && action.scheduledFor < today ? " overdue" : ""}`}><CalendarClock aria-hidden="true" />{schedule}</span> : null}
    {!archived && action.pinnedToToday ? <span className="action-signal action-pin-signal" title={t("Przypięte do Startu")}><Pin aria-hidden="true" />{t("Przypięte")}</span> : null}
    {showPriority && action.priority === "high" ? <span className="action-signal"><Flag aria-hidden="true" />{t("Wysoki priorytet")}</span> : null}
    {action.status === "blocked" && action.reviewOn ? <span className="action-signal action-review-signal"><CalendarDays aria-hidden="true" />{t("Sprawdź ponownie:")}{" "}{new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${action.reviewOn}T12:00:00Z`))}</span> : null}
    {density !== "detail" && action.status === "blocked" && action.blocker ? <span className="action-blocker-signal" title={action.blocker}><LockKeyhole aria-hidden="true" /><span><strong>{t("Blokada")}</strong>{action.blocker}</span></span> : null}
    {routineTitle ? <span className="action-signal action-routine-signal"><Repeat2 aria-hidden="true" />{routineTitle}</span> : null}
  </div>;
}
