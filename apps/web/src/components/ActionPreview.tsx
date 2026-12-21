import { t } from "../i18n/language";
import { useStore } from "../app/useStore";
import { resolveActionContext, describeActionContext } from "../domain/actionContext";
import { actionDescription, actionPrimaryStep, resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { navigationCardId } from "../domain/navigation";
import type { GoalAction } from "../domain/types";
import { ActionSignals } from "./ActionSignals";
import { ActionChecklist } from "./ActionChecklist";
import { NavigationLink } from "./ContextNavigation";
import { Button } from "./ui";
import { PreviewPanel } from "./PreviewPanel";

export function ActionPreview({ action, today, returnTo, busy, error, onClose, onOpenStatus, onReopen, onRetry }: {
  action: GoalAction;
  today: string;
  returnTo: string;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onOpenStatus: () => void;
  onReopen: () => void;
  onRetry: () => void;
}) {
  const { state } = useStore();
  const context = resolveActionContext(action, state);
  const breadcrumbs = [{ label: t("Działania"), to: returnTo }];
  const sourceCardId = navigationCardId("action", action.id);
  const knowledgeIds = new Set(state.knowledgeLinks.filter((link) => link.actionId === action.id).map((link) => link.knowledgeItemId));
  const knowledge = state.knowledge.filter((item) => knowledgeIds.has(item.id) && !item.archivedAt && !item.trashedAt);
  const description = actionDescription(action);
  const step = actionPrimaryStep(action);

  return <PreviewPanel id="action-preview" className="actions-preview" label={t("Podgląd Działania")} title={action.title} focusKey={action.id} onClose={onClose}>
    <ActionSignals action={action} today={today} timeZone={state.workspaceTimezone} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates, t("Rutyna"))} density="detail" showUnscheduled={false} showPriority disabled={busy} onOpenStatus={onOpenStatus} />
    <div className="actions-preview-context">{context.to !== "/" ? <NavigationLink to={context.to} breadcrumbs={breadcrumbs} returnTo={returnTo} returnLabel={t("Wszystkie Działania")} sourceCardId={sourceCardId}>{describeActionContext(context)}</NavigationLink> : describeActionContext(context)}</div>
    {action.status === "blocked" ? <section className="actions-preview-blocker"><h3>{t("Co blokuje Działanie?")}</h3><p>{action.blocker || t("Nie podano powodu.")}</p></section> : null}
    {description && <section className="actions-preview-description"><h3>{t("Opis")}</h3><p>{description}</p></section>}
    {action.checklist.length ? <section><h3>{t("Lista kroków")}</h3><ActionChecklist key={action.id} action={action} busy={busy} /></section> : null}
    {knowledge.length ? <section><h3>{t("Powiązana Wiedza")}</h3><ul className="actions-preview-knowledge">{knowledge.map((item) => <li key={item.id}><NavigationLink to={`/knowledge/${encodeURIComponent(item.id)}`} breadcrumbs={breadcrumbs} returnTo={returnTo} returnLabel={t("Wszystkie Działania")} sourceCardId={sourceCardId}>{item.title}</NavigationLink></li>)}</ul></section> : null}
    {error ? <p className="inline-mutation-error" role="alert">{error} <button type="button" onClick={onRetry}>{t("Spróbuj ponownie")}</button></p> : null}
    <div className="actions-preview-footer">
      {step === "reopen" && <Button disabled={busy} onClick={onReopen}>{t("Wznów działanie")}</Button>}
      {step === "resolve" ? <Button variant="primary" disabled={busy} onClick={onOpenStatus}>{t("Rozwiąż blokadę")}</Button> : null}
      <NavigationLink className="button button-secondary" to={`/actions/${encodeURIComponent(action.id)}`} breadcrumbs={breadcrumbs} returnTo={returnTo} returnLabel={t("Wszystkie Działania")} sourceCardId={sourceCardId}>{t("Otwórz pełny widok")}</NavigationLink>
    </div>
  </PreviewPanel>;
}
