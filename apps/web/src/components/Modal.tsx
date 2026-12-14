import { t } from "../i18n/language";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { DialogContent } from "./ui/dialog";

type InitialFocus = "first" | "input" | "none";

type ViewportMetrics = { height: number; offsetTop: number };

function readViewportMetrics(): ViewportMetrics {
  const viewport = window.visualViewport;
  return {
    height: Math.round(viewport?.height ?? window.innerHeight),
    offsetTop: Math.round(viewport?.offsetTop ?? 0)
  };
}

function isFocusable(element: HTMLElement) {
  if (element.matches(":disabled")) return false;
  if (element.hasAttribute("hidden") || element.getAttribute("aria-hidden") === "true") return false;
  // The summary is the control that opens a closed details section. Its
  // descendants remain hidden, but the summary itself must stay tabbable.
  const closedDetails = element.closest("details:not([open])");
  if (closedDetails && (closedDetails.querySelector(":scope > summary") !== element || closedDetails.parentElement?.closest("details:not([open])"))) return false;
  let current: HTMLElement | null = element;
  while (current) {
    if (current.hasAttribute("hidden") || current.getAttribute("aria-hidden") === "true") return false;
    const styles = window.getComputedStyle(current);
    if (styles.display === "none" || styles.visibility === "hidden") return false;
    current = current.parentElement;
  }
  return true;
}

export function Modal({ open, title, ariaLabel, onClose, children, role = "dialog", closeOnBackdrop = true, closeDisabled = false, className, backdropClassName, scrollLock = "body", initialFocus = "first", initialFocusSelector, exitDurationMs = 0, showHeader = true, headingAction, onEscape }: { open: boolean; title: string; ariaLabel?: string; onClose: () => void; children: ReactNode; role?: "dialog" | "alertdialog"; closeOnBackdrop?: boolean; closeDisabled?: boolean; className?: string; backdropClassName?: string; scrollLock?: "body" | "viewport"; initialFocus?: InitialFocus; initialFocusSelector?: string; exitDurationMs?: number; showHeader?: boolean; headingAction?: ReactNode; onEscape?: () => boolean }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;
  const [present, setPresent] = useState(open);
  const [closing, setClosing] = useState(false);
  const [viewportMetrics, setViewportMetrics] = useState<ViewportMetrics>(() => readViewportMetrics());
  const closeDisabledRef = useRef(closeDisabled);
  const titleId = useId();
  onCloseRef.current = onClose;
  closeDisabledRef.current = closeDisabled;

  useEffect(() => {
    if (!open) return;
    // Safari pans the visual viewport during focus. Follow its geometry, but
    // only reveal fields after focus/resize settles, never in response to pan.
    const dialog = dialogRef.current;
    let timeout = 0;
    const revealField = () => {
      const field = document.activeElement;
      const body = dialog?.querySelector<HTMLElement>("[data-modal-scroll-body]");
      if (!(field instanceof HTMLElement) || !body?.contains(field)) return;
      const fieldRect = field.getBoundingClientRect();
      const bodyRect = body.getBoundingClientRect();
      const top = bodyRect.top + 12;
      const bottom = bodyRect.bottom - 12;
      if (bottom <= top) return;
      // Let the browser manage the caret inside a textarea taller than the body.
      if (fieldRect.height > bottom - top && fieldRect.top < bottom && fieldRect.bottom > top) return;
      if (fieldRect.top < top) body.scrollTop += fieldRect.top - top;
      else if (fieldRect.bottom > bottom) body.scrollTop += fieldRect.bottom - bottom;
    };
    const scheduleReveal = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(revealField, 160);
    };
    // A deliberate swipe takes priority over automatic focus correction.
    const cancelReveal = () => window.clearTimeout(timeout);
    scheduleReveal();
    dialog?.addEventListener("focusin", scheduleReveal);
    dialog?.addEventListener("touchmove", cancelReveal, { passive: true });
    return () => {
      cancelReveal();
      dialog?.removeEventListener("focusin", scheduleReveal);
      dialog?.removeEventListener("touchmove", cancelReveal);
    };
  }, [open, viewportMetrics.height]);

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    if (trigger instanceof HTMLElement && trigger !== document.body && !dialogRef.current?.contains(trigger)) previousFocusRef.current = trigger;
    // Capture the page position before changing overflow can clamp it.
    const scrollY = window.scrollY;
    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousRootOverscroll = root.style.overscrollBehavior;
    root.style.overflow = "hidden";
    root.style.overscrollBehavior = "none";
    const bodyStyle = document.body.style;
    const previousBody = {
      overflow: bodyStyle.overflow,
      overscrollBehavior: bodyStyle.overscrollBehavior,
      position: bodyStyle.position,
      top: bodyStyle.top,
      width: bodyStyle.width
    };
    if (scrollLock === "body") {
      Object.assign(bodyStyle, { overflow: "hidden", overscrollBehavior: "none", position: "fixed", top: `-${scrollY}px`, width: "100%" });
    }
    const inerted: Array<{ element: HTMLElement; value: boolean }> = [];
    const backdrop = dialogRef.current?.closest<HTMLElement>("[data-modal-backdrop]");
    const parent = backdrop?.parentElement;
    for (const element of parent ? Array.from(parent.children) : []) {
      if (element instanceof HTMLElement && element !== backdrop && !element.matches("[data-modal-backdrop]")) {
        inerted.push({ element, value: element.inert });
        element.inert = true;
      }
    }
    const viewport = window.visualViewport;
    const updateViewport = () => setViewportMetrics(readViewportMetrics());
    updateViewport();
    window.addEventListener("resize", updateViewport);
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    return () => {
      root.style.overflow = previousRootOverflow;
      root.style.overscrollBehavior = previousRootOverscroll;
      if (scrollLock === "body") Object.assign(bodyStyle, previousBody);
      inerted.forEach(({ element, value }) => { element.inert = value; });
      if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
      window.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
    };
  }, [open, scrollLock]);
  useEffect(() => {
    if (open) {
      setPresent(true);
      setClosing(false);
      return;
    }
    if (!present || exitDurationMs <= 0 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setPresent(false);
      setClosing(false);
      return;
    }
    setClosing(true);
    const timeout = window.setTimeout(() => {
      setPresent(false);
      setClosing(false);
    }, exitDurationMs);
    return () => window.clearTimeout(timeout);
  }, [exitDurationMs, open, present]);
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (event.defaultPrevented) return;
        event.preventDefault();
        if (closeDisabledRef.current || onEscapeRef.current?.()) return;
        const targetDetails = event.target instanceof Element && dialogRef.current?.contains(event.target) ? event.target.closest<HTMLDetailsElement>("details[open]") : null;
        const openDetails = targetDetails ?? dialogRef.current?.querySelector<HTMLDetailsElement>(".quick-add-type-picker[open]");
        if (openDetails) {
          openDetails.removeAttribute("open");
          openDetails.querySelector<HTMLElement>(":scope > summary")?.focus({ preventScroll: true });
          return;
        }
        if (closeOnBackdrop && !closeDisabledRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])')].filter(isFocusable);
      if (!focusable.length) return;
      const first = focusable[0]!;
      const last = focusable.at(-1)!;
      if (document.activeElement === dialogRef.current || !dialogRef.current.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first).focus({ preventScroll: true }); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus({ preventScroll: true }); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus({ preventScroll: true }); }
    };
    document.addEventListener("keydown", handler);
    const frame = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.contains(document.activeElement)) return;
      const target = initialFocusSelector && dialog.querySelector<HTMLElement>(initialFocusSelector);
      if (target && isFocusable(target)) { target.focus({ preventScroll: true }); return; }
      if (initialFocus === "none") { dialog.focus({ preventScroll: true }); return; }
      // Prefer the interaction model over a width breakpoint. The narrow
      // fallback covers embedded mobile browsers that do not expose pointer
      // capabilities to automation or standalone webviews.
      const isTouchViewport = navigator.maxTouchPoints > 0 || window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth <= 767;
      if (isTouchViewport) {
        dialog.focus({ preventScroll: true });
        return;
      }
      const preferred = initialFocus === "input" ? dialog.querySelector<HTMLElement>('input:not([disabled])') : null;
      const field = [...dialog.querySelectorAll<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])')].find(isFocusable);
      const fallback = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], summary, [tabindex]:not([tabindex="-1"])')].find(isFocusable);
      (preferred && isFocusable(preferred) ? preferred : field ?? fallback)?.focus({ preventScroll: true });
      if (!preferred && !field && !fallback) dialog.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handler);
      const previousFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      previousFocus?.focus({ preventScroll: true });
    };
  }, [closeOnBackdrop, initialFocus, initialFocusSelector, open]);

  if (!open && (exitDurationMs <= 0 || !present)) return null;
  const dialogLabel = ariaLabel || (showHeader ? undefined : title);
  const backdropStyle = {
    "--modal-viewport-height": `${viewportMetrics.height}px`,
    "--modal-viewport-offset-top": `${viewportMetrics.offsetTop}px`
  } as CSSProperties;
  // Keep fixed overlays outside scrolling/clipping page containers.
  return createPortal(
    <div data-modal-backdrop className={`modal-backdrop${backdropClassName ? ` ${backdropClassName}` : ""}${closing ? " modal-backdrop-closing" : ""}`} role="presentation" aria-hidden={closing || undefined} style={backdropStyle} onFocusCapture={(event) => {
      if (!previousFocusRef.current && event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) previousFocusRef.current = event.relatedTarget;
    }} onMouseDown={(event) => event.target === event.currentTarget && closeOnBackdrop && !closeDisabled && onClose()}>
      <DialogContent ref={dialogRef} tabIndex={-1} className={`modal${className ? ` ${className}` : ""}`} role={role} aria-modal="true" {...(dialogLabel ? { "aria-label": dialogLabel } : { "aria-labelledby": titleId })} showClose={false}>
        {showHeader ? <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          {headingAction}
          <button className="icon-button" disabled={closeDisabled} onClick={onClose} aria-label={t("Zamknij okno")}><X /></button>
        </div> : null}
        {children}
      </DialogContent>
    </div>,
    document.body
  );
}
