import { useId, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import "./detail-surface.css";

export function DetailSummary({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <summary className="detail-summary"><Icon aria-hidden="true" />{children}<ChevronDown aria-hidden="true" /></summary>;
}

export function DetailSurface({ title, titleAction, metadata, children, aside }: {
  title: string;
  titleAction?: ReactNode;
  metadata?: ReactNode;
  children: ReactNode;
  aside: ReactNode;
}) {
  const titleId = useId();
  const heading = <h1 id={titleId}>{title}</h1>;
  return <section className="detail-surface" aria-labelledby={titleId}>
    <header className="detail-surface-header">
      {titleAction ? <div className="detail-surface-title-row">{heading}{titleAction}</div> : heading}
      {metadata}
    </header>
    <div className="detail-surface-body">
      <div className="detail-surface-main">{children}</div>
      <aside className="detail-surface-aside">{aside}</aside>
    </div>
  </section>;
}
