import { thematicMatches } from "../domain/topicSearch";
import { knowledgeMatch } from "../components/KnowledgeMatch";
import { language, locale, t } from "../i18n/language";
import { formatActionDate } from "../domain/actionPresentation";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { useDesktopLayout, useMobileLayout } from "../hooks/useDesktopLayout";
import { localDateForTimeZone } from "../domain/activity";
import { Archive, BookMarked, MoreHorizontal, PanelRightOpen, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { AddMenu } from "../components/AddMenu";
import { Modal } from "../components/Modal";
import { Button, EmptyState, ListSkeleton } from "../components/ui";
import { Button as LinkButton } from "../components/ui/button";
import { ActionFilterControl } from "../components/ActionFilterControl";
import type { AppState, InboxItem, KnowledgeItem, KnowledgeKind, ReadingStatus } from "../domain/types";
import { useActionFeedback } from "../components/action-feedback-context";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useKnowledgeItem } from "../hooks/useKnowledgeItem";
import { routeForEntity } from "../domain/routes";
import { KnowledgeInbox } from "./InboxPage";
import { KnowledgeKindBadge } from "../components/KnowledgeKindBadge";
import { readingStatusLabels } from "../domain/labels";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { NavigationLink } from "../components/ContextNavigation";
import { locationAddress, navigationCardId, readNavigationRestore, rememberNavigationState } from "../domain/navigation";
import { libraryFilterKeys, knowledgeSearchText, knowledgeSortValue, createKnowledgeFilter, duplicateKnowledgeResultTitles, knowledgeResultTitleKey, knowledgeVisibility } from "../domain/knowledgeFilters";
import { filterableKnowledgeKinds, isFilterableKnowledgeKind, knowledgeSectionLabels, knowledgeSectionSize } from "../domain/knowledge-kinds";
import { knowledgeKindLabels } from "../domain/labels";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import { RecentKnowledge } from "../components/RecentKnowledge";
import { recentKnowledgeKey } from "../domain/recentKnowledge";
import { KnowledgeRevisit } from "../components/KnowledgeRevisit";
import { KnowledgePreview } from "../components/KnowledgePreview";
import { useKnowledgeContexts } from "../hooks/useKnowledgeContexts";
import { knowledgeDisplayDetail } from "../domain/knowledgeNote";
import { safeHttpUrl } from "../domain/http-url";
import { readingPositionLabel } from "../domain/readingProgress";
import type { QuickAddRequest } from "../components/creationDraft";
import "../components/workspace-list.css";
import "./knowledge-workspace.css";

type View = "active" | "archived" | "trashed";
const visibilityLabels = { active: t("Aktywne"), archived: t("Archiwum"), trashed: t("Kosz") };
const searchLabels = { active: t("Szukaj w Bibliotece"), archived: t("Szukaj w Archiwum"), trashed: t("Szukaj w Koszu") };

function libraryOptions(params: URLSearchParams, search: string, today: string) {
  const kind = params.get("kind") as KnowledgeKind;
  const book = params.get("format") === "book";
  const status = params.get("readingStatus") as ReadingStatus;
  const visibility = params.get("visibility");
  const view: View = visibility === "archived" || visibility === "trashed" ? visibility : "active";
  return {
    knowledgeVisibility: view,
    knowledgeKind: book ? "resource" as const : isFilterableKnowledgeKind(kind) ? kind : undefined,
    resourceFormat: book ? "book" as const : undefined,
    readingStatus: book && Object.hasOwn(readingStatusLabels, status) ? status : undefined,
    revisitOnOrBefore: view === "active" && params.get("revisit") === "due" ? today : undefined,
    projectId: params.get("area") || undefined,
    knowledgeGoalId: params.get("goal") || undefined,
    searchText: search.trim().toLowerCase()
  };
}

function filterLibraryItems(state: AppState, options: ReturnType<typeof libraryOptions>) {
  return createKnowledgeFilter(state, {
    resourceFormat: options.resourceFormat,
    readingStatus: options.readingStatus,
    revisitOnOrBefore: options.revisitOnOrBefore,
    knowledgeKind: options.knowledgeKind,
    searchText: options.searchText,
    projectId: options.projectId,
    goalId: options.knowledgeGoalId,
    visibility: options.knowledgeVisibility
  });
}

function DraftResultCount({ options }: { options: ReturnType<typeof libraryOptions> }) {
  const page = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, options);
  const count = page.data?.totalCount;
  if (count == null) return <>{t("Pokaż wyniki")}</>;
  const form = new Intl.PluralRules(locale).select(count);
  return <>{t("Pokaż {0} {1}", count, form === "one" ? t("wpis") : form === "few" ? t("wpisy") : t("wpisów"))}</>;
}

export function KnowledgePage() {
  const desktop = useDesktopLayout();
  const mobile = useMobileLayout();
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
    applyFilters(next);
  };
  const clearFilters = () => changeFilters((next) => libraryFilterKeys.forEach((key) => next.delete(key)));
  const clearCriteria = () => changeFilters((next) => {
    for (const key of ["q", ...libraryFilterKeys]) if (key !== "visibility") next.delete(key);
  });
  const section = params.get("section") === "inbox" ? "inbox" : "library";
  const previewId = section === "library" ? params.get("preview") ?? undefined : undefined;
  const kind = (params.get("kind") ?? "all") as KnowledgeKind | "all";
  const now = useWorkspaceClock();
  const today = localDateForTimeZone(now, state.workspaceTimezone);
  const normalized = knowledgeSearchText(query.trim());
  const options = useMemo(() => libraryOptions(params, query, today), [params, query, today]);
  const { readingStatus, revisitOnOrBefore, knowledgeVisibility: view } = options;
  const pilotAvailable = import.meta.env.DEV && import.meta.env.VITE_DEMO_TOPIC_SEARCH === "true" &&
    mode === "demo" && user?.id === "demo-user" && normalized && view === "active" && state.knowledge.length <= 500;
  const canSwitchLayout = view === "active" && !normalized && !options.knowledgeKind && !revisitOnOrBefore;
  const flat = params.get("layout") === "list";
  const requestSections = canSwitchLayout && !flat;
  const toggleLayout = () => changeFilters(next => {
    if (flat) next.delete("layout"); else next.set("layout", "list");
  });
  const showDue = view === "active" && section === "library" && !revisitOnOrBefore;
  const duePage = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 1, {
    ...options, searchText: options.searchText || undefined, revisitOnOrBefore: today
  }, showDue);
  const dueCount = showDue && !duePage.isError ? duePage.data?.totalCount : undefined;
  const knowledgePage = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, requestSections ? { ...options, knowledgeGrouped: true } : options);
  const grouped = requestSections && knowledgePage.data?.knowledgeGrouped !== false;
  const booksOnly = options.resourceFormat === "book";
  const statusParam = params.get("readingStatus");
  const goalFilter = options.knowledgeGoalId;
  const areaFilter = options.projectId;
  const project = state.areas.find((area) => area.id === areaFilter);
  const group = state.goals.find((goal) => goal.id === goalFilter);
  const viewParam = params.get("visibility");
  const [filterDraft, setFilterDraft] = useState<{ search: string; params: URLSearchParams; focusProject?: boolean }>();
  const pendingFilters = filterDraft?.search === location.search ? filterDraft.params : undefined;
  const filterFields = pendingFilters ?? params;
  const draftBooksOnly = filterFields.get("format") === "book";
  const draftVisibility = filterFields.get("visibility") ?? "active";
  const changeFilterDraft = (change: (next: URLSearchParams) => void) => setFilterDraft((current) => {
    if (!current) return current;
    const next = new URLSearchParams(current.params);
    change(next);
    return { ...current, params: next };
  });
  const setDraftFilter = (key: string, value: string) => changeFilterDraft((next) => {
    if (value) next.set(key, value); else next.delete(key);
    if (key === "visibility" && value) next.delete("revisit");
  });
  const libraryViewParams = (visibility: View) => {
    const next = new URLSearchParams(params);
    if (visibility === "active") next.delete("visibility");
    else {
      next.set("visibility", visibility);
      next.delete("revisit");
    }
    for (const key of ["preview", "item", "status", "capture", "organize"]) next.delete(key);
    return next;
  };
  const changeLibraryView = (visibility: View) => applyFilters(libraryViewParams(visibility));
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [openActions, setOpenActions] = useState<{ item: KnowledgeItem; trigger: HTMLButtonElement }>();
  const previewTriggerRef = useRef<HTMLElement | null>(null);
  const previewCloseFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const target = previewCloseFocusRef.current;
    if (previewId || !target) return;
    previewCloseFocusRef.current = null;
    (target.isConnected ? target : filterButtonRef.current)?.focus({ preventScroll: true });
  }, [previewId]);
  const [previewCheck, setPreviewCheck] = useState<{ search: string; item: KnowledgeItem }>();
  const [createdItems, setCreatedItems] = useState<{ workspaceId: string | undefined; ids: string[]; listAddress?: string }>({ workspaceId: state.workspaceId, ids: [] });
  const newInboxPage = useWorkspaceInfinitePage<InboxItem>("inbox", 50, { inboxStatus: "unprocessed" });
  const newInboxCount = newInboxPage.data?.totalCount;
  const appliedKind = options.knowledgeKind;
  const searchCriterion = query.trim() ? { key: "q", label: t("Fraza: {0}", query.trim()) } : undefined;
  const activeFilters = [
    appliedKind ? { key: "kind", label: knowledgeKindLabels[appliedKind] } : null,
    booksOnly ? { key: "format", label: t("Książki") } : null,
    readingStatus ? { key: "readingStatus", label: readingStatusLabels[readingStatus] } : null,
    project ? { key: "area", label: t("Projekt: {0}", project.name) } : null,
    group ? { key: "goal", label: t("Grupa działań: {0}", group.title) } : null,
    view !== "active" ? { key: "visibility", label: visibilityLabels[view] } : null,
    revisitOnOrBefore ? { key: "revisit", label: t("Do powrotu") } : null
  ].filter((filter) => filter !== null);
  const appliedCriteria = searchCriterion ? [searchCriterion, ...activeFilters] : activeFilters;
  const historyKey = recentKnowledgeKey(mode, user?.id, state.workspaceId);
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
    if (view !== "active" && next.has("revisit")) { next.delete("revisit"); changed = true; }
    if (!loading && goalFilter && !group) { next.delete("goal"); changed = true; }
    if (!loading && areaFilter && !project) { next.delete("area"); changed = true; }
    if (changed) setParams(next, { replace: true });
  }, [areaFilter, booksOnly, goalFilter, group, kind, loading, params, project, readingStatus, setParams, statusParam, view, viewParam]);
  useEffect(() => {
    if (section !== "library") return;
    const receive = (event: Event) => {
      const { id, mode } = (event as CustomEvent<{ id: string; mode: string }>).detail;
      if (mode === "library") setCreatedItems((current) => ({
        workspaceId: state.workspaceId,
        ids: [...(current.workspaceId === state.workspaceId ? current.ids.filter((entry) => entry !== id) : []), id],
        listAddress: address
      }));
    };
    window.addEventListener("creation:succeeded", receive);
    return () => window.removeEventListener("creation:succeeded", receive);
  }, [address, section, state.workspaceId]);
  const knowledgeItems = useMemo(() => {
    const localById = new Map(state.knowledge.map((item) => [item.id, item]));
    const merged = new Map((knowledgePage.data?.items ?? (grouped || knowledgePage.isPending ? [] : state.knowledge)).map((pageItem) => {
      const localItem = localById.get(pageItem.id);
      return [pageItem.id, localItem && (localItem.version ?? 0) > (pageItem.version ?? 0) ? localItem : pageItem];
    }));
    // Keep successful creates visible even while the first page is refreshing.
    // Do not merge unrelated cached records that may no longer match the server page.
    if (!grouped && createdItems.workspaceId === state.workspaceId) for (const id of createdItems.ids) {
      const item = localById.get(id);
      if (item && !merged.has(id)) merged.set(id, item);
    }
    return [...merged.values()];
  }, [createdItems, grouped, knowledgePage.data, knowledgePage.isPending, state.knowledge, state.workspaceId]);
  const contextFor = useKnowledgeContexts(state, knowledgeItems);
  const sourceByNote = useMemo(() => new Map(state.knowledgeLinks.flatMap((link) => link.meaning === "source" && link.targetKnowledgeItemId ? [[link.knowledgeItemId, link.targetKnowledgeItemId] as const] : [])), [state.knowledgeLinks]);
  const listedSourceIds = knowledgeItems.flatMap((item) => {
    const source = item.type === "note" && sourceByNote.get(item.id);
    return source ? [source] : [];
  });
  const previewSourceId = previewId ? sourceByNote.get(previewId) : undefined;
  const sourceBookIds = [...new Set(previewSourceId ? [...listedSourceIds, previewSourceId] : listedSourceIds)].sort();
  const sourceBooksQuery = useQuery({
    queryKey: ["knowledge-source-books", mode, state.workspaceId, user?.id, sourceBookIds],
    enabled: sourceBookIds.length > 0,
    queryFn: async () => mode === "demo" ? state.knowledge.filter((item) => sourceBookIds.includes(item.id))
      : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(sourceBookIds)
  });
  const sourceBooksById = new Map([...(sourceBooksQuery.data ?? []), ...state.knowledge].map((item) => [item.id, item]));
  const matches = useMemo(() => filterLibraryItems(state, options), [state, options]);
  const serverItems = new Set(mode !== "demo" ? knowledgePage.data?.items : []);
  const serverItemIds = new Set([...serverItems].map((item) => item.id));
  const results = knowledgeItems.filter((item) => {
    if (knowledgeVisibility(item) !== view) return false;
    // Project links through completed actions may exist only on the server.
    if (grouped ? serverItemIds.has(item.id) : serverItems.has(item)) return true;
    return matches(item);
  });
  if (!grouped) results.sort((left, right) => {
    const order = knowledgeSortValue(left, normalized, revisitOnOrBefore).localeCompare(knowledgeSortValue(right, normalized, revisitOnOrBefore)) || left.id.localeCompare(right.id);
    return revisitOnOrBefore ? order : -order;
  });
  const duplicateTitles = duplicateKnowledgeResultTitles(results);
  const duplicateResultIds = new Set(knowledgePage.data?.duplicateResultIds);
  const totalCount = knowledgePage.data?.totalCount ?? results.length;
  const hasPartialResults = !grouped && results.length > 0 && results.length < totalCount;
  const loadingResults = loading || knowledgePage.isPending || (knowledgePage.isFetching && !results.length);
  const emptyResults = !loadingResults && !knowledgePage.isError && !results.length;
  const searchArchive = emptyResults && totalCount === 0 && view === "active" && Boolean(normalized);
  const restoreCardId = readNavigationRestore(address)?.sourceCardId;
  const restoreItemId = restoreCardId?.startsWith("knowledge-") ? restoreCardId.slice("knowledge-".length) : undefined;
  const restoreItem = restoreItemId ? state.knowledge.find((item) => item.id === restoreItemId) : undefined;
  const restoreRowMissing = Boolean(restoreItemId && !results.some((item) => item.id === restoreItemId));
  const needsRestorePage = section === "library" && !grouped && Boolean(restoreRowMissing && (!restoreItem || matches(restoreItem)) && knowledgePage.hasNextPage && !knowledgePage.isFetchNextPageError);
  const { fetchNextPage, isFetching } = knowledgePage;
  useEffect(() => {
    if (needsRestorePage && !isFetching && fetchNextPage) void fetchNextPage();
  }, [fetchNextPage, isFetching, needsRestorePage]);
  const listedPreview = previewId ? results.find((item) => item.id === previewId) : undefined;
  const { item: resolvedPreview, query: previewQuery } = useKnowledgeItem(previewId, listedPreview);
  const pendingPreview = previewCheck?.search === params.toString() && previewCheck.item.id === previewId ? previewCheck.item : undefined;
  const previewMatch = useQuery({
    queryKey: ["workspace-page", "knowledge-preview-match", state.workspaceId, user?.id, pendingPreview?.id, options],
    enabled: Boolean(pendingPreview && state.workspaceId && !listedPreview),
    staleTime: 0,
    queryFn: async () => {
      if (!pendingPreview || !state.workspaceId) return false;
      const { createSupabaseWorkspaceRepository } = await import("../data/supabaseWorkspaceRepository");
      const page = await createSupabaseWorkspaceRepository().loadPage({
        ...options, workspaceId: state.workspaceId, collection: "knowledge", knowledgeItemId: pendingPreview.id, pageSize: 1
      });
      return page.items.some((item) => item.id === pendingPreview.id);
    }
  });
  const previewItem = resolvedPreview ?? pendingPreview;
  useEffect(() => {
    if (!pendingPreview) return;
    if (listedPreview || (resolvedPreview && previewMatch.data === true && !previewMatch.isFetching)) {
      setPreviewCheck(undefined);
    } else if (previewMatch.isSuccess && !previewMatch.isFetching && previewMatch.data === false) {
      const next = new URLSearchParams(params);
      next.delete("preview");
      setParams(next, { replace: true });
      setPreviewCheck(undefined);
    }
  }, [listedPreview, params, pendingPreview, previewMatch.data, previewMatch.isFetching, previewMatch.isSuccess, resolvedPreview, setParams]);
  const applyFilters = (updated: URLSearchParams) => {
    const next = new URLSearchParams(updated);
    const search = next.toString();
    if (previewItem && next.get("section") !== "inbox" && next.has("preview") && search !== params.toString()) {
      if (mode === "supabase") {
        setPreviewCheck({ search, item: previewItem });
      } else {
        const nextOptions = libraryOptions(next, next.get("q") ?? "", today);
        if (!filterLibraryItems(state, nextOptions)(previewItem)) next.delete("preview");
      }
    }
    setParams(next);
  };
  const lastCreatedId = createdItems.workspaceId === state.workspaceId && createdItems.listAddress === address ? createdItems.ids.at(-1) : undefined;
  const lastCreated = lastCreatedId ? state.knowledge.find((item) => item.id === lastCreatedId) : undefined;
  const createdOutsideView = lastCreated && !serverItemIds.has(lastCreated.id) && !matches(lastCreated);
  const openPreview = (item: KnowledgeItem, trigger: HTMLElement) => {
    previewTriggerRef.current = trigger;
    const next = new URLSearchParams(params);
    next.set("preview", item.id);
    setParams(next, { replace: true });
  };
  const closePreview = () => {
    const next = new URLSearchParams(params);
    next.delete("preview");
    const fallback = Array.from(document.querySelectorAll<HTMLElement>(".knowledge-title-link")).find((link) => link.closest("[data-navigation-card-id]")?.getAttribute("data-navigation-card-id") === (previewItem ? navigationCardId("knowledge", previewItem.id) : undefined));
    previewCloseFocusRef.current = previewTriggerRef.current?.isConnected ? previewTriggerRef.current : fallback ?? filterButtonRef.current;
    previewTriggerRef.current = null;
    setParams(next, { replace: true });
    setPreviewCheck(undefined);
  };
  const changeVisibility = async (item: KnowledgeItem, visibility: View) => {
    const previous = knowledgeVisibility(item);
    await setVisibility("knowledge", item.id, visibility);
    notifyUndo({
      event: visibility === "archived" ? "archived" : "changed",
      message: visibility === "archived" ? t("„{0}” przeniesiono do Archiwum.", item.title)
        : visibility === "trashed" ? t("„{0}” przeniesiono do Kosza.", item.title) : t("„{0}” przywrócono.", item.title),
      undo: () => setVisibility("knowledge", item.id, previous),
      action: visibility === "active" ? undefined : { label: visibility === "archived" ? t("Otwórz archiwum") : t("Otwórz kosz"), onClick: () => {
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
    <ActionFilterControl initialFocusSelector={filterDraft?.focusProject ? "#library-project" : undefined} inline={!desktop} label={desktop ? t("Filtry") : undefined} count={activeFilters.length} triggerRef={filterButtonRef} dialogTitle={t("Filtry Biblioteki")}
      ariaLabel={activeFilters.length ? t("Filtry Biblioteki, aktywne: {0}", activeFilters.length) : t("Filtry Biblioteki")} active={activeFilters.length > 0} open={Boolean(pendingFilters)}
      onOpenChange={(open) => setFilterDraft(open ? { search: location.search, params: new URLSearchParams(params) } : undefined)}
      footer={<>
        <Button variant="ghost" disabled={!libraryFilterKeys.some((key) => filterFields.has(key))} onClick={() => changeFilterDraft((next) => libraryFilterKeys.forEach((key) => next.delete(key)))}>{t("Resetuj")}</Button>
        <Button variant="primary" onClick={() => {
          if (pendingFilters && pendingFilters.toString() !== params.toString()) applyFilters(pendingFilters);
          setFilterDraft(undefined);
        }}>{pendingFilters && <DraftResultCount options={libraryOptions(filterFields, query, today)} />}</Button>
      </>}>
      <div className="knowledge-filter-fields">
        <label><span>{t("Rodzaj")}</span><select aria-label={t("Rodzaj Wiedzy")} value={draftBooksOnly ? "resource" : filterFields.get("kind") ?? "all"} onChange={(event) => changeFilterDraft((next) => {
          for (const key of ["kind", "format", "readingStatus"]) next.delete(key);
          if (event.target.value !== "all") next.set("kind", event.target.value);
        })}>
          <option value="all">{t("Wszystkie rodzaje")}</option>
          {filterableKnowledgeKinds.map((value) => <option key={value} value={value}>{knowledgeKindLabels[value]}</option>)}
        </select></label>
        <label><span>{t("Projekt")}</span><select id="library-project" aria-label={t("Filtr Projektu")} value={filterFields.get("area") ?? ""} onChange={(event) => changeFilterDraft((next) => {
          const area = event.target.value;
          if (area) next.set("area", area); else next.delete("area");
          if (area && !state.goals.some((goal) => goal.id === next.get("goal") && goal.areaId === area)) next.delete("goal");
        })}>
          <option value="">{t("Wszystkie projekty")}</option>{state.areas.filter((area) => area.visibility === "active" || area.id === areaFilter).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
        </select></label>
        {(draftBooksOnly || filterFields.get("kind") === "resource") && <label><span>{t("Forma materiału")}</span><select value={draftBooksOnly ? "book" : ""} onChange={(event) => changeFilterDraft((next) => {
          next.delete("readingStatus");
          if (event.target.value) { next.delete("kind"); next.set("format", "book"); }
          else { next.delete("format"); next.set("kind", "resource"); }
        })}><option value="">{t("Wszystkie formy")}</option><option value="book">{t("Książki")}</option></select></label>}
        {draftBooksOnly ? <label><span>{t("Status czytania")}</span><select aria-label={t("Filtr statusu czytania")} value={filterFields.get("readingStatus") ?? ""} onChange={(event) => setDraftFilter("readingStatus", event.target.value)}>
          <option value="">{t("Wszystkie statusy")}</option>{Object.entries(readingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label> : null}
      </div>
      <details className="knowledge-more-filters" open={hasMoreFilters || undefined}>
        <summary>{t("Więcej filtrów")}</summary>
        <div className="knowledge-filter-fields">
          <label><span>{t("Grupa działań")}</span><select aria-label={t("Filtr grupy")} value={filterFields.get("goal") ?? ""} onChange={(event) => setDraftFilter("goal", event.target.value)}>
            <option value="">{t("Wszystkie grupy")}</option>{state.goals.filter((goal) => (goal.visibility === "active" || goal.id === goalFilter) && (!filterFields.get("area") || goal.areaId === filterFields.get("area") || goal.id === filterFields.get("goal"))).map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
          </select></label>
          <label><span>{t("Widoczność")}</span><select aria-label={t("Widoczność Biblioteki")} value={draftVisibility} onChange={(event) => setDraftFilter("visibility", event.target.value === "active" ? "" : event.target.value)}>
            {Object.entries(visibilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        <label className="checkbox-field knowledge-revisit-filter"><input type="checkbox" disabled={draftVisibility !== "active"} checked={draftVisibility === "active" && filterFields.get("revisit") === "due"} onChange={(event) => setDraftFilter("revisit", event.target.checked ? "due" : "")} /><span>{t("Tylko wpisy do powrotu")}</span></label>
        {draftVisibility !== "active" ? <p className="muted-copy">{t("Daty powrotu dotyczą aktywnych wpisów.")}</p> : null}
      </details>
    </ActionFilterControl>
  ) : null;
  const libraryMenu = section === "library" ? <AddMenu iconOnly label={t("Widoki Biblioteki")} ariaLabel={t("Widoki Biblioteki")} items={[
    { label: visibilityLabels.active, icon: <BookMarked aria-hidden="true" />, checked: view === "active", onClick: () => changeLibraryView("active") },
    { label: visibilityLabels.archived, icon: <Archive aria-hidden="true" />, checked: view === "archived", onClick: () => changeLibraryView("archived") },
    { label: visibilityLabels.trashed, icon: <Trash2 aria-hidden="true" />, checked: view === "trashed", onClick: () => changeLibraryView("trashed") },
    ...(mobile && canSwitchLayout ? [{ label: flat ? t("Według rodzaju") : t("Wszystkie"), icon: <BookMarked aria-hidden="true" />, onClick: toggleLayout }] : [])
  ]} /> : null;

  const archiveAddress = { search: `?${libraryViewParams("archived")}` };
  const returnToActive = section === "library" && view !== "active" && <LinkButton asChild variant="ghost" className="knowledge-library-shortcut">
    <Link to={{ search: libraryViewParams("active").toString() }}>{t("Wróć do aktywnych")}</Link>
  </LinkButton>;
  const renderResults = (items: KnowledgeItem[], label: string) => (
    <ul className="workspace-list knowledge-result-list" role="list" aria-label={label}>
      {items.map((item) => {
        const mutationKey = `visibility:${item.id}`;
        const sourceId = sourceByNote.get(item.id);
        const sourceBook = sourceId ? sourceBooksById.get(sourceId) : undefined;
        const { projects, actionTitle } = contextFor(item.id);
        const namedProjects = projects.map(area => area.name);
        const onlyGroup = !namedProjects.length && state.knowledgeLinks.find((link) => link.knowledgeItemId === item.id && link.goalId)?.goalId;
        const groupTitle = onlyGroup && state.goals.find((group) => group.id === onlyGroup)?.title;
        const excerpt = knowledgeDisplayDetail(item);
        const duplicate = item.type === "artifact" && (duplicateResultIds.has(item.id) || duplicateTitles.has(knowledgeResultTitleKey(item.title)));
        const showResultExcerpt = (duplicate || item.type === "resource") && Boolean(excerpt) && excerpt !== item.sourceUrl;
        const sourceHref = safeHttpUrl(item.sourceUrl) ?? (/^\S+$/.test(excerpt) ? safeHttpUrl(excerpt) : undefined);
        const projectLabel = namedProjects.length ? `${namedProjects[0]}${namedProjects.length > 1 ? ` +${namedProjects.length - 1}` : ""}` : groupTitle;
        const bookContext = item.resourceFormat === "book" && [item.readingStatus === "reading" && readingPositionLabel(item), item.resourceAuthor, item.readingStatus && readingStatusLabels[item.readingStatus]].filter(Boolean).join(" · ");
        const revisitContext = item.revisitOn && t("Powrót: {0}", formatActionDate(item.revisitOn, state.workspaceTimezone));
        const inboxContext = item.sourceInboxItemId && t("Źródło: Skrzynka");
        const metadata = [revisitContext, bookContext, projectLabel || actionTitle].filter(Boolean).join(" · ")
          || inboxContext || (sourceHref && new URL(sourceHref).hostname);
        const titleIndex = normalized ? knowledgeSearchText(item.title).indexOf(normalized) : -1;
        const snippet = titleIndex < 0 && knowledgeMatch(item, namedProjects, normalized);
        const context = metadata || (!sourceBook && !snippet && !showResultExcerpt && excerpt);
        return <li className="workspace-list-row knowledge-result-row" key={item.id} data-navigation-card-id={navigationCardId("knowledge", item.id)} data-preview-selected={previewItem?.id === item.id || undefined} tabIndex={-1}>
          <div className="knowledge-result-content">
            <NavigationLink className="knowledge-title-link" aria-label={item.title} to={routeForEntity({ type: "knowledge", id: item.id })} breadcrumbs={[{ label: t("Wiedza"), to: address }]} returnTo={address} returnLabel={t("Wróć do Wiedzy")} sourceCardId={navigationCardId("knowledge", item.id)}><strong className="line-clamp-2">{titleIndex < 0 ? item.title : <>
              {titleIndex > 16 && "…"}{item.title.slice(Math.max(0, titleIndex - 16), titleIndex)}<mark>{item.title.slice(titleIndex, titleIndex + normalized.length)}</mark>{item.title.slice(titleIndex + normalized.length)}
            </>}</strong></NavigationLink>
            <div className="knowledge-result-meta">
              {(normalized || item.resourceFormat !== "book") && <KnowledgeKindBadge kind={item.type} compact />}
              {item.resourceFormat === "book" && <span className="knowledge-result-book"><BookMarked aria-hidden="true" />{t("Książka")}</span>}
              {context && (!sourceBook || projectLabel || actionTitle || revisitContext) ? <span className="line-clamp-1" title={context}>{context}</span> : null}
              {sourceBook && !revisitOnOrBefore ? <NavigationLink className="knowledge-result-source line-clamp-1" to={routeForEntity({ type: "knowledge", id: sourceBook.id })} breadcrumbs={[{ label: t("Wiedza"), to: address }]} returnTo={address} returnLabel={t("Wróć do Wiedzy")} sourceCardId={navigationCardId("knowledge", item.id)}>{t("Źródło:")}{" "}{sourceBook.title}</NavigationLink> : null}
            </div>
            {(snippet || showResultExcerpt) && <p className="knowledge-result-excerpt line-clamp-2">{snippet || excerpt}</p>}
            {mutation.error(mutationKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(mutationKey)} <button type="button" onClick={() => void mutation.retry(mutationKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
          </div>
          <div className="knowledge-result-actions">
            <button type="button" className="button button-ghost knowledge-preview-trigger" aria-label={t("Podejrzyj Wiedzę: {0}", item.title)} title={t("Podgląd")} aria-expanded={previewItem?.id === item.id} aria-controls={previewItem?.id === item.id ? "knowledge-preview" : undefined} onClick={(event) => openPreview(item, event.currentTarget)}><PanelRightOpen aria-hidden="true" /></button>
            <Button variant="ghost" className="knowledge-row-menu" loading={mutation.isBusy(mutationKey)} aria-label={t("Więcej opcji: {0}", item.title)} aria-haspopup="dialog" title={t("Więcej opcji")} onClick={(event) => setOpenActions({ item, trigger: event.currentTarget })}><MoreHorizontal aria-hidden="true" /></Button>
          </div>
        </li>;
      })}
    </ul>
  );

  return (
    <AppShell navigationReady={section === "inbox" || (!loadingResults && !needsRestorePage)} addAction={{ label: t("Dodaj"), ariaLabel: section === "library" ? t("Dodaj nowy element Wiedzy") : t("Dodaj do Skrzynki"), quickAdd: creationRequest }}
      searchScope={section === "library" ? {
        label: searchLabels[view], query, knowledgeFilters: options,
        onSearch: (value) => {
          if (value === query) return;
          changeFilters((next) => {
            if (value) next.set("q", value); else next.delete("q");
          });
        },
        onSelect: (id, term) => {
          const next = new URLSearchParams(params);
          next.delete("preview");
          next.set("q", term);
          const returnTo = location.pathname + "?" + next;
          if (returnTo !== address) navigate(returnTo, { replace: true });
          const navigation = { breadcrumbs: [{ label: t("Wiedza"), to: returnTo }], returnTo, returnLabel: t("Wróć do Wiedzy"), language, scrollY: window.scrollY };
          rememberNavigationState(navigation);
          navigate(routeForEntity({ type: "knowledge", id }), { state: navigation });
        }
      } : undefined}>

      <PageHeading title={desktop && section === "inbox" ? t("Skrzynka") : t("Wiedza")} className="knowledge-heading" action={desktop && section === "library" ? <>{libraryFilters}{returnToActive}{libraryMenu}</> : undefined} />
      {!desktop ? <div className="knowledge-view-switcher">
        <div className="knowledge-top-tabs" role="tablist" aria-label={t("Widoki Wiedzy")} onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const target = event.key === "Home" ? "library" : event.key === "End" ? "inbox" : section === "library" ? "inbox" : "library";
          event.currentTarget.querySelector<HTMLElement>(`#knowledge-tab-${target}`)?.focus();
          if (target !== section) switchSection(target);
        }}>
          <button type="button" role="tab" id="knowledge-tab-library" aria-controls="knowledge-section" aria-selected={section === "library"} tabIndex={section === "library" ? 0 : -1} onClick={() => { if (section !== "library") switchSection("library"); }}>{t("Biblioteka")}</button>
          <button type="button" role="tab" id="knowledge-tab-inbox" aria-controls="knowledge-section" aria-selected={section === "inbox"} tabIndex={section === "inbox" ? 0 : -1} onClick={() => { if (section !== "inbox") switchSection("inbox"); }}>{t("Skrzynka")}{newInboxCount ? <small><span className="sr-only">{t("Nowe wpisy:")}{" "}</span>{newInboxCount}</small> : null}</button>
        </div>
        {libraryFilters}
        {libraryMenu}
      </div> : null}
      {!desktop && returnToActive ? <div className="knowledge-mobile-library-shortcut">{returnToActive}</div> : null}
      <div id="knowledge-section" role={desktop ? undefined : "tabpanel"} aria-labelledby={desktop ? undefined : `knowledge-tab-${section}`}>
      {section === "inbox" ? <KnowledgeInbox /> : <>
      <div className={`knowledge-workspace${previewItem ? " has-preview" : ""}`} onKeyDown={(event) => {
        if (event.key === "Escape" && previewItem && !document.querySelector('[aria-modal="true"]')) { event.preventDefault(); closePreview(); }
      }}>
      <div className="knowledge-collection"
        tabIndex={grouped && restoreRowMissing && !previewId ? -1 : undefined}
        data-navigation-card-id={grouped && restoreRowMissing && !previewId ? restoreCardId : undefined}>
        <div className="library-shortcuts">
          <Button variant="ghost" aria-haspopup="dialog" onClick={() => setFilterDraft({ search: location.search, params: new URLSearchParams(params), focusProject: true })}>{t("Projekt")}</Button>
          {dueCount ? <Button variant="ghost" onClick={() => changeFilters(next => next.set("revisit", "due"))}>{t("Do powrotu")} · {dueCount}</Button> : null}
          {!mobile && canSwitchLayout ? <Button variant="ghost" onClick={toggleLayout}>{flat ? t("Według rodzaju") : t("Wszystkie")}</Button> : null}
        </div>
        {historyKey && !loading && requestSections && !hasSearchCriteria &&
          <RecentKnowledge key={historyKey} storageKey={historyKey} returnTo={address} demo={mode === "demo"} />}
        {createdOutsideView ? <div className="knowledge-save-notice">
          <span role="status">{t("Wpis zapisano. Nie pasuje do bieżącego widoku.")}</span>
          <NavigationLink to={routeForEntity({ type: "knowledge", id: lastCreated.id })} breadcrumbs={[{ label: t("Wiedza"), to: address }]} returnTo={address} returnLabel={t("Wróć do Wiedzy")}>{t("Otwórz wpis")}</NavigationLink>
        </div> : null}
        {appliedCriteria.length ? <div className="knowledge-results-summary">
          <div className="knowledge-active-filters" role="group" aria-label={t("Zastosowane kryteria")}>
            {appliedCriteria.map(({ label, key }) => <Button key={key} className="knowledge-filter-chip" variant="ghost" aria-label={key === "q" ? t("Usuń frazę: {0}", query.trim()) : t("Usuń filtr: {0}", label)} onClick={() => {
              filterButtonRef.current?.focus({ preventScroll: true });
              removeFilter(key);
            }}><span>{label}</span><X aria-hidden="true" /></Button>)}
          </div>
          {activeFilters.length >= 2 ? <Button className="knowledge-reset-filters" variant="ghost" onClick={() => {
            filterButtonRef.current?.focus({ preventScroll: true });
            clearFilters();
          }}>{t("Wyczyść wszystkie")}</Button> : null}
        </div> : null}
      {loadingResults ? <ListSkeleton label={t("Ładowanie Wiedzy")} /> : null}
      {!loadingResults && knowledgePage.isError && (!knowledgePage.data || !results.length) ? <p className="inline-mutation-error" role="alert">{t("Nie udało się pobrać Biblioteki Wiedzy.")}{" "}<button type="button" onClick={() => void knowledgePage.refetch()}>{t("Spróbuj ponownie")}</button></p> : null}
      {knowledgePage.isFetchNextPageError ? <p className="inline-mutation-error" role="alert">{t("Nie udało się pobrać kolejnej strony. Dotychczasowe wyniki pozostają dostępne.")}{" "}<button type="button" onClick={() => void knowledgePage.fetchNextPage()}>{t("Ponów tę stronę")}</button></p> : null}
      {results.length ? grouped ? (
        <div className="knowledge-library-sections">
          {filterableKnowledgeKinds.map((value) => {
            const items = results.filter((item) => item.type === value);
            if (!items.length) return null;
            const label = knowledgeSectionLabels[value];
            const headingId = `knowledge-section-${value}`;
            const count = knowledgePage.data?.kindCounts?.[value] ?? items.length;
            const next = new URLSearchParams(params);
            next.set("kind", value);
            next.delete("preview");
            return <section key={value} aria-labelledby={headingId}>
              <div className="knowledge-section-heading">
                <h2 id={headingId}>{label}</h2>
                <span className="knowledge-section-count">{count}</span>
                {count > knowledgeSectionSize ? <LinkButton asChild variant="ghost" className="knowledge-section-all">
                  <Link to={{ search: `?${next}` }} aria-describedby={headingId} onClick={(event) => {
                    if (event.detail === 0) filterButtonRef.current?.focus({ preventScroll: true });
                  }}>{t("Pokaż wszystkie")}</Link>
                </LinkButton> : null}
              </div>
              {renderResults(items, label)}
            </section>;
          })}
        </div>
      ) : renderResults(results, t("Wyniki w Bibliotece")) : emptyResults ? <EmptyState icon={<BookMarked />}
        title={pilotAvailable ? t("Brak dosłownych dopasowań") : hasSearchCriteria ? t("Brak pasujących wpisów") : view === "archived" ? t("Archiwum jest puste") : view === "trashed" ? t("Kosz jest pusty") : t("Biblioteka jest pusta")}
        detail={hasSearchCriteria ? t("Zmień frazę lub filtry.") : view === "active" ? t("Dodaj notatkę, materiał lub decyzję.") : t("Wróć do aktywnych wpisów, aby zobaczyć Bibliotekę.")}
        action={hasSearchCriteria ? searchArchive ? <div className="knowledge-empty-actions">
          <LinkButton asChild variant="default"><Link to={archiveAddress} onClick={(event) => {
            if (event.detail === 0) filterButtonRef.current?.focus({ preventScroll: true });
          }}>{t("Szukaj w Archiwum")}</Link></LinkButton>
          <Button onClick={clearCriteria}>{t("Wyczyść kryteria")}</Button>
        </div> : <Button onClick={clearCriteria}>{t("Wyczyść kryteria")}</Button> : undefined}
      /> : null}
      <p className={hasPartialResults || normalized ? "knowledge-result-count" : "sr-only"} role="status">
        {!loadingResults && (!knowledgePage.isError || knowledgePage.data)
          ? hasPartialResults ? t("{0} z {1} wyników", results.length, totalCount) : t("Wyniki: {0}", grouped ? totalCount : results.length)
          : ""}
      </p>
      {pilotAvailable && !loadingResults && !knowledgePage.isError &&
        <TopicPilot key={JSON.stringify([user?.id,state.workspaceId,options])} state={state} options={options} renderResults={renderResults} />}
      {!grouped && results.length && knowledgePage.hasNextPage ? <div className="list-pagination"><Button loading={knowledgePage.isFetchingNextPage} onClick={() => void knowledgePage.fetchNextPage()}>{t("Wczytaj więcej")}</Button></div> : null}
      </div>
      {previewItem ? <KnowledgePreview item={previewItem} outsideList={!listedPreview && !previewMatch.isFetching} sourceBook={previewSourceId ? sourceBooksById.get(previewSourceId) : undefined} returnTo={address} onClose={closePreview} /> : previewId ? (
        <Modal open title={t("Podgląd Wiedzy")} onClose={closePreview}>
          <div className="knowledge-preview-state">{previewQuery.isPending ? <p role="status">{t("Ładowanie Wiedzy")}</p> : previewQuery.isError
            ? <><p role="alert">{t("Nie udało się wczytać Wiedzy")}</p><Button onClick={() => void previewQuery.refetch()}>{t("Spróbuj ponownie")}</Button></>
            : <p>{t("Nie znaleziono elementu Wiedzy")}</p>}</div>
        </Modal>
      ) : null}
      </div>
      <Modal open={Boolean(openActions)} closeDisabled={Boolean(openActions && mutation.isBusy(`visibility:${openActions.item.id}`))} title={t("Wiedza — więcej opcji")} onClose={() => setOpenActions(undefined)}>{(() => {
        const item = openActions?.item;
        if (!item || !openActions) return null;
        const mutationKey = `visibility:${item.id}`;
        const runAndClose = (operation: () => Promise<void>) => mutation.run(mutationKey, async () => {
          await operation();
          setOpenActions(undefined);
          requestAnimationFrame(() => {
            if (!openActions.trigger.isConnected) filterButtonRef.current?.focus({ preventScroll: true });
          });
        });
        return <fieldset className="mobile-action-sheet knowledge-sheet" disabled={mutation.isBusy(mutationKey)}>
          <Button className="knowledge-menu-preview" onClick={() => {
            setOpenActions(undefined);
            openPreview(item, openActions.trigger);
          }}><PanelRightOpen aria-hidden="true" />{t("Podgląd")}</Button>
          {view === "active" && <KnowledgeRevisit item={item} due={Boolean(revisitOnOrBefore)} run={runAndClose} />}
          {view === "active" ? <><Button loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "archived"))}><Archive />{t("Archiwizuj")}</Button><Button variant="danger" loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "trashed"))}><Trash2 />{t("Przenieś do Kosza")}</Button></> : null}
          {view !== "active" ? <Button loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "active"))}><RotateCcw />{t("Przywróć")}</Button> : null}
          {view === "archived" ? <Button variant="danger" loading={mutation.isBusy(mutationKey)} onClick={() => void runAndClose(() => changeVisibility(item, "trashed"))}><Trash2 />{t("Przenieś do Kosza")}</Button> : null}
          {mutation.error(mutationKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(mutationKey)} <button type="button" onClick={() => void mutation.retry(mutationKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
        </fieldset>;
      })()}</Modal>

      </>}
      </div>
    </AppShell>
  );
}

function TopicPilot({state,options,renderResults}:{state:AppState;options:ReturnType<typeof libraryOptions>;renderResults:(items:KnowledgeItem[],label:string)=>React.ReactNode}) {
  const {user} = useAuth();
  const [enabled,setEnabled] = useState(false);
  const items = useMemo(() => {
    if (!enabled || !user) return [];
    try {
      return thematicMatches(state,{user:user.id,workspace:state.workspaceId ?? "demo-workspace",consent:true},
        {...options,goalId:options.knowledgeGoalId,visibility:options.knowledgeVisibility});
    } catch { return []; }
  },[enabled,user,state,options]);
  return <section className="knowledge-suggestions">
    <Button aria-pressed={enabled} onClick={()=>setEnabled(!enabled)}>{t("Szukaj po znaczeniu")}</Button>
    <p>{t("Demo przeszuka lokalnie tytuły i treści aktywnych wpisów w bieżącym zakresie.")}</p>
    {enabled && (items.length ? <><h2>{t("Sugestie tematyczne")}</h2>{renderResults(items,t("Sugestie tematyczne"))}</> : <p role="status">{t("Brak sugestii tematycznych.")}</p>)}
  </section>;
}
