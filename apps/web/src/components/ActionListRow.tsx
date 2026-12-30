import { type ComponentPropsWithoutRef, type MouseEventHandler, type ReactNode, type RefCallback } from "react";
import { navigationCardId, type NavigationBreadcrumb } from "../domain/navigation";
import type { GoalAction } from "../domain/types";
import { ActionSignals } from "./ActionSignals";
import { ActionStatusToggle } from "./ActionStatusControls";
import { NavigationLink } from "./ContextNavigation";
import { useActionStatusPress } from "./useActionStatusPress";
import "./workspace-list.css";
import "./action-list-row.css";

export function ActionListRow({
  as: Row = "li", action, navigation, resumeFocus, cardId = navigationCardId("action", action.id),
  timeZone, today, routineTitle, onOpenStatus, onToggleComplete, busy, showUnscheduled, showSchedule, showPriority, showPin,
  linkLabel, onTitleClick, context, eyebrow, indicator, description, tools, children, className = "", ...props
}: ComponentPropsWithoutRef<"section"> & {
  as?: "li" | "div" | "section";
  ref?: RefCallback<HTMLElement>;
  action: GoalAction;
  navigation: { breadcrumbs: NavigationBreadcrumb[]; returnTo: string; returnLabel: string };
  cardId?: string;
  timeZone: string;
  today: string;
  routineTitle?: string;
  onOpenStatus?: () => void;
  onToggleComplete?: (keyboardTrigger?: HTMLButtonElement) => void;
  busy?: boolean;
  showUnscheduled?: boolean;
  showSchedule?: boolean;
  showPriority?: boolean;
  showPin?: boolean;
  resumeFocus?: boolean;
  linkLabel?: string;
  onTitleClick?: MouseEventHandler<HTMLAnchorElement>;
  context?: { label: string; to?: string };
  eyebrow?: ReactNode;
  indicator?: ReactNode;
  description?: string;
  tools?: ReactNode;
}) {
  const pressHandlers = useActionStatusPress(onOpenStatus, busy);
  return <Row {...props} className={`action-list-row ${action.status} ${className}`} data-action-id={action.id} data-navigation-card-id={cardId} tabIndex={-1}
    {...pressHandlers}>
    {onToggleComplete && onOpenStatus ? <span className="action-list-row-status">
      <ActionStatusToggle action={action} disabled={busy} onToggleComplete={onToggleComplete} onOpenStatus={onOpenStatus} />
    </span> : null}
    <div className="action-list-row-copy">
      {eyebrow}
      <NavigationLink className="action-list-row-title" to={`/actions/${encodeURIComponent(action.id)}${resumeFocus ? "?focus=1" : ""}`} {...navigation} sourceCardId={cardId} aria-label={linkLabel} onClick={onTitleClick}>
        <strong>{action.title}</strong>
      </NavigationLink>
      {indicator}
      {context ? <small className="action-list-row-context">
        {context.to ? <NavigationLink to={context.to} {...navigation} sourceCardId={cardId}>{context.label}</NavigationLink> : context.label}
      </small> : null}
      <ActionSignals action={action} timeZone={timeZone} today={today} routineTitle={routineTitle} showStatus={!onOpenStatus} showUnscheduled={showUnscheduled} showSchedule={showSchedule} showPriority={showPriority} showPin={showPin} />
      {description ? <small className="action-list-row-description">{description}</small> : null}
      {children}
    </div>
    {tools ? <div className="action-list-row-tools">{tools}</div> : null}
  </Row>;
}
