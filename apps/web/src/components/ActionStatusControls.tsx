import { useAuth } from "../auth/useAuth";
import { useMobileLayout } from "../hooks/useDesktopLayout";
import { t } from "../i18n/language";
import "./ActionStatusControls.css";
import "./action-form-dialog.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Beaker, ChevronDown, Circle, CircleCheck, CircleX, LoaderCircle, OctagonAlert, Pointer, Repeat2, SkipForward, type LucideIcon } from "lucide-react";
import { actionStatusLabels } from "../domain/labels";
import { describeActionOccurrence } from "../domain/actionPresentation";
import type { ActionStatus, GoalAction } from "../domain/types";
import { Modal } from "./Modal";
import { Button } from "./ui";

export type ProjectActionStatus = ActionStatus;
export type ActionStatusTarget = { action: GoalAction; menu?: boolean };

const standardStatusOptions: ProjectActionStatus[] = ["ready", "in_progress", "testing", "blocked", "completed", "cancelled"];
const statusIcons = {
  ready: Circle,
  in_progress: LoaderCircle,
  testing: Beaker,
  blocked: OctagonAlert,
  completed: CircleCheck,
  skipped: SkipForward,
  cancelled: CircleX
} satisfies Record<ActionStatus, LucideIcon>;
const statusHints: Record<ProjectActionStatus, string> = {
  ready: t("Można rozpocząć"),
  in_progress: t("Praca trwa"),
  testing: t("Rezultat jest sprawdzany"),
  blocked: t("Wymaga usunięcia przeszkody"),
  completed: t("Działanie wykonane"),
  skipped: t("Tylko to wystąpienie Rutyny"),
  cancelled: t("Nie będzie realizowane")
};

export function ActionOriginMarker({ action, verbose = false, routineTitle }: { action: GoalAction; verbose?: boolean; routineTitle?: string }) {
  if (!action.recurringTemplateId) return null;
  return <span className="action-origin-marker" title={t("To Działanie zostało utworzone przez Rutynę")}><Repeat2 aria-hidden="true" />{routineTitle ?? (verbose ? t("Wystąpienie Rutyny") : t("Z Rutyny"))}</span>;
}

export function ActionStatusTrigger({ action, disabled = false, density = "list", onClick }: { action: GoalAction; disabled?: boolean; density?: "compact" | "list" | "detail"; onClick?: () => void }) {
  const Icon = statusIcons[action.status];
  const className = `action-status-trigger action-status-${density} ${action.status}`;
  if (!onClick) return <span className={className}><Icon className="action-status-glyph" aria-hidden="true" /><span>{actionStatusLabels[action.status]}</span></span>;
  return <button type="button" className={className} disabled={disabled} aria-label={t("Zmień status: {0} — {1}", actionStatusLabels[action.status], action.title)} onClick={onClick}>
    <Icon className="action-status-glyph" aria-hidden="true" />
    <span>{actionStatusLabels[action.status]}</span><ChevronDown className="action-status-trigger-chevron" aria-hidden="true" />
  </button>;
}

const statusMenuExitDuration = 160;
function useStatusHintKey() {
  const { user } = useAuth();
  return user ? `command-status-discovered:${user.id}` : undefined;
}

function rememberStatusHint(statusHintKey: string) {
  try { localStorage.setItem(statusHintKey, "1"); }
  catch { /* The hint still expires when storage is disabled. */ }
}

export function ActionStatusHoldHint({ pending = false }: { pending?: boolean }) {
  const statusHintKey = useStatusHintKey();
  return statusHintKey ? <StatusHint pending={pending} key={statusHintKey} statusHintKey={statusHintKey} /> : null;
}

function StatusHint({ statusHintKey, pending }: { statusHintKey: string; pending: boolean }) {
  const mobile = useMobileLayout();
  const [discovered, setDiscovered] = useState(() => {
    try { return localStorage.getItem(statusHintKey) === "1"; }
    catch { return false; }
  });
  useEffect(() => {
    if (pending || discovered) return;
    rememberStatusHint(statusHintKey);
    const hide = () => setDiscovered(true);
    const timer = window.setTimeout(hide, 10_000);
    window.addEventListener(statusHintKey, hide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(statusHintKey, hide);
    };
  }, [discovered, pending, statusHintKey]);

  if (discovered) return null;
  return <p className="action-status-hold-hint" style={pending ? { visibility: "hidden" } : undefined}><Pointer aria-hidden="true" />{mobile ? t("Dotknij kółka, aby ukończyć. Przytrzymaj je, aby zmienić status.") : t("Kliknij kółko, aby ukończyć. Przytrzymaj je lub użyj Shift+Enter, aby zmienić status.")}</p>;
}

export function ActionStatusToggle({ action, disabled, onToggleComplete, onOpenStatus }: {
  action: GoalAction;
  disabled?: boolean;
  onToggleComplete: (keyboardTrigger?: HTMLButtonElement) => void;
  onOpenStatus: () => void;
}) {
  const Icon = statusIcons[action.status];
  const label = `${action.status === "completed" ? t("Przywróć") : t("Ukończ")}: ${action.title}`;
  const hint = t("{0} Status: {1}. Przytrzymaj ikonę lub użyj Shift+Enter, aby zmienić status.", action.status === "completed" ? t("Przywróć jako otwarte.") : t("Oznacz jako ukończone."), actionStatusLabels[action.status]);
  const occurrence = describeActionOccurrence(action);

  return <button
    type="button"
    className={`action-status-trigger action-status-icon ${action.status}`}
    disabled={disabled}
    aria-label={occurrence ? `${label}, ${occurrence}` : label}
    aria-description={hint}
    aria-keyshortcuts="Shift+Enter"
    title={hint}
    onKeyDown={(event) => {
      if (event.key !== "Enter" || !event.shiftKey) return;
      event.preventDefault();
      if (!event.repeat) onOpenStatus();
    }}
    onClick={event => onToggleComplete(event.detail === 0 ? event.currentTarget : undefined)}
  >
    <span className="action-status-icon-face" aria-hidden="true">
      <Icon className="action-status-glyph" />
      <svg className="action-status-hold-ring" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" pathLength="100" /></svg>
    </span>
  </button>;
}

export function ActionStatusDialog({ action, open, busy, error, compact = false, initialView = "statuses", menu = false, onClose, onChange }: {
  action?: GoalAction;
  open: boolean;
  busy: boolean;
  error?: string;
  compact?: boolean;
  initialView?: "statuses" | "blocker";
  menu?: boolean;
  onClose: () => void;
  onChange: (status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => Promise<boolean> | boolean;
}) {
  if (!action || !open) return null;
  return <ActionStatusDialogContent key={`${action.id}:${initialView}`} action={action} busy={busy} error={error} compact={compact} initialView={initialView} menu={menu} onClose={onClose} onChange={onChange} />;
}

function ActionStatusDialogContent({ action, busy, error, compact, initialView, menu, onClose, onChange }: {
  action: GoalAction;
  busy: boolean;
  error?: string;
  compact: boolean;
  initialView: "statuses" | "blocker";
  menu?: boolean;
  onClose: () => void;
  onChange: (status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => Promise<boolean> | boolean;
}) {
  const statusHintKey = useStatusHintKey();
  useEffect(() => {
    if (!statusHintKey) return;
    rememberStatusHint(statusHintKey);
    window.dispatchEvent(new Event(statusHintKey));
  }, [statusHintKey]);
  const [editingBlocker, setEditingBlocker] = useState(initialView === "blocker");
  const [blocker, setBlocker] = useState(action.blocker ?? "");
  const [reviewOn, setReviewOn] = useState(action.reviewOn ?? "");
  const [statusBeforeChange, setStatusBeforeChange] = useState<ActionStatus>();
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const hasMenu = Boolean(menu && !editingBlocker);
  const statusOptions = action.recurringTemplateId
    ? [...standardStatusOptions.slice(0, 5), "skipped" as const, "cancelled" as const]
    : standardStatusOptions;

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const closeMenu = (afterClose: () => void) => {
    if (closeTimer.current !== undefined) return;
    if (!hasMenu || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      afterClose();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = undefined;
      setClosing(false);
      afterClose();
    }, statusMenuExitDuration);
  };

  const decide = async (status: ProjectActionStatus, nextBlocker?: string, nextReviewOn?: string | null) => {
    // Moving the current label can resize a row while the menu fades out.
    if (hasMenu) setStatusBeforeChange(action.status);
    if (await onChange(status, nextBlocker, nextReviewOn)) closeMenu(onClose);
    else setStatusBeforeChange(undefined);
  };

  const options = !editingBlocker && <div className={`action-status-options${hasMenu ? " action-status-menu-options" : ""}`} role="group" aria-label={t("Nowy status Działania")}>
    {statusOptions.map((status, index) => {
      const Icon = statusIcons[status];
      const current = (statusBeforeChange ?? action.status) === status;
      return <button type="button" className={`action-status-option ${status}`} aria-pressed={current} disabled={busy || closing || (current && status !== "blocked")} key={status}
        style={hasMenu ? { "--status-index": index } as CSSProperties : undefined}
        onClick={(event) => {
          if (closeTimer.current !== undefined) return;
          if (status === "blocked") {
            event.currentTarget.closest<HTMLElement>("[role='dialog']")?.focus({ preventScroll: true });
            closeMenu(() => setEditingBlocker(true));
          } else void decide(status);
        }}>
        <Icon className="action-status-glyph" aria-hidden="true" />
        <span>
          <strong>{actionStatusLabels[status]}</strong>
          {hasMenu && current ? <small aria-hidden="true">{t("Aktualny")}</small> : null}
          {!hasMenu ? <small>{statusHints[status]}</small> : null}
        </span>
        {current && !hasMenu ? <em>{t("Aktualny")}</em> : null}
      </button>;
    })}
  </div>;
  const statusError = error ? <p className="inline-mutation-error" role="alert">{error}</p> : null;

  return <Modal open closeDisabled={busy || closing} scrollLock={menu ? "viewport" : "body"} backdropClassName={hasMenu ? `action-status-menu-backdrop${closing ? " action-status-menu-closing" : ""}` : undefined} className={`action-form-dialog action-status-dialog${compact ? " compact" : ""}${action.recurringTemplateId ? " has-routine-origin" : ""}`} title={t("Zmień status Działania")} onClose={() => closeMenu(onClose)}>
    {hasMenu ? <div className="action-status-menu-content" data-modal-scroll-body>
      <p className="action-status-menu-subtitle">{action.title}</p>
      {options}{statusError}
    </div> : <div className="action-form-body" data-modal-scroll-body>
      <p className="modal-intro"><strong>{action.title}</strong>{action.recurringTemplateId ? <ActionOriginMarker action={action} verbose /> : null}</p>
      {editingBlocker ? <div className="action-status-blocker"><label className="field-label" htmlFor={`action-status-blocker-${action.id}`}>{t("Co blokuje to Działanie?")}</label><textarea id={`action-status-blocker-${action.id}`} rows={3} value={blocker} disabled={busy} onChange={(event) => setBlocker(event.target.value)} placeholder={t("Np. czekam na decyzję lub dostęp")} required /><label className="field-label" htmlFor={`action-status-review-${action.id}`}>{t("Sprawdź ponownie")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id={`action-status-review-${action.id}`} type="date" value={reviewOn} disabled={busy} onChange={(event) => setReviewOn(event.target.value)} /><p className="muted-copy">{t("To dzień powrotu do blokady, niezależny od terminu wykonania Działania.")}</p></div> : options}
      {statusError}
    </div>}
    {editingBlocker ? <div className="modal-actions"><Button disabled={busy} onClick={() => setEditingBlocker(false)}>{t("Wróć")}</Button><Button variant="primary" loading={busy} disabled={!blocker.trim()} onClick={() => void decide("blocked", blocker.trim(), reviewOn || null)}>{t("Zapisz blokadę")}</Button></div> : null}
  </Modal>;
}
