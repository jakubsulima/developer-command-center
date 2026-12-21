import { t } from "../i18n/language";
import { X } from "lucide-react";
import { Modal } from "./Modal";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

const widePreviewQuery = "(min-width: 1440px)";
const widePreview = () => window.matchMedia(widePreviewQuery).matches;
function subscribeToPreviewWidth(listener: () => void) {
  const media = window.matchMedia(widePreviewQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export function PreviewPanel({ id, label, title, focusKey, className, onClose, children }: {
  id: string;
  label: string;
  title: string;
  focusKey: string;
  className: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const wide = useSyncExternalStore(subscribeToPreviewWidth, widePreview, () => false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (wide) headingRef.current?.focus({ preventScroll: true });
  }, [focusKey, wide]);

  if (!wide) return <Modal open title={title} className={`${className}-dialog`} onClose={onClose}>
    <div id={id}>{children}</div>
  </Modal>;

  return <aside className={`desktop-preview ${className}`} id={id} aria-labelledby={`${id}-title`}>
    <div className="desktop-preview-toolbar"><span>{label}</span><button type="button" className="icon-button" aria-label={t("Zamknij {0}{1}", label[0].toLocaleLowerCase("pl"), label.slice(1))} title={t("Zamknij podgląd (Esc)")} onClick={onClose}><X aria-hidden="true" /></button></div>
    <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1}>{title}</h2>
    {children}
  </aside>;
}
