import { t } from "../i18n/language";
import { ProjectCategoryManager } from "../components/ProjectCategoryManager";
import "../components/ProjectCategories.css";
import { ProjectTypeManager } from "../components/ProjectTypeManager";
import { useMemo, useState, type CSSProperties } from "react";
import { Archive, Beaker, CalendarDays, ChevronDown, CircleAlert, CircleCheck, Clock3, FolderKanban, ListChecks, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { NavigationLink } from "../components/ContextNavigation";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { Badge, Button } from "../components/ui";
import { locationAddress } from "../domain/navigation";
import { useLocation, useSearchParams } from "react-router-dom";
import { projectListRows, type ProjectSignal } from "../domain/projectModule";
import { localDateForTimeZone } from "../domain/activity";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import "../components/workspace-list.css";
import "./projects-workspace.css";

function projectSignalText(signal: ProjectSignal) {
  if (signal.kind === "blocked") return t("{0} zablokowane", signal.counts.blockedActions);
  if (signal.kind === "overdue") return t("{0} zaległe", signal.counts.overdueActions);
  if (signal.kind === "today") return t("{0} na dziś", signal.counts.todayActions);
  return signal.label;
}

function ProjectSignalIcon({ signal }: { signal: ProjectSignal }) {
  if (signal.kind === "blocked" || signal.kind === "empty") return <CircleAlert aria-hidden="true" />;
  if (signal.kind === "overdue") return <Clock3 aria-hidden="true" />;
  if (signal.kind === "today" || signal.kind === "scheduled") return <CalendarDays aria-hidden="true" />;
  if (signal.kind === "testing") return <Beaker aria-hidden="true" />;
  if (signal.kind === "available") return <CircleCheck aria-hidden="true" />;
  return <ListChecks aria-hidden="true" />;
}

export function ProjectsPage() {
  const desktop = useDesktopLayout();
  const { state, setAreaVisibility } = useStore();
  const location = useLocation();
  const listAddress = locationAddress(location);
  const [params, setParams] = useSearchParams();
  const viewParam = params.get("view");
  const view = viewParam === "archived" || viewParam === "trashed" ? viewParam : "active";
  const setView = (nextView: typeof view) => {
    const next = new URLSearchParams(params);
    if (nextView === "active") next.delete("view");
    else next.set("view", nextView);
    setParams(next);
  };
  const today = localDateForTimeZone(useWorkspaceClock(), state.workspaceTimezone);
  const projects = useMemo(() => projectListRows(state, view, today), [state, view, today]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [grouped, setGrouped] = useState(true);
  const [manageTypes, setManageTypes] = useState(false);
  const [manageCategories, setManageCategories] = useState(false);
  const categories = state.projectCategories ?? [];
  const filteredProjects = projects.filter((project) => !categoryFilter || (categoryFilter === "uncategorized" ? !project.categoryIds?.length : project.categoryIds?.includes(categoryFilter)));
  const groups = grouped ? [...categories.filter((category) => !categoryFilter || category.id === categoryFilter).map((category) => ({ ...category, projects: filteredProjects.filter((project) => project.categoryIds?.includes(category.id)) })), ...(!categoryFilter || categoryFilter === "uncategorized" ? [{ id: "uncategorized", name: t("Bez kategorii"), color: "#94a3b8", projects: filteredProjects.filter((project) => !project.categoryIds?.length) }] : [])].filter((group) => group.projects.length).sort((left, right) => right.projects.length - left.projects.length) : [{ id: "all", name: "", color: "", projects: filteredProjects }];
  const closeCategoryMenu = (element: HTMLElement) => { element.closest("details")?.removeAttribute("open"); };
  const viewLabel = view === "active" ? t("Aktywne") : view === "archived" ? t("Archiwum") : t("Kosz");
  const selectedCategory = categoryFilter === "uncategorized" ? t("Bez kategorii") : categories.find((category) => category.id === categoryFilter)?.name;
  const viewSummary = t("Projekty w widoku: {0}{1}{2}", filteredProjects.length, grouped && groups.reduce((sum, group) => sum + group.projects.length, 0) > filteredProjects.length ? " (unikatowe)" : "", selectedCategory ? ` · ${selectedCategory}` : "");

  return <AppShell addAction={{ label: t("Nowy Projekt"), shortLabel: t("Projekt"), ariaLabel: t("Dodaj nowy Projekt"), quickAdd: { mode: "project", pinnedToToday: false, draftKey: "projects-list", projectCategoryIds: categoryFilter && categoryFilter !== "uncategorized" ? [categoryFilter] : [] } }}>
    <PageHeading className="project-page-heading" mobileTitle={t("Projekty")} title={t("Projekty")} eyebrow={viewSummary} action={!desktop ? <div className="project-heading-actions">
      <span className={`project-view-status project-view-status-${view}`} aria-label={t("Widok: {0}", viewLabel)}><span aria-hidden="true" />{viewLabel}</span>
      <details className="project-category-menu">
        <summary aria-label={t("Więcej opcji widoku")} title={t("Więcej opcji widoku")}><MoreHorizontal /><span className="sr-only">{t("Więcej opcji widoku")}</span></summary>
        <div className="project-options-popover">
          <label className="project-category-filter"><span>{t("Kategoria")}</span><span className="project-category-select"><select aria-label={t("Filtruj po kategorii")} value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); closeCategoryMenu(event.currentTarget); }}><option value="">{t("Wszystkie kategorie")}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}<option value="uncategorized">{t("Bez kategorii")}</option></select><ChevronDown aria-hidden="true" /></span></label>
          <div role="menu" aria-label={t("Opcje widoku projektów")}>
            <span className="project-menu-label">{t("Opcje widoku")}</span>
            <Button role="menuitemradio" aria-checked={view === "active"} aria-pressed={view === "active"} variant={view === "active" ? "primary" : "ghost"} onClick={(event) => { setView("active"); closeCategoryMenu(event.currentTarget); }}>{t("Aktywne")}</Button>
            <Button role="menuitemradio" aria-checked={view === "archived"} aria-pressed={view === "archived"} variant={view === "archived" ? "primary" : "ghost"} onClick={(event) => { setView("archived"); closeCategoryMenu(event.currentTarget); }}><Archive />{t("Archiwum")}</Button>
            <Button role="menuitemradio" aria-checked={view === "trashed"} aria-pressed={view === "trashed"} variant={view === "trashed" ? "primary" : "ghost"} onClick={(event) => { setView("trashed"); closeCategoryMenu(event.currentTarget); }}><Trash2 />{t("Kosz")}</Button>
            <div className="project-menu-separator" />
            <Button role="menuitemcheckbox" aria-checked={grouped} aria-pressed={grouped} variant={grouped ? "primary" : "ghost"} onClick={(event) => { setGrouped(!grouped); closeCategoryMenu(event.currentTarget); }}>{t("Grupuj kategoriami")}</Button>
            <Button role="menuitem" variant="ghost" onClick={event => { setManageTypes(true); closeCategoryMenu(event.currentTarget); }}>{t("Szablony projektów")}</Button>
            <Button role="menuitem" variant="ghost" onClick={(event) => { setManageCategories(true); closeCategoryMenu(event.currentTarget); }}>{t("Zarządzaj kategoriami")}</Button>
          </div>
        </div>
      </details>
    </div> : undefined} />
    <div className="projects-index" data-view={view}>
    {desktop ? <div className="projects-index-toolbar">
      <div className="projects-index-views" role="group" aria-label={t("Widok Projektów")}>
        <Button variant={view === "active" ? "primary" : "ghost"} aria-pressed={view === "active"} onClick={() => setView("active")}>{t("Aktywne")}</Button>
        <Button variant={view === "archived" ? "primary" : "ghost"} aria-pressed={view === "archived"} onClick={() => setView("archived")}><Archive />{t("Archiwum")}</Button>
        <Button variant={view === "trashed" ? "primary" : "ghost"} aria-pressed={view === "trashed"} onClick={() => setView("trashed")}><Trash2 />{t("Kosz")}</Button>
      </div>
      <label className="projects-index-category"><span>{t("Kategoria")}</span><select aria-label={t("Filtruj po kategorii")} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">{t("Wszystkie kategorie")}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}<option value="uncategorized">{t("Bez kategorii")}</option></select></label>
      <div className="projects-index-options"><Button variant="ghost" onClick={() => setManageTypes(true)}>{t("Szablony projektów")}</Button><Button variant="ghost" aria-pressed={grouped} onClick={() => setGrouped(!grouped)}>{t("Grupuj kategoriami")}</Button><Button variant="ghost" onClick={() => setManageCategories(true)}>{t("Zarządzaj kategoriami")}</Button></div>
    </div> : null}
    {groups.length ? groups.map((group) => <section className="project-category-section" key={group.id}
      style={grouped && group.id !== "uncategorized" ? { "--project-category-color": group.color } as CSSProperties : undefined}>
      {grouped ? <h2 className="project-category-heading">
        <span>{group.name}</span>
        <small>{group.projects.length}</small>
      </h2> : null}
      <div className="project-category-items">
      {group.projects.length ? <div className="project-list-columns" aria-hidden="true"><span>{t("Projekt")}</span><span>{view === "active" ? t("Najbliższy ruch") : t("Opis")}</span><span>{t("Powiązania")}</span>{view !== "active" ? <span /> : null}</div> : null}
      {group.projects.length ? <ul className="workspace-list project-list" role="list">{group.projects.map((project) => {
      const { counts, signal } = project;
      const rowCategories = categories.filter((category) => project.categoryIds?.includes(category.id) && (!grouped || category.id !== group.id));
      const cardId = grouped ? `project-${project.id}-${group.id}` : `project-${project.id}`;
      const Title = grouped ? "h3" : "h2";
      return <li className="project-card project-index-row" key={project.id} data-navigation-card-id={cardId} tabIndex={-1}>
        <div className="project-row-identity">
          <Title aria-label={project.name}>
            <NavigationLink className="project-card-link" to={`/projects/${project.id}`} breadcrumbs={[{ label: t("Projekty"), to: listAddress }]} returnTo={listAddress} returnLabel={t("Wszystkie Projekty")} sourceCardId={cardId} aria-label={t("Otwórz projekt {0}", project.name)}>{project.name}</NavigationLink>
          </Title>
          {rowCategories.length ? <div className="project-row-categories">{rowCategories.map((category) => <span key={category.id} className="project-category-chip"><span style={{ backgroundColor: category.color }} />{category.name}</span>)}</div> : null}
        </div>
        {signal ? <div className="project-row-signal" data-signal={signal.kind} aria-label={t("Najbliższy ruch: {0}{1}", projectSignalText(signal), signal.actionId ? ` — ${signal.title}` : "")}>
          <ProjectSignalIcon signal={signal} />
          <span>{signal.actionId ? <><strong>{signal.title}</strong><small>{projectSignalText(signal)}</small></> : projectSignalText(signal)}</span>
        </div> : null}
        {view !== "active" && project.description?.trim() ? <p className="project-row-description">{project.description.trim()}</p> : null}
        <div className="project-row-metrics">
          {!desktop && !counts.goals && !counts.actions && !counts.knowledge && <span>{t("Brak powiązań")}</span>}
          {(desktop || counts.goals > 0) && <span><small>{t("Grupy")}</small><strong>{counts.goals}</strong></span>}
          {(desktop || counts.actions > 0) && <span><small>{t("Działania")}</small><strong>{counts.actions}</strong></span>}
          {(desktop || counts.knowledge > 0) && <span><small>{t("Wiedza")}</small><strong>{counts.knowledge}</strong></span>}
        </div>
        {view !== "active" ? <div className="project-row-history">
          <Badge tone="neutral">{view === "archived" ? t("Archiwum") : t("W koszu")}</Badge>
          <Button onClick={() => void setAreaVisibility(project.id, "active")}><RotateCcw />{t("Przywróć Projekt")}</Button>
        </div> : null}
      </li>;
    })}</ul> : <div className="category-empty"><FolderKanban /><p>{t("Brak projektów pasujących do tego widoku.")}</p></div>}
      </div>
    </section>) : <div className="category-empty"><FolderKanban /><p>{t("Brak projektów pasujących do tego widoku.")}</p></div>}
    {manageTypes && <ProjectTypeManager onClose={() => setManageTypes(false)} />}
    {manageCategories ? <ProjectCategoryManager onClose={() => { setManageCategories(false); if (categoryFilter !== "uncategorized" && !categories.some((category) => category.id === categoryFilter)) setCategoryFilter(""); }} /> : null}
    </div>

  </AppShell>;
}
