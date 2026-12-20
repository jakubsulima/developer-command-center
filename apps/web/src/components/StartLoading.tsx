export function StartLoading({ label }: { label: string }) {
  return <div className="app-shell start-loading" role="status">
    <span className="sr-only">{label}</span>
    <div className="sidebar" aria-hidden="true" />
    <div className="topbar" aria-hidden="true" />
    <div className="main-content" aria-hidden="true">
      <div className="page-heading start-page-heading"><span /></div>
      <div className="start-workspace">
        <div className="start-capture-link" />
        <div className="start-layout">
          <div className="start-section-heading"><span /></div>
          <div className="start-loading-card" />
          <div className="start-loading-row" />
        </div>
      </div>
    </div>
    <div className="bottom-nav" aria-hidden="true" />
  </div>;
}
