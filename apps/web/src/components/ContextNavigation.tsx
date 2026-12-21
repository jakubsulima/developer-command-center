import { useState } from "react";
import { Modal } from "./Modal";
import { language, t } from "../i18n/language";
import { ArrowLeft, ChevronRight, Route } from "lucide-react";
import { Link, useLocation, useNavigate, type LinkProps } from "react-router-dom";
import {
  breadcrumbsForPage,
  rememberNavigationState,
  readNavigationBreadcrumbs,
  readNavigationState,
  type NavigationBreadcrumb,
  type NavigationState
} from "../domain/navigation";

export function ContextNavigation({ current, fallbackBreadcrumbs, fallbackReturnTo, fallbackReturnLabel, showBack = false, compact = false, includeCurrent = false }: {
  current: NavigationBreadcrumb;
  fallbackBreadcrumbs: NavigationBreadcrumb[];
  fallbackReturnTo: string;
  fallbackReturnLabel: string;
  showBack?: boolean | "outside-trail";
  includeCurrent?: boolean;
  compact?: boolean;
}) {
  const [pathOpen, setPathOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = readNavigationState(location.state);
  const parentBreadcrumbs = readNavigationBreadcrumbs(location.state);
  const breadcrumbs = breadcrumbsForPage(location.state, fallbackBreadcrumbs, current);
  // The page heading already names the current entity. Keep the trail focused
  // on its ancestors so the same title is not shown twice.
  const lastBreadcrumb = breadcrumbs.at(-1);
  const ancestors = lastBreadcrumb?.to === current.to && lastBreadcrumb?.label === current.label ? breadcrumbs.slice(0, -1) : breadcrumbs;
  const trail = includeCurrent ? breadcrumbs : ancestors;
  const firstVisible = Math.max(0, trail.length - 3);
  const visible = trail.slice(firstVisible);
  const nestedParent = parentBreadcrumbs && parentBreadcrumbs.length > 1 ? parentBreadcrumbs.at(-2) : undefined;
  const returnTo = navigation?.returnTo ?? nestedParent?.to ?? fallbackReturnTo;
  const returnLabel = navigation?.returnLabel ?? nestedParent?.label ?? fallbackReturnLabel;
  const showReturn = showBack === "outside-trail" ? !visible.some((breadcrumb) => breadcrumb.to === returnTo) : showBack;

  const goBack = () => navigate(returnTo, navigation ? { state: { language, navigationRestore: { sourceCardId: navigation.sourceCardId, scrollY: navigation.scrollY }, breadcrumbs: navigation.breadcrumbs } } : undefined);

  if (compact) {
    const parent = ancestors.at(-1);
    const target = showReturn || !parent?.to ? { label: returnLabel, to: returnTo } : parent;
    return <nav className="context-navigation compact-path" aria-label={t("Ścieżka kontekstu")}>
      <Link className="compact-path-parent" to={target.to ?? returnTo}
        state={{ language, breadcrumbs: showReturn ? navigation?.breadcrumbs : ancestors, navigationRestore: navigation ? { sourceCardId: navigation.sourceCardId, scrollY: navigation.scrollY } : undefined }}>
        <ArrowLeft aria-hidden="true" /><span>{target.label}</span>
      </Link>
      {(trail.length > 2 || showReturn) && <button type="button" className="icon-button" aria-label={t("Pokaż pełną ścieżkę")} aria-haspopup="dialog" onClick={() => setPathOpen(true)}><Route aria-hidden="true" /></button>}
      <Modal open={pathOpen} title={t("Ścieżka kontekstu")} onClose={() => setPathOpen(false)}>
        <ol className="compact-path-list">
          {trail.map((crumb, index) => <li key={index}>
            {crumb.to && crumb.to !== current.to
              ? <Link to={crumb.to} state={{ language, breadcrumbs: trail.slice(0, index + 1) }} onClick={() => setPathOpen(false)}>{crumb.label}</Link>
              : <span aria-current={crumb.to === current.to ? "page" : undefined}>{crumb.label}</span>}
          </li>)}
        </ol>
      </Modal>
    </nav>;
  }

  return <nav className={`context-navigation${showReturn ? " context-navigation-with-back" : ""}`} aria-label={t("Ścieżka kontekstu")}>
    {showReturn ? <button className="back-link context-navigation-back" type="button" onClick={goBack} aria-label={returnLabel}><ArrowLeft /><span>{returnLabel}</span></button> : null}
    <ol className="context-breadcrumbs">
      {firstVisible > 0 ? <li><span className="context-breadcrumb-ellipsis" aria-label={t("Pominięte poziomy")}>…</span></li> : null}
      {visible.map((breadcrumb, index) => {
        const trailIndex = firstVisible + index;
        const isCurrent = breadcrumb.to === current.to && breadcrumb.label === current.label;
        return <li key={`${breadcrumb.label}-${trailIndex}`}>
          {trailIndex > 0 ? <ChevronRight aria-hidden="true" /> : null}
          {isCurrent || !breadcrumb.to ? <span aria-current={isCurrent ? "page" : undefined}>{breadcrumb.label}</span> : <Link to={breadcrumb.to} state={{ language, breadcrumbs: trail.slice(0, trailIndex + 1), navigationRestore: navigation ? { sourceCardId: navigation.sourceCardId, scrollY: navigation.scrollY } : undefined }}>{breadcrumb.label}</Link>}
        </li>;
      })}
    </ol>
  </nav>;
}

function navigationStateForChild({ breadcrumbs, returnTo, returnLabel, sourceCardId }: {
  breadcrumbs: NavigationBreadcrumb[];
  returnTo: string;
  returnLabel: string;
  sourceCardId?: string;
}): NavigationState {
  return { breadcrumbs, returnTo, returnLabel, sourceCardId, language, scrollY: typeof window === "undefined" ? undefined : window.scrollY };
}

export function NavigationLink({ to, breadcrumbs, returnTo, returnLabel, sourceCardId, children, onClick, ...props }: Omit<LinkProps, "to"> & {
  to: string;
  breadcrumbs: NavigationBreadcrumb[];
  returnTo: string;
  returnLabel: string;
  sourceCardId?: string;
}) {
  const navigate = useNavigate();
  return <Link {...props} to={to} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const state = navigationStateForChild({ breadcrumbs, returnTo, returnLabel, sourceCardId });
    rememberNavigationState(state);
    navigate(to, { state });
  }}>{children}</Link>;
}
