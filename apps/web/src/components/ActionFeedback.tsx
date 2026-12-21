import { t } from "../i18n/language";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Archive, ArrowUpRight, Check, CircleCheck, Info, LockKeyhole, RotateCcw, X } from "lucide-react";
import { Button } from "./ui";
import { ActionFeedbackContext, actionStatusFeedbackEvent, type ActionFeedbackEvent, type ActionFeedbackValue, type UndoNoticeInput } from "./action-feedback-context";
import { describeMutationError } from "../lib/mutationError";
import "./action-feedback.css";

const EXIT_DURATION_MS = 240;

function retainActionableNotices(notices: UndoNotice[]) {
  return notices.filter((notice) => notice.working || notice.undo || notice.action || notice.error || notice.event === "error");
}

const noticePresentation = {
  saved: { label: t("Zapisano"), Icon: Check, tone: "success" },
  changed: { label: t("Zmieniono"), Icon: Info, tone: "info" },
  completed: { label: t("Ukończono"), Icon: CircleCheck, tone: "success" },
  blocked: { label: t("Blokada"), Icon: LockKeyhole, tone: "warning" },
  archived: { label: t("Archiwum"), Icon: Archive, tone: "info" },
  undone: { label: t("Cofnięto"), Icon: RotateCcw, tone: "info" },
  error: { label: t("Błąd operacji"), Icon: AlertCircle, tone: "error" },
  undoError: { label: t("Błąd cofania"), Icon: AlertCircle, tone: "error" },
} as const;

interface UndoNotice extends Omit<UndoNoticeInput, "undo" | "event"> {
  id: string;
  event: ActionFeedbackEvent | "undone" | "error";
  undo?: UndoNoticeInput["undo"];
  expiresAt: number;
  durationMs: number;
  dismissedAt?: number;
  working: boolean;
  error?: string;
  actionStatusChange?: boolean;
  focusUndo?: boolean;
  superseded?: boolean;
}

export function ActionFeedbackProvider({ children }: { children: ReactNode }) {
  const interacting = useRef(new Set<string>());
  const lastTick = useRef(Date.now());
  const [now, setNow] = useState(Date.now);
  const [notices, setNotices] = useState<UndoNotice[]>([]);

  useEffect(() => {
    for (const id of interacting.current) {
      if (!notices.some((notice) => notice.id === id && (!notice.superseded || notice.error))) {
        interacting.current.delete(id);
      }
    }
  }, [notices]);

  useEffect(() => {
    if (!notices.length) return;
    lastTick.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastTick.current;
      lastTick.current = now;
      setNow(now);
      setNotices((current) => current.flatMap((notice) => {
        if (notice.dismissedAt !== undefined) {
          if (now - notice.dismissedAt < EXIT_DURATION_MS) return [notice];
          return [];
        }
        if (notice.error || notice.event === "error") return [notice];
        if (notice.working || interacting.current.has(notice.id)) return [{ ...notice, expiresAt: notice.expiresAt + elapsed }];
        return [notice.expiresAt > now ? notice : { ...notice, dismissedAt: now }];
      }));
    }, 100);
    return () => window.clearInterval(timer);
  }, [notices.length]);

  const value = useMemo<ActionFeedbackValue>(() => ({
    notifyUndo(input) {
      const durationMs = input.durationMs ?? 8_000;
      setNotices((current) => [...retainActionableNotices(current), { ...input, durationMs, event: input.event ?? "changed", id: crypto.randomUUID(), expiresAt: Date.now() + durationMs, working: false }]);
    },
    notifyActionStatus({ status, ...input }) {
      const durationMs = input.durationMs ?? (input.undo ? 8_000 : 5_000);
      const notice: UndoNotice = {
        ...input,
        durationMs,
        event: input.event ?? actionStatusFeedbackEvent(status),
        id: crypto.randomUUID(),
        expiresAt: Date.now() + durationMs,
        working: false,
        actionStatusChange: true,
      };
      setNotices((current) => [
        ...retainActionableNotices(current).flatMap((item) => {
          if (!item.actionStatusChange) return [item];
          if (item.dismissedAt === undefined && (item.working || item.error)) {
            return [{ ...item, superseded: true }];
          }
          return [];
        }),
        notice,
      ]);
    },
    notifySuccess(message, action) {
      const durationMs = action ? 12_000 : 5_000;
      const id = crypto.randomUUID();
      setNotices((current) => [...retainActionableNotices(current), { message, action, durationMs, event: "saved", id, expiresAt: Date.now() + durationMs, working: false }]);
      return () => setNotices(current => current.filter(notice => notice.id !== id));
    },
    notifyError(message) {
      setNotices((current) => [...retainActionableNotices(current).filter((notice) => notice.event !== "error" || notice.message !== message), { message, durationMs: 0, event: "error", id: crypto.randomUUID(), expiresAt: Number.POSITIVE_INFINITY, working: false }]);
    }
  }), []);

  const dismiss = (id: string) => {
    interacting.current.delete(id);
    setNotices((current) => current.map((notice) => notice.id === id && notice.dismissedAt === undefined ? { ...notice, dismissedAt: Date.now() } : notice));
  };
  const undo = async (notice: UndoNotice) => {
    if (!notice.undo || notice.working) return;
    setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, working: true, error: undefined } : item));
    try {
      await notice.undo();
      interacting.current.delete(notice.id);
      const id = crypto.randomUUID();
      const durationMs = 5_000;
      setNotices((current) => {
        const remaining = retainActionableNotices(current);
        const original = remaining.find((item) => item.id === notice.id && item.dismissedAt === undefined);
        if (!original) return current;
        const others = remaining.filter((item) => item.id !== notice.id);
        if (original.superseded) return others;
        return [...others, { id, event: "undone", message: t("Przywrócono stan sprzed zmiany."), durationMs, expiresAt: Date.now() + durationMs, working: false }];
      });
    } catch (caught) {
      const message = describeMutationError(caught, t("Nie udało się cofnąć operacji."));
      setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, working: false, error: message, expiresAt: Number.POSITIVE_INFINITY } : item));
    }
  };

  return (
    <ActionFeedbackContext.Provider value={value}>
      {children}
      <div className="undo-stack" aria-live="polite" aria-label={t("Wyniki operacji")}>
        {notices.map((notice) => {
          if (notice.superseded && !notice.error) return null;
          const { label, Icon, tone } = noticePresentation[notice.error ? "undoError" : notice.event];
          const isError = tone === "error";
          const remaining = Math.max(0, Math.min(1, (notice.expiresAt - now) / Math.max(1, notice.durationMs)));
          return (
            <div className="undo-notice-slot" data-leaving={notice.dismissedAt !== undefined || undefined} inert={notice.dismissedAt !== undefined} key={notice.id}>
              <div className="undo-notice-clip">
                <section
                  className={`undo-notice undo-notice-${tone}`}
                  role={isError ? "alert" : "status"}
                  onPointerEnter={() => interacting.current.add(notice.id)}
                  onPointerLeave={(event) => { if (!event.currentTarget.contains(document.activeElement)) interacting.current.delete(notice.id); }}
                  onFocus={() => interacting.current.add(notice.id)}
                  onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) interacting.current.delete(notice.id); }}
                >
                  <span className="undo-notice-icon" aria-hidden="true"><Icon /></span>
                  <div className="undo-notice-copy">
                    <span className="sr-only">{label}</span>
                    <strong>{notice.message}</strong>
                    {notice.error && <small>{t("Cofnięcie nie powiodło się:")}{" "}{notice.error}</small>}
                  </div>
                  {notice.undo || notice.action ? <div className="undo-notice-actions" data-multiple={Boolean(notice.undo && notice.action) || undefined}>
                    {notice.undo ? <Button variant="ghost" autoFocus={notice.focusUndo} loading={notice.working} onClick={() => void undo(notice)}><RotateCcw aria-hidden="true" />{t("Cofnij")}</Button> : null}
                    {notice.action ? <Button variant="ghost" onClick={() => { void notice.action?.onClick(); dismiss(notice.id); }}>{notice.action.label}<ArrowUpRight aria-hidden="true" /></Button> : null}
                  </div> : null}
                  <button type="button" className="icon-button undo-notice-close" aria-label={t("Zamknij komunikat")} onClick={() => dismiss(notice.id)}><X aria-hidden="true" /></button>
                  {!isError ? <span className="undo-notice-progress" aria-hidden="true"><span style={{ transform: `scaleX(${remaining})` }} /></span> : null}
                </section>
              </div>
            </div>
          );
        })}
      </div>
    </ActionFeedbackContext.Provider>
  );
}
