import { useId, type ReactNode } from "react";
import "./detail-surface.css";

export function DetailSurface({ title, metadata, children, aside }: {
  title: string;
  metadata?: ReactNode;
  children: ReactNode;
  aside: ReactNode;
}) {
  const titleId = useId();
  return <section className="detail-surface" aria-labelledby={titleId}>
    <header className="detail-surface-header">
      <h1 id={titleId}>{title}</h1>
      {metadata}
    </header>
    <div className="detail-surface-body">
      <div className="detail-surface-main">{children}</div>
      <aside className="detail-surface-aside">{aside}</aside>
    </div>
  </section>;
}
