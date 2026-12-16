import { t } from "../i18n/language";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { CreationDialog } from "./CreationForm";

/** The same editor stays in a desktop column or the existing mobile dialog. */
export function InboxProcessingSurface({ desktop, open, title, busy, focusKey, focusOnOpen, onClose, onBack, idle, children }: {
  desktop: boolean;
  open: boolean;
  title: string;
  busy: boolean;
  focusKey: string;
  focusOnOpen: boolean;
  onBack?: () => void;
  onClose: () => void;
  idle: ReactNode;
  children: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (desktop && focusKey && focusOnOpen) headingRef.current?.focus({ preventScroll: true });
  }, [desktop, focusKey, focusOnOpen]);

  if (!desktop) return <CreationDialog className="inbox-dialog quick-add-library-modal" initialFocus="none" headingAction={onBack && <button className="icon-button inbox-back" disabled={busy} aria-label={t("Wróć do decyzji")} onClick={onBack}><ArrowLeft /></button>} open={open} closeDisabled={busy} title={title} onClose={onClose}>{children}</CreationDialog>;
  return <aside className="inbox-processing-panel creation-dialog" id="inbox-processing-panel" aria-label={t("Przetwarzanie wpisu")} aria-busy={busy}>
    <header className="inbox-processing-heading"><h2 ref={headingRef} tabIndex={-1}>{title}</h2>{focusKey ? <button type="button" className="icon-button" aria-label={t("Zamknij przetwarzanie wpisu")} title={t("Zamknij (Esc)")} disabled={busy} onClick={onClose}><X aria-hidden="true" /></button> : null}</header>
    {open ? children : idle}
  </aside>;
}
