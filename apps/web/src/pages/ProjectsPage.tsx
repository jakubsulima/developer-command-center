import { t } from "../i18n/language";
import { ProjectCategoryManager } from "../components/ProjectCategoryManager";
import "../components/ProjectCategories.css";
import { ActionFilterControl } from "../components/ActionFilterControl";
import { ProjectTemplateSelect } from "../components/ProjectTemplateSelect";
import { ProjectTemplateLabel } from "../components/ProjectTemplateLabel";
import { projectQuickAdd, requestAppQuickAdd } from "../components/appQuickAddRequest";
import { isProjectPreset, primaryLabels, projectPresets } from "../domain/projectPresets";
import { ProjectTypeManager } from "../components/ProjectTypeManager";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Archive, Beaker, CalendarDays, CircleAlert, CircleCheck, Clock3, FolderKanban, ListChecks, MoreHorizontal, Plus, RotateCcw, Trash2, X } from "lucide-react";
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
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<{ category: string; template: string }>();
  const setFilters = (filters: Partial<Record<"category" | "template" | "view", string>>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(filters)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next);
  };
  const removeFilter = (key: "category" | "template") => {
    setFilters({ [key]: "" });
    filterTrigger.current?.focus({ preventScroll: true });
  };
  const setView = (value: typeof view) => setFilters({ view: value === "active" ? "" : value });
  const today = localDateForTimeZone(useWorkspaceClock(), state.workspaceTimezone);
  const projects = useMemo(() => projectListRows(state, view, today), [state, view, today]);
  const [grouped, setGrouped] = useState(true);
  const [manageTypes, setManageTypes] = useState(false);
  const [manageCategories, setManageCategories] = useState(false);
  const categories = state.projectCategories ?? [];
  const category = params.get("category") ?? "";
  const selectedCategory = categories.find(item => item.id === category);
  const categoryFilter = category === "uncategorized" ? category : selectedCategory?.id ?? "";
  const types = state.projectTypes ?? [];
  const template = params.get("template");
  const custom = types.find(type => type.id === template);
  const selectedPreset = isProjectPreset(template) ? template : custom?.preset;
  const templateFilter = custom?.id ?? selectedPreset ?? "";
  const filteredProjects = projects.filter(project => {
    if (templateFilter && (project.projectTypeId ?? project.preset) !== templateFilter) return false;
    return !categoryFilter || (categoryFilter === "uncategorized" ? !project.categoryIds?.length : project.categoryIds?.includes(categoryFilter));
  });
  const filterCount = Number(!!templateFilter) + Number(!!categoryFilter);
  const groups = grouped ? [...categories.filter((category) => !categoryFilter || category.id === categoryFilter).map((category) => ({ ...category, projects: filteredProjects.filter((project) => project.categoryIds?.includes(category.id)) })), ...(!categoryFilter || categoryFilter === "uncategorized" ? [{ id: "uncategorized", name: t("Bez kategorii"), color: "#94a3b8", projects: filteredProjects.filter((project) => !project.categoryIds?.length) }] : [])].filter((group) => group.projects.length).sort((left, right) => right.projects.length - left.projects.length) : [{ id: "all", name: "", color: "", projects: filteredProjects }];
  const closeCategoryMenu = (element: HTMLElement) => { element.closest("details")?.removeAttribute("open"); };
  const viewLabel = view === "active" ? t("Aktywne") : view === "archived" ? t("Archiwum") : t("Kosz");
  const categoryLabel = categoryFilter === "uncategorized" ? t("Bez kategorii") : selectedCategory?.name;
  const viewSummary = t("Projekty w widoku: {0}{1}", filteredProjects.length, grouped && groups.reduce((sum, group) => sum + group.projects.length, 0) > filteredProjects.length ? t(" (unikatowe)") : "");

  const filters = <ActionFilterControl inline triggerRef={filterTrigger} active={filterCount > 0} count={filterCount}
    ariaLabel={filterCount ? t("Filtry projektów ({0})", filterCount) : t("Filtry projektów")}
    dialogTitle={t("Filtry projektów")} open={!!draft}
    onOpenChange={open => setDraft(open ? { category: categoryFilter, template: templateFilter } : undefined)}
    footer={<>
      <Button variant="ghost" disabled={!draft?.category && !draft?.template}
        onClick={() => setDraft({ category: "", template: "" })}>{t("Wyczyść")}</Button>
      <Button variant="primary" onClick={() => { if (draft) setFilters(draft); setDraft(undefined); }}>{t("Pokaż wyniki")}</Button>
    </>}>
    {draft && <>
      <label className="actions-filter-field"><span>{t("Szablon")}</span>
        <ProjectTemplateSelect mode="filter" types={types} aria-label={t("Filtruj po szablonie")} value={draft.template}
          onChange={event => setDraft({ ...draft, template: event.target.value })} />
      </label>
      <label className="actions-filter-field"><span>{t("Kategoria")}</span>
        <select aria-label={t("Filtruj po kategorii")} value={draft.category}
          onChange={event => setDraft({ ...draft, category: event.target.value })}>
          <option value="">{t("Wszystkie kategorie")}</option>
          {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          <option value="uncategorized">{t("Bez kategorii")}</option>
        </select>
      </label>
    </>}
  </ActionFilterControl>;

  return <AppShell addAction={{
    label: t("Nowy Projekt"), shortLabel: t("Projekt"), ariaLabel: t("Dodaj nowy Projekt"),
    quickAdd: {
      mode: "project", pinnedToToday: false, draftKey: "projects-list",
      projectPreset: custom?.archived ? undefined : selectedPreset, projectTypeId: custom?.archived ? undefined : custom?.id,
      projectCategoryIds: categoryFilter && categoryFilter !== "uncategorized" ? [categoryFilter] : []
    }
  }}>
    <PageHeading className="project-page-heading" mobileTitle={t("Projekty")} title={t("Projekty")} eyebrow={viewSummary} action={!desktop ? <div className="project-heading-actions">
      <details className="project-category-menu">
        <summary aria-label={t("Więcej opcji widoku")} title={t("Więcej opcji widoku")}><MoreHorizontal /><span className="sr-only">{t("Więcej opcji widoku")}</span></summary>
        <div className="project-options-popover">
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
      {filters}
    </div> : undefined} />
    <div className="projects-index" data-view={view}>
    {(desktop || view !== "active" || filterCount > 0) && <div className="projects-index-toolbar">
      {!desktop && view !== "active" && <span className={`project-view-status project-view-status-${view}`} aria-label={t("Widok: {0}", viewLabel)}><span aria-hidden="true" />{viewLabel}</span>}
      {desktop && <div className="projects-index-views" role="group" aria-label={t("Widok Projektów")}>
        <Button variant={view === "active" ? "primary" : "ghost"} aria-pressed={view === "active"} onClick={() => setView("active")}>{t("Aktywne")}</Button>
        <Button variant={view === "archived" ? "primary" : "ghost"} aria-pressed={view === "archived"} onClick={() => setView("archived")}><Archive />{t("Archiwum")}</Button>
        <Button variant={view === "trashed" ? "primary" : "ghost"} aria-pressed={view === "trashed"} onClick={() => setView("trashed")}><Trash2 />{t("Kosz")}</Button>
      </div>}
      {desktop && filters}
      {desktop && <div className="projects-index-options"><Button variant="ghost" onClick={() => setManageTypes(true)}>{t("Szablony projektów")}</Button><Button variant="ghost" aria-pressed={grouped} onClick={() => setGrouped(!grouped)}>{t("Grupuj kategoriami")}</Button><Button variant="ghost" onClick={() => setManageCategories(true)}>{t("Zarządzaj kategoriami")}</Button></div>}
      {filterCount > 0 && <div className="project-active-filters" role="group" aria-label={t("Aktywne filtry")}>
        {selectedPreset && <Button variant="ghost" aria-label={t("Usuń filtr szablonu: {0}", custom?.name ?? projectPresets[selectedPreset].label)} onClick={() => removeFilter("template")}>
          <ProjectTemplateLabel preset={selectedPreset} custom={custom} /><X aria-hidden="true" />
        </Button>}
        {categoryLabel && <Button variant="ghost" aria-label={t("Usuń filtr kategorii: {0}", categoryLabel)} onClick={() => removeFilter("category")}>
          {selectedCategory && <span className="category-dot" style={{ backgroundColor: selectedCategory.color }} />}
          <span>{categoryLabel}</span><X aria-hidden="true" />
        </Button>}
      </div>}
    </div>}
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
          <div className="project-row-categories">
            {project.projectTypeId && !project.custom ? <small>{t("Szablon niedostępny")}</small>
              : <ProjectTemplateLabel preset={project.preset} custom={project.custom} />}
            {rowCategories.map((category) => <span key={category.id} className="project-category-chip"><span style={{ backgroundColor: category.color }} />{category.name}</span>)}
          </div>
        </div>
        {signal?.kind === "empty" && (!project.projectTypeId || project.custom) ? <div className="project-row-signal">
          <Button className="project-row-add" variant="ghost" aria-label={t("{0} w projekcie {1}", primaryLabels[project.primary], project.name)}
            onClick={() => requestAppQuickAdd(projectQuickAdd(project.id, project.primary))}>
            <Plus aria-hidden="true" />{primaryLabels[project.primary]}
          </Button>
        </div> : signal ? <div className="project-row-signal" data-signal={signal.kind} aria-label={t("Najbliższy ruch: {0}{1}", projectSignalText(signal), signal.actionId ? ` — ${signal.title}` : "")}>
          <ProjectSignalIcon signal={signal} />
          <span>{signal.actionId ? <><strong>{signal.title}</strong><small>{projectSignalText(signal)}</small></> : projectSignalText(signal)}</span>
        </div> : null}
        {view !== "active" && project.description?.trim() ? <p className="project-row-description">{project.description.trim()}</p> : null}
        <div className="project-row-metrics">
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
    {manageCategories ? <ProjectCategoryManager onClose={() => { setManageCategories(false); if (category && !categoryFilter) setFilters({ category: "" }); }} /> : null}
    </div>

  </AppShell>;
}
