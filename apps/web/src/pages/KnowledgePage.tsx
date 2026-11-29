import { formatActionDate } from "../domain/actionPresentation";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { localDateForTimeZone } from "../domain/activity";
import { Archive, BookMarked, MoreHorizontal, PanelRightOpen, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { Modal } from "../components/Modal";
import { Button, EmptyState, ListSkeleton } from "../components/ui";
import { ActionFilterControl } from "../components/ActionFilterControl";
import type { InboxItem, KnowledgeItem, KnowledgeKind, ReadingStatus } from "../domain/types";
import { useActionFeedback } from "../components/action-feedback-context";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { routeForEntity } from "../domain/routes";
import { KnowledgeInbox } from "./InboxPage";
import { KnowledgeKindBadge } from "../components/KnowledgeKindBadge";
import { readingStatusLabels } from "../domain/labels";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { NavigationLink } from "../components/ContextNavigation";
import { locationAddress, navigationCardId, readNavigationRestore } from "../domain/navigation";
import { libraryFilterKeys, knowledgeSearchText, knowledgeSortValue, createKnowledgeFilter, duplicateKnowledgeResultTitles, knowledgeResultTitleKey } from "../domain/knowledgeFilters";
import { filterableKnowledgeKinds, isFilterableKnowledgeKind } from "../domain/knowledge-kinds";
import { knowledgeKindLabels } from "../domain/labels";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import { KnowledgePreview } from "../components/KnowledgePreview";
import { resolveKnowledgeProjectContexts } from "../domain/knowledge";
import { prepareKnowledgeNote } from "../domain/knowledgeNote";
import { safeHttpUrl } from "../domain/http-url";
import type { QuickAddRequest } from "../components/creationDraft";
import "../components/workspace-list.css";
import "./knowledge-workspace.css";

type View = "active" | "archived" | "trashed";
const visibilityLabels = { active: "Aktywne", archived: "Archiwum", trashed: "Kosz" };

function libraryOptions(params: URLSearchParams, search: string, today: string) {
  const kind = params.get("kind") as KnowledgeKind;
  const book = params.get("format") === "book";
  const status = params.get("readingStatus") as ReadingStatus;
  const visibility = params.get("visibility");
  return {
    knowledgeVisibility: (visibility === "archived" || visibility === "trashed" ? visibility : "active") as View,
    knowledgeKind: book ? "resource" as const : isFilterableKnowledgeKind(kind) ? kind : undefined,
    resourceFormat: book ? "book" as const : undefined,
    readingStatus: book && Object.hasOwn(readingStatusLabels, status) ? status : undefined,
    revisitOnOrBefore: params.get("revisit") === "due" ? today : undefined,
    projectId: params.get("area") || undefined,
    knowledgeGoalId: params.get("goal") || undefined,
    searchText: search.trim().toLowerCase()
  };
}

function DraftResultCount({ options }: { options: ReturnType<typeof libraryOptions> }) {
  const page = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, options);
  const count = page.data?.totalCount;
  if (count == null) return <>Pokaż wyniki</>;
  const form = new Intl.PluralRules("pl").select(count);
  return <>Pokaż {count} {form === "one" ? "wpis" : form === "few" ? "wpisy" : "wpisów"}</>;
}

function matchedExcerpt(detail: string, search: string) {
  if (!search) return null;
  const index = knowledgeSearchText(detail).indexOf(search);
  if (index < 0) return null;
  const start = Math.max(0, index - 40);
  const end = index + search.length;
  return <>{start > 0 && "…"}{detail.slice(start, index)}<mark>{detail.slice(index, end)}</mark>{detail.slice(end, end + 80)}{detail.length > end + 80 && "…"}</>;
}

function knowledgeExcerpt(item: KnowledgeItem) {
  const detail = item.detail.trim();
  if (!detail) return "";
  const title = item.title.trim().replace(/\s+/g, " ").toLocaleLowerCase("pl");
  if (item.type === "note" && prepareKnowledgeNote(detail).title.toLocaleLowerCase("pl") === title) {
    return detail.split(/\r?\n/).slice(1).join(" ").trim();
  }
  return detail.replace(/\s+/g, " ").toLocaleLowerCase("pl") === title ? "" : detail;
}

export function KnowledgePage() {
  const desktop = useDesktopLayout();
  const { state, loading, setVisibility } = useStore();
  const { user, mode } = useAuth();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const address = locationAddress(location);
  const navigate = useNavigate();
  const { notifyUndo } = useActionFeedback();
  const mutation = useKeyedMutation();
  const query = params.get("q") ?? "";
  const changeFilters = (change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(params);
    change(next);
    setParams(next);
  };
  const clearFilters = () => changeFilters((next) => libraryFilterKeys.forEach((key) => next.delete(key)));
  const section = params.get("section") === "inbox" ? "inbox" : "library";
  const kind = (params.get("kind") ?? "all") as KnowledgeKind | "all";
  const now = useWorkspaceClock();
  const today = localDateForTimeZone(now, state.workspaceTimezone);
  const normalized = knowledgeSearchText(query.trim());
  const options = libraryOptions(params, query, today);
  const knowledgePage = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, options);
  const { readingStatus, revisitOnOrBefore, knowledgeVisibility: view } = options;
  const booksOnly = options.resourceFormat === "book";
  const statusParam = params.get("readingStatus");
  const goalFilter = options.knowledgeGoalId;
  const areaFilter = options.projectId;
  const project = state.areas.find((area) => area.id === areaFilter);
  const group = state.goals.find((goal) => goal.id === goalFilter);
  const viewParam = params.get("visibility");
  const [filterDraft, setFilterDraft] = useState<{ search: string; params: URLSearchParams }>();
  const pendingFilters = filterDraft?.search === location.search ? filterDraft.params : undefined;
  const filterFields = pendingFilters ?? params;
  const draftBooksOnly = filterFields.get("format") === "book";
  const changeFilterDraft = (change: (next: URLSearchParams) => void) => setFilterDraft((current) => {
    if (!current) return current;
    const next = new URLSearchParams(current.params);
    change(next);
    return { ...current, params: next };
  });
  const setDraftFilter = (key: string, value: string) => changeFilterDraft((next) => {
    if (value) next.set(key, value); else next.delete(key);
  });
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [openActions, setOpenActions] = useState<{ id: string; trigger: HTMLButtonElement }>();
  const previewTriggerRef = useRef<HTMLElement | null>(null);
  const [createdItems, setCreatedItems] = useState<{ workspaceId: string | undefined; ids: string[] }>({ workspaceId: state.workspaceId, ids: [] });
  const newInboxPage = useWorkspaceInfinitePage<InboxItem>("inbox", 50, { inboxStatus: "unprocessed" });
  const newInboxCount = newInboxPage.data?.totalCount;
  const appliedKind = options.knowledgeKind;
  const searchCriterion = query.trim() ? { key: "q", label: `Fraza: ${query.trim()}` } : undefined;
  const activeFilters = [
    appliedKind ? { key: "kind", label: knowledgeKindLabels[appliedKind] } : null,
    booksOnly ? { key: "format", label: "Książki" } : null,
    readingStatus ? { key: "readingStatus", label: readingStatusLabels[readingStatus] } : null,
    project ? { key: "area", label: `Projekt: ${project.name}` } : null,
    group ? { key: "goal", label: `Grupa działań: ${group.title}` } : null,
    view !== "active" ? { key: "visibility", label: visibilityLabels[view] } : null,
    revisitOnOrBefore ? { key: "revisit", label: "Do powrotu" } : null
  ].filter((filter) => filter !== null);
  const appliedCriteria = searchCriterion ? [searchCriterion, ...activeFilters] : activeFilters;
  const hasSearchCriteria = Boolean(query.trim() || activeFilters.some((filter) => filter.key !== "visibility"));
  const hasMoreFilters = Boolean(group || view !== "active" || revisitOnOrBefore);
  const removeFilter = (key: string) => changeFilters((next) => {
    next.delete(key);
    if (key === "kind") next.delete("format");
    if (key === "kind" || key === "format") next.delete("readingStatus");
    if (key === "format") next.set("kind", "resource");
  });
  useEffect(() => { const legacyId = section === "library" ? params.get("item") : null; if (legacyId) navigate(`/knowledge/${legacyId}`, { replace: true }); }, [navigate, params, section]);
  useEffect(() => {
    const next = new URLSearchParams(params); let changed = false;
    if (kind !== "all" && !isFilterableKnowledgeKind(kind)) { next.delete("kind"); changed = true; }
    if (booksOnly && next.has("kind")) { next.delete("kind"); changed = true; }
    if (statusParam && (!readingStatus || !booksOnly)) { next.delete("readingStatus"); changed = true; }
    if (viewParam && !["active", "archived", "trashed"].includes(viewParam)) { next.delete("visibility"); changed = true; }
    if (!loading && goalFilter && !group) { next.delete("goal"); changed = true; }
    if (!loading && areaFilter && !project) { next.delete("area"); changed = true; }
    if (changed) setParams(next, { replace: true });
  }, [areaFilter, booksOnly, goalFilter, group, kind, loading, params, project, readingStatus, setParams, statusParam, viewParam]);
  useEffect(() => { const receive = (event: Event) => { const { id, mode } = (event as CustomEvent<{ id: string; mode: string }>).detail; if (mode === "library") setCreatedItems((current) => ({ workspaceId: state.workspaceId, ids: [...current.ids, id] })); }; window.addEventListener("creation:succeeded", receive); return () => window.removeEventListener("creation:succeeded", receive); }, [state.workspaceId]);
  const knowledgeItems = useMemo(() => {
    const localById = new Map(state.knowledge.map((item) => [item.id, item]));
    const merged = new Map((knowledgePage.data?.items ?? (knowledgePage.isPending ? [] : state.knowledge)).map((pageItem) => {
      const localItem = localById.get(pageItem.id);
      return [pageItem.id, localItem && (localItem.version ?? 0) > (pageItem.version ?? 0) ? localItem : pageItem];
    }));
    // Keep successful creates visible even while the first page is refreshing.
    // Do not merge unrelated cached records that may no longer match the server page.
    if (createdItems.workspaceId === state.workspaceId) for (const id of createdItems.ids) {
      const item = localById.get(id);
      if (item && !merged.has(id)) merged.set(id, item);
    }
    return [...merged.values()];
  }, [createdItems, knowledgePage.data, knowledgePage.isPending, state.knowledge, state.workspaceId]);
  const sourceByNote = useMemo(() => new Map(state.knowledgeLinks.flatMap((link) => link.meaning === "source" && link.targetKnowledgeItemId ? [[link.knowledgeItemId, link.targetKnowledgeItemId] as const] : [])), [state.knowledgeLinks]);
  const sourceBookIds = [...new Set(knowledgeItems.flatMap((item) => {
    const source = item.type === "note" && sourceByNote.get(item.id);
    return source ? [source] : [];
  }))].sort();
  const sourceBooksQuery = useQuery({
    queryKey: ["knowledge-source-books", mode, state.workspaceId, user?.id, sourceBookIds],
    enabled: sourceBookIds.length > 0,
    queryFn: async () => mode === "demo" ? state.knowledge.filter((item) => sourceBookIds.includes(item.id))
      : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(sourceBookIds)
  });
  const sourceBooksById = new Map([...(sourceBooksQuery.data ?? []), ...state.knowledge].map((item) => [item.id, item]));
  const matches = useMemo(() => createKnowledgeFilter(state, {
    resourceFormat: booksOnly ? "book" : undefined,
    readingStatus,
    revisitOnOrBefore,
    knowledgeKind: booksOnly ? "resource" : kind === "all" ? undefined : kind,
    searchText: normalized,
    projectId: areaFilter || undefined,
    goalId: goalFilter || undefined,
    visibility: view
  }), [areaFilter, booksOnly, goalFilter, kind, normalized, readingStatus, revisitOnOrBefore, state, view]);
  const serverItems = new Set(mode !== "demo" ? knowledgePage.data?.items : []);
  const results = knowledgeItems.filter((item) => {
    // Project links through completed actions may exist only on the server.
    if (serverItems.has(item)) return true;
    return matches(item);
  }).sort((left, right) => {
    const order = knowledgeSortValue(left, normalized, revisitOnOrBefore).localeCompare(knowledgeSortValue(right, normalized, revisitOnOrBefore)) || left.id.localeCompare(right.id);
    return revisitOnOrBefore ? order : -order;
  });
  const duplicateTitles = duplicateKnowledgeResultTitles(results);
  const duplicateResultIds = new Set(knowledgePage.data?.duplicateResultIds);
  const totalCount = knowledgePage.data?.totalCount ?? results.length;
  const hasPartialResults = results.length > 0 && results.length < totalCount;
  const restoreCardId = readNavigationRestore(address)?.sourceCardId;
  const restoreItemId = restoreCardId?.startsWith("knowledge-") ? restoreCardId.slice("knowledge-".length) : undefined;
  const restoreItem = restoreItemId ? state.knowledge.find((item) => item.id === restoreItemId) : undefined;
  const needsRestorePage = section === "library" && Boolean(restoreItemId && !results.some((item) => item.id === restoreItemId) && (!restoreItem || matches(restoreItem)) && knowledgePage.hasNextPage && !knowledgePage.isFetchNextPageError);
  const { fetchNextPage, isFetching } = knowledgePage;
  useEffect(() => {
    if (needsRestorePage && !isFetching && fetchNextPage) void fetchNextPage();
  }, [fetchNextPage, isFetching, needsRestorePage]);
  const previewItem = results.find((item) => item.id === params.get("preview"));
  const previewSourceId = previewItem && sourceByNote.get(previewItem.id);
  const openPreview = (item: KnowledgeItem, trigger: HTMLElement) => {
    previewTriggerRef.current = trigger;
    const next = new URLSearchParams(params);
    next.set("preview", item.id);
    setParams(next, { replace: true });
  };
  const closePreview = () => {
    const next = new URLSearchParams(params);
    next.delete("preview");
    setParams(next, { replace: true });
    const fallback = Array.from(document.querySelectorAll<HTMLElement>(".knowledge-title-link")).find((link) => link.closest("[data-navigation-card-id]")?.getAttribute("data-navigation-card-id") === (previewItem ? navigationCardId("knowledge", previewItem.id) : undefined));
    const trigger = previewTriggerRef.current?.isConnected ? previewTriggerRef.current : fallback;
    trigger?.focus({ preventScroll: true });
    if (trigger && document.activeElement !== trigger) {
      window.requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
    }
  };
  const changeVisibility = async (item: KnowledgeItem, visibility: "archived" | "trashed") => {
    const previous = item.trashedAt ? "trashed" : item.archivedAt ? "archived" : "active";
    await setVisibility("knowledge", item.id, visibility);
    notifyUndo({
      event: visibility === "archived" ? "archived" : "changed",
      message: visibility === "archived" ? `„${item.title}” przeniesiono do Archiwum.` : `„${item.title}” przeniesiono do Kosza.`,
      undo: () => setVisibility("knowledge", item.id, previous),
      action: { label: visibility === "archived" ? "Otwórz archiwum" : "Otwórz kosz", onClick: () => {
        setParams(new URLSearchParams({ visibility }));
      } }
    });
  };
  const creationRequest: QuickAddRequest = section === "library" ? {
    mode: "library", knowledgeEntry: true, libraryKind: appliedKind === "resource" || appliedKind === "decision" ? appliedKind : "note",
    isBook: booksOnly, readingStatus, areaId: areaFilter, goalId: goalFilter, draftKey: "knowledge-library"
  } : { mode: "inbox", knowledgeEntry: true, draftKey: "knowledge-inbox" };
  const switchSection = (target: "library" | "inbox") => changeFilters((next) => {
    if (target === "inbox") next.set("section", "inbox");
    else for (const key of ["section", "status", "item", "capture", "organize"]) next.delete(key);
  });

  const libraryFilters = section === "library" ? (
    <ActionFilterControl inline={!desktop} label={desktop ? "Filtry" : undefined} count={activeFilters.length} triggerRef={filterButtonRef} dialogTitle="Filtry Biblioteki"
      ariaLabel={activeFilters.length ? `Filtry Biblioteki, aktywne: ${activeFilters.length}` : "Filtry Biblioteki"} active={activeFilters.length > 0} open={Boolean(pendingFilters)}
      onOpenChange={(open) => setFilterDraft(open ? { search: location.search, params: new URLSearchParams(params) } : undefined)}
      footer={<>
        <Button variant="ghost" disabled={!libraryFilterKeys.some((key) => filterFields.has(key))} onClick={() => changeFilterDraft((next) => libraryFilterKeys.forEach((key) => next.delete(key)))}>Resetuj</Button>
        <Button variant="primary" onClick={() => {
          if (pendingFilters && pendingFilters.toString() !== params.toString()) setParams(pendingFilters);
          setFilterDraft(undefined);
        }}>{pendingFilters && <DraftResultCount options={libraryOptions(filterFields, query, today)} />}</Button>
      </>}>
      <div className="knowledge-filter-fields">
        <label><span>Rodzaj</span><select aria-label="Rodzaj Wiedzy" value={draftBooksOnly ? "resource" : filterFields.get("kind") ?? "all"} onChange={(event) => changeFilterDraft((next) => {
          for (const key of ["kind", "format", "readingStatus"]) next.delete(key);
          if (event.target.value !== "all") next.set("kind", event.target.value);
        })}>
          <option value="all">Wszystkie rodzaje</option>
          {filterableKnowledgeKinds.map((value) => <option key={value} value={value}>{knowledgeKindLabels[value]}</option>)}
        </select></label>
        <label><span>Projekt</span><select aria-label="Filtr Projektu" value={filterFields.get("area") ?? ""} onChange={(event) => changeFilterDraft((next) => {
          const area = event.target.value;
          if (area) next.set("area", area); else next.delete("area");
          if (area && !state.goals.some((goal) => goal.id === next.get("goal") && goal.areaId === area)) next.delete("goal");
        })}>
          <option value="">Wszystkie projekty</option>{state.areas.filter((area) => area.visibility === "active" || area.id === areaFilter).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
        </select></label>
        {(draftBooksOnly || filterFields.get("kind") === "resource") && <label><span>Forma materiału</span><select value={draftBooksOnly ? "book" : ""} onChange={(event) => changeFilterDraft((next) => {
          next.delete("readingStatus");
          if (event.target.value) { next.delete("kind"); next.set("format", "book"); }
          else { next.delete("format"); next.set("kind", "resource"); }
        })}><option value="">Wszystkie formy</option><option value="book">Książki</option></select></label>}
        {draftBooksOnly ? <label><span>Status czytania</span><select aria-label="Filtr statusu czytania" value={filterFields.get("readingStatus") ?? ""} onChange={(event) => setDraftFilter("readingStatus", event.target.value)}>
          <option value="">Wszystkie statusy</option>{Object.entries(readingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label> : null}
      </div>
      <details className="knowledge-more-filters" open={hasMoreFilters || undefined}>
        <summary>Więcej filtrów</summary>
        <div className="knowledge-filter-fields">
          <label><span>Grupa działań</span><select aria-label="Filtr grupy" value={filterFields.get("goal") ?? ""} onChange={(event) => setDraftFilter("goal", event.target.value)}>
            <option value="">Wszystkie grupy</option>{state.goals.filter((goal) => (goal.visibility === "active" || goal.id === goalFilter) && (!filterFields.get("area") || goal.areaId === filterFields.get("area") || goal.id === filterFields.get("goal"))).map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
          </select></label>
          <label><span>Widoczność</span><select aria-label="Widoczność Biblioteki" value={filterFields.get("visibility") ?? "active"} onChange={(event) => setDraftFilter("visibility", event.target.value === "active" ? "" : event.target.value)}>
            {Object.entries(visibilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        <label className="checkbox-field knowledge-revisit-filter"><input type="checkbox" checked={filterFields.get("revisit") === "due"} onChange={(event) => setDraftFilter("revisit", event.target.checked ? "due" : "")} /><span>Tylko wpisy do powrotu</span></label>
      </details>
    </ActionFilterControl>
  ) : null;

  return (
    <AppShell navigationReady={section === "inbox" || (!knowledgePage.isPending && !needsRestorePage)} addAction={{ label: "Dodaj", ariaLabel: section === "library" ? "Dodaj nowy element Wiedzy" : "Dodaj do Skrzynki", quickAdd: creationRequest }}>

      <PageHeading title={desktop && section === "inbox" ? "Skrzynka" : "Wiedza"} className="knowledge-heading" action={desktop ? libraryFilters : undefined} />
      {!desktop ? <div className="knowledge-view-switcher">
        <div className="knowledge-top-tabs" role="tablist" aria-label="Widoki Wiedzy" onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const target = event.key === "Home" ? "library" : event.key === "End" ? "inbox" : section === "library" ? "inbox" : "library";
          event.currentTarget.querySelector<HTMLElement>(`#knowledge-tab-${target}`)?.focus();
          if (target !== section) switchSection(target);
        }}>
          <button type="button" role="tab" id="knowledge-tab-library" aria-controls="knowledge-section" aria-selected={section === "library"} tabIndex={section === "library" ? 0 : -1} onClick={() => { if (section !== "library") switchSection("library"); }}>Biblioteka</button>
          <button type="button" role="tab" id="knowledge-tab-inbox" aria-controls="knowledge-section" aria-selected={section === "inbox"} tabIndex={section === "inbox" ? 0 : -1} onClick={() => { if (section !== "inbox") switchSection("inbox"); }}>Skrzynka{newInboxCount ? <small><span className="sr-only">Nowe wpisy: </span>{newInboxCount}</small> : null}</button>
        </div>
        {libraryFilters}
      </div> : null}
      <div id="knowledge-section" role={desktop ? undefined : "tabpanel"} aria-labelledby={desktop ? undefined : `knowledge-tab-${section}`}>
      {section === "inbox" ? <KnowledgeInbox /> : <>
      <div className={`knowledge-workspace${previewItem ? " has-preview" : ""}`} onKeyDown={(event) => {
        if (event.key === "Escape" && previewItem && !document.querySelector('[aria-modal="true"]')) { event.preventDefault(); closePreview(); }
      }}>
      <div className="knowledge-collection">
        {appliedCriteria.length ? <div className="knowledge-results-summary">
          <div className="knowledge-active-filters" role="group" aria-label="Zastosowane kryteria">
            {appliedCriteria.map(({ label, key }) => <Button key={key} className="knowledge-filter-chip" variant="ghost" aria-label={key === "q" ? `Usuń frazę: ${query.trim()}` : `Usuń filtr: ${label}`} onClick={() => {
              filterButtonRef.current?.focus({ preventScroll: true });
              removeFilter(key);
            }}><span>{label}</span><X aria-hidden="true" /></Button>)}
          </div>
          {activeFilters.length >= 2 ? <Button className="knowledge-reset-filters" variant="ghost" onClick={() => {
            filterButtonRef.current?.focus({ preventScroll: true });
            clearFilters();
          }}>Wyczyść wszystkie</Button> : null}
        </div> : null}
      {loading || knowledgePage.isPending ? <ListSkeleton label="Ładowanie Wiedzy" /> : null}
      {knowledgePage.isError && !knowledgePage.data ? <p className="inline-mutation-error" role="alert">Nie udało się pobrać Biblioteki Wiedzy. <button type="button" onClick={() => void knowledgePage.refetch()}>Spróbuj ponownie</button></p> : null}
      {knowledgePage.isFetchNextPageError ? <p className="inline-mutation-error" role="alert">Nie udało się pobrać kolejnej strony. Dotychczasowe wyniki pozostają dostępne. <button type="button" onClick={() => void knowledgePage.fetchNextPage()}>Ponów tę stronę</button></p> : null}
      {results.length ? (
        <ul className="workspace-list knowledge-result-list" role="list" aria-label="Wyniki w Bibliotece">
          {results.map((item) => {
            const mutationKey = `visibility:${item.id}`;
            const sourceId = sourceByNote.get(item.id);
            const sourceBook = sourceId ? sourceBooksById.get(sourceId) : undefined;
            const projectContexts = resolveKnowledgeProjectContexts(state, item.id);
            const projectIds = new Set(projectContexts.map((context) => context.projectId));
            const namedProjects = state.areas.filter((area) => projectIds.has(area.id)).map((area) => area.name);
            const onlyGroup = !namedProjects.length && state.knowledgeLinks.find((link) => link.knowledgeItemId === item.id && link.goalId)?.goalId;
            const groupTitle = onlyGroup && state.goals.find((group) => group.id === onlyGroup)?.title;
            const excerpt = knowledgeExcerpt(item);
            const duplicate = item.type === "artifact" && (duplicateResultIds.has(item.id) || duplicateTitles.has(knowledgeResultTitleKey(item.title)));
            const showResultExcerpt = duplicate && Boolean(excerpt);
            const actionId = duplicate && state.knowledgeLinks.find((link) => link.knowledgeItemId === item.id && link.actionId)?.actionId;
            const actionTitle = actionId && state.actions.find((action) => action.id === actionId)?.title;
            const sourceHref = safeHttpUrl(item.sourceUrl) ?? (/^\S+$/.test(excerpt) ? safeHttpUrl(excerpt) : undefined);
            const projectLabel = namedProjects.length ? `${namedProjects[0]}${namedProjects.length > 1 ? ` +${namedProjects.length - 1}` : ""}` : groupTitle;
            const bookContext = item.resourceFormat === "book" && [item.resourceAuthor, item.readingStatus && readingStatusLabels[item.readingStatus]].filter(Boolean).join(" · ");
            const revisitContext = item.revisitOn && `Powrót: ${formatActionDate(item.revisitOn, state.workspaceTimezone)}`;
            const inboxContext = item.sourceInboxItemId && "Źródło: Skrzynka";
            const snippet = !knowledgeSearchText(item.title).includes(normalized) && matchedExcerpt(item.detail, normalized);
            const context = revisitContext || inboxContext || bookContext || actionTitle || projectLabel || (sourceHref && new URL(sourceHref).hostname) || (!snippet && !showResultExcerpt && excerpt);
            return <li className="workspace-list-row knowledge-result-row" key={item.id} data-navigation-card-id={navigationCardId("knowledge", item.id)} data-preview-selected={previewItem?.id === item.id || undefined} tabIndex={-1}>
              <div className="knowledge-result-content">
                <NavigationLink className="knowledge-title-link" to={routeForEntity({ type: "knowledge", id: item.id })} breadcrumbs={[{ label: "Wiedza", to: address }]} returnTo={address} returnLabel="Wróć do Wiedzy" sourceCardId={navigationCardId("knowledge", item.id)} onClick={(event) => {
                  if (window.matchMedia("(min-width: 1440px)").matches && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    event.preventDefault();
                    openPreview(item, event.currentTarget);
                  }
                }}><strong className="line-clamp-2">{item.title}</strong></NavigationLink>
                <div className="knowledge-result-meta">
                  {item.resourceFormat === "book" ? <span className="knowledge-result-book"><BookMarked aria-hidden="true" />Książka</span> : <KnowledgeKindBadge kind={item.type} compact />}
                  {sourceBook && !revisitOnOrBefore ? <NavigationLink className="knowledge-result-source line-clamp-1" to={routeForEntity({ type: "knowledge", id: sourceBook.id })} breadcrumbs={[{ label: "Wiedza", to: address }]} returnTo={address} returnLabel="Wróć do Wiedzy" sourceCardId={navigationCardId("knowledge", item.id)}>Źródło: {sourceBook.title}</NavigationLink> : context ? <span className="line-clamp-1">{context}</span> : null}
                </div>
                {(snippet || showResultExcerpt) && <p className="knowledge-result-excerpt line-clamp-2">{snippet || excerpt}</p>}
                {mutation.error(mutationKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(mutationKey)} <button type="button" onClick={() => void mutation.retry(mutationKey)?.()}>Spróbuj ponownie</button></p> : null}
              </div>
              <div className="knowledge-result-actions">
                <button type="button" className="button button-ghost knowledge-preview-trigger" aria-label={`Podejrzyj Wiedzę: ${item.title}`} aria-expanded={previewItem?.id === item.id} aria-controls={previewItem?.id === item.id ? "knowledge-preview" : undefined} onClick={(event) => openPreview(item, event.currentTarget)}><PanelRightOpen aria-hidden="true" /></button>
                <Button variant="ghost" className="knowledge-row-menu" loading={mutation.isBusy(mutationKey)} aria-label={`Więcej opcji: ${item.title}`} aria-haspopup="dialog" title="Więcej opcji" onClick={(event) => setOpenActions({ id: item.id, trigger: event.currentTarget })}><MoreHorizontal aria-hidden="true" /></Button>
              </div>
            </li>;
          })}
        </ul>
      ) : !knowledgePage.isPending && !knowledgePage.isError ? <EmptyState icon={<BookMarked />}
        title={hasSearchCriteria ? "Brak pasujących wpisów" : view === "archived" ? "Archiwum jest puste" : view === "trashed" ? "Kosz jest pusty" : "Biblioteka jest pusta"}
        detail={hasSearchCriteria ? "Zmień frazę lub filtry." : view === "active" ? "Dodaj notatkę, materiał lub decyzję." : "Wróć do aktywnych wpisów, aby zobaczyć Bibliotekę."}
      /> : null}
      <p className={hasPartialResults ? "knowledge-result-count" : "sr-only"} role="status">
        {!loading && !knowledgePage.isPending && (!knowledgePage.isError || knowledgePage.data)
          ? hasPartialResults ? `${results.length} z ${totalCount} wyników` : `Wyniki: ${results.length}`
          : ""}
      </p>
      {results.length && knowledgePage.hasNextPage ? <div className="list-pagination"><Button loading={knowledgePage.isFetchingNextPage} onClick={() => void knowledgePage.fetchNextPage()}>Wczytaj więcej</Button></div> : null}
      </div>
      {previewItem ? <KnowledgePreview item={previewItem} sourceBook={previewSourceId ? sourceBooksById.get(previewSourceId) : undefined} returnTo={address} onClose={closePreview} /> : null}
      </div>
      <Modal open={Boolean(openActions)} closeDisabled={Boolean(openActions && mutation.isBusy(`visibility:${openActions.id}`))} title="Wiedza — więcej opcji" onClose={() => setOpenActions(undefined)}>{(() => {
        const item = knowledgeItems.find((candidate) => candidate.id === openActions?.id);
        if (!item || !openActions) return null;
        const mutationKey = `visibility:${item.id}`;
        const runAndClose = (operation: () => Promise<void>) => mutation.run(mutationKey, async () => { await operation(); setOpenActions(undefined); });
        return <div className="mobile-action-sheet">
          <Button className="knowledge-menu-preview" onClick={() => {
            setOpenActions(undefined);
            openPreview(item, openActions.trigger);
          }}><PanelRightOpen aria-hidden="true" />Podgląd</Button>
          {view === "active" ? <><Button loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "archived"))}><Archive />Archiwizuj</Button><Button variant="danger" loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "trashed"))}><Trash2 />Przenieś do Kosza</Button></> : null}
          {view === "archived" ? <><Button loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => setVisibility("knowledge", item.id, "active"))}><RotateCcw />Przywróć</Button><Button variant="danger" loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "trashed"))}><Trash2 />Przenieś do Kosza</Button></> : null}
          {view === "trashed" ? <Button loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => setVisibility("knowledge", item.id, "active"))}><RotateCcw />Przywróć</Button> : null}
          {mutation.error(mutationKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(mutationKey)} <button type="button" onClick={() => void mutation.retry(mutationKey)?.()}>Spróbuj ponownie</button></p> : null}
        </div>;
      })()}</Modal>

      </>}
      </div>
    </AppShell>
  );
}
