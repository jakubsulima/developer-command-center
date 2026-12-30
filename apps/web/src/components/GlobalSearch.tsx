import { knowledgeMatch } from "./KnowledgeMatch";
import { useKnowledgeContexts } from "../hooks/useKnowledgeContexts";
import { t } from "../i18n/language";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, Flag, FolderKanban, Inbox, ListChecks, Search, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useStore } from "../app/useStore";
import { GLOBAL_SEARCH_STORAGE_KEY } from "../auth/private-browser-state";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { PageSearchContext, type PageSearchScope } from "./page-search-context";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import type { KnowledgeItem } from "../domain/types";
import { knowledgeKindLabels } from "../domain/labels";

const searchGroups = {
  project: { label: t("Projekty"), icon: FolderKanban },
  goal: { label: t("Grupy działań"), icon: Flag },
  action: { label: t("Działania"), icon: ListChecks },
  knowledge: { label: t("Wiedza"), icon: Archive },
  inbox: { label: t("Skrzynka"), icon: Inbox },
};

interface SearchSuggestion { match?: ReactNode; id: string; title: string; group: string; detail?: string; icon: typeof Flag }
interface SearchResult extends SearchSuggestion { to: string }
type SearchStatus = "empty" | "short" | "loading" | "error" | "success";
const searchDelayMs = 200;
const suggestionLimit = 5;

type SearchState = { query: string; search: ReturnType<typeof useStore>["search"] } & (
  | { status: "loading" | "error" }
  | { status: "success"; results: SearchResult[] }
);

interface SearchProps { initialQuery?: string; id?: string; onNavigate?: () => void; visible?: boolean; disabled?: boolean; autoFocus?: boolean }

export function GlobalSearch(props: SearchProps) {
  const scope = useContext(PageSearchContext);
  return scope ? <PageSearch {...props} scope={scope} /> : <WorkspaceSearch {...props} />;
}

function PageSearch({ scope, id = "global-search", onNavigate, visible = true, disabled = false, autoFocus = false }: SearchProps & { scope: PageSearchScope }) {
  const { label, query, knowledgeFilters, onSearch, onSelect } = scope;
  const [draft, setDraft] = useState<{ label: string; query: string; value: string }>();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number>();
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const currentDraft = draft?.label === label && draft.query === query ? draft : undefined;
  if (draft && !currentDraft) {
    setDraft(undefined);
    setActive(undefined);
  }
  const value = currentDraft?.value ?? query;
  const normalized = value.trim();
  const expanded = open && visible && !disabled && normalized.length > 0;
  const readyToSearch = expanded && normalized.length >= 2 && normalized === debouncedQuery;
  useEffect(() => {
    if (!expanded || normalized.length < 2) return;
    const timer = window.setTimeout(() => setDebouncedQuery(normalized), searchDelayMs);
    return () => window.clearTimeout(timer);
  }, [expanded, normalized]);

  const page = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", suggestionLimit, {
    ...knowledgeFilters, searchText: debouncedQuery.toLowerCase()
  }, readyToSearch);
  const status: SearchStatus = normalized.length < 2 ? "short" : !readyToSearch || page.isPending || (page.isFetching && !page.data) ? "loading" : page.isError ? "error" : "success";
  const { state } = useStore();
  const suggestions = status === "success" ? (page.data?.items ?? []).slice(0, suggestionLimit) : [];
  const contextFor = useKnowledgeContexts(state, suggestions);
  const results: SearchSuggestion[] = suggestions.map((item) => ({
    match: knowledgeMatch(item, contextFor(item.id).projects.map(area => area.name), normalized),
    id: item.id, title: item.title, group: item.resourceFormat === "book" ? t("Książka") : knowledgeKindLabels[item.type], icon: Archive
  }));
  const resultsId = `${id}-results`;
  const selected = active === undefined ? undefined : results[active];
  const choose = (result: SearchSuggestion) => {
    setOpen(false);
    setActive(undefined);
    setDraft(undefined);
    onSelect(result.id, normalized);
    onNavigate?.();
  };

  return <SearchSurface open={open} setOpen={setOpen}>
    <form className="search-wrap page-search-wrap" onSubmit={(event) => {
      event.preventDefault();
      setOpen(false);
      setActive(undefined);
      setDraft(undefined);
      onSearch(normalized);
      onNavigate?.();
    }}>
      <Input id={id} type="search" role="combobox" name="q" aria-label={label} aria-autocomplete="list" aria-expanded={expanded}
        aria-controls={results.length ? resultsId : undefined} aria-describedby={expanded && !results.length ? `${id}-status` : undefined}
        aria-activedescendant={selected ? `${id}-${selected.id}` : undefined}
        autoFocus={autoFocus} disabled={disabled} autoComplete="off" placeholder={label} value={value}
        onFocus={() => { setOpen(true); setActive(undefined); }}
        onChange={(event) => { setDraft({ label, query, value: event.target.value }); setOpen(true); setActive(undefined); }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape" && expanded) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            setActive(undefined);
          } else if (normalized && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setOpen(true);
            if (results.length) setActive((index) => event.key === "ArrowDown"
              ? Math.min((index ?? -1) + 1, results.length - 1)
              : Math.max((index ?? results.length) - 1, 0));
          } else if (event.key === "Enter" && selected) {
            event.preventDefault();
            choose(selected);
          }
        }} />
      <button className="page-search-submit" type="submit" aria-label={t("Szukaj")} disabled={disabled}><Search aria-hidden="true" /></button>
    </form>
    {expanded ? <SearchResults onSearchEverywhere={scope.onSearchEverywhere ? () => { setOpen(false); scope.onSearchEverywhere?.(normalized); } : undefined} total={page.data?.totalCount} id={id} status={status} results={results} active={active} onSelect={choose} onHighlight={setActive} onRetry={() => {
      void page.refetch();
      document.getElementById(id)?.focus();
    }} /> : null}
  </SearchSurface>;
}

function WorkspaceSearch({ initialQuery, id = "global-search", onNavigate, visible = true, disabled = false, autoFocus = false }: SearchProps) {
  const { search } = useStore();
  const navigate = useNavigate();
  const [query, setQuery] = useState(() => initialQuery ?? sessionStorage.getItem(GLOBAL_SEARCH_STORAGE_KEY) ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [state, setState] = useState<SearchState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retryLocked = useRef(false);
  const normalized = query.trim();
  const expanded = open && visible && !disabled && normalized.length > 0;
  const current = state?.query === normalized && state.search === search ? state : null;
  const status = !normalized ? "empty" : normalized.length < 2 ? "short" : current?.status ?? "loading";
  const results = expanded && status === "success" && current?.status === "success" ? current.results : [];
  const resultsId = `${id}-results`;
  const choose = (result: SearchResult) => { setOpen(false); navigate(result.to); onNavigate?.(); };

  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => {
    if (!open || !visible || disabled || normalized.length < 2) { setState(null); return; }
    let activeRequest = true;
    retryLocked.current = true;
    setState({ query: normalized, search, status: "loading" });
    const timer = window.setTimeout(() => {
      void search(normalized, 20).then((items) => {
        if (!activeRequest) return;
        setState({ query: normalized, search, status: "success", results: items.map((item) => ({
          id: `${item.type}-${item.id}`,
          title: item.title,
          detail: item.detail ?? "",
          to: item.route,
          group: searchGroups[item.type].label,
          icon: searchGroups[item.type].icon
        })) });
        retryLocked.current = false;
      }).catch(() => {
        if (!activeRequest) return;
        retryLocked.current = false;
        setState({ query: normalized, search, status: "error" });
      });
    }, searchDelayMs);
    return () => { activeRequest = false; window.clearTimeout(timer); };
  }, [normalized, search, open, visible, disabled, attempt]);
  useEffect(() => { if (query) sessionStorage.setItem(GLOBAL_SEARCH_STORAGE_KEY, query); else sessionStorage.removeItem(GLOBAL_SEARCH_STORAGE_KEY); }, [query]);
  return <SearchSurface open={open} setOpen={setOpen}>
    <div className="search-wrap"><Search /><Input id={id} autoFocus={autoFocus} disabled={disabled} aria-disabled={disabled || undefined} role="combobox" aria-label={t("Szukaj w projektach, grupach, działaniach, bibliotece i skrzynce")} aria-expanded={expanded} aria-controls={results.length ? resultsId : undefined} aria-describedby={expanded && !results.length ? `${id}-status` : undefined} aria-activedescendant={expanded && results[active] ? `${id}-${results[active].id}` : undefined} autoComplete="off" placeholder={t("Szukaj…")} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((value) => results.length ? Math.min(results.length - 1, value + 1) : 0); } if (event.key === "ArrowUp") { event.preventDefault(); setActive((value) => Math.max(0, value - 1)); } if (event.key === "Enter" && results[active]) { event.preventDefault(); choose(results[active]); } if (event.key === "Escape" && expanded) { event.preventDefault(); event.stopPropagation(); setOpen(false); } }} />{query ? <button type="button" aria-label={t("Wyczyść wyszukiwanie")} disabled={disabled} onClick={() => setQuery("")}><X /></button> : null}</div>
    {expanded ? <SearchResults id={id} status={status} results={results} active={active} onSelect={choose} onHighlight={setActive} onRetry={() => {
      if (retryLocked.current) return;
      retryLocked.current = true;
      setActive(0);
      setState({ query: normalized, search, status: "loading" });
      setAttempt((value) => value + 1);
      document.getElementById(id)?.focus();
    }} /> : null}
  </SearchSurface>;
}

function SearchSurface({ open, setOpen, children }: { open: boolean; setOpen: (open: boolean) => void; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open, setOpen]);

  return <div ref={rootRef} className="global-search" onBlur={(event) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>{children}</div>;
}

function searchResultDetail(title: string, detail = "") {
  const heading = title.trim().replace(/\s+/g, " ");
  const description = detail.trim().replace(/\s+/g, " ");
  if (description === heading) return "";
  return description.startsWith(`${heading} `) ? description.slice(heading.length + 1) : description;
}

function SearchResults<T extends SearchSuggestion>({ id, total, results, active, status, onSelect, onHighlight, onRetry, onSearchEverywhere }: {
  onSearchEverywhere?: () => void;
  id: string; total?: number; results: T[]; active?: number; status: SearchStatus;
  onSelect: (result: T) => void; onHighlight: (index: number) => void; onRetry: () => void;
}) {
  return <div className="search-results">
    {onSearchEverywhere && <Button type="button" variant="ghost" onClick={onSearchEverywhere}>{t("Szukaj wszędzie")}</Button>}
    {results.length ? <>
      <div className="search-results-summary" role="status"><span>{t("Wyniki")}</span><strong>{total ?? results.length}</strong></div>
      <div id={`${id}-results`} className="search-result-list" role="listbox" aria-label={t("Wyniki wyszukiwania")}>
        {results.map((result, index) => {
          const { icon: Icon, group, title } = result;
          const detail = searchResultDetail(title, result.detail);
          return <button type="button" tabIndex={-1} id={`${id}-${result.id}`} key={result.id} role="option" aria-label={`${title} — ${group}`} aria-describedby={result.match ? id + "-match-" + index : undefined} aria-selected={index === active} onMouseEnter={() => onHighlight(index)} onClick={() => onSelect(result)}><span className="search-result-icon"><Icon aria-hidden="true" /></span><span className="search-result-copy"><strong>{title}</strong><small>{group}{detail ? ` · ${detail}` : ""}</small>{result.match && <small className="search-match" id={id + "-match-" + index}>{result.match}</small>}</span></button>;
        })}
      </div>
    </> : <div className="search-empty">
      <Search aria-hidden="true" />
      <div id={`${id}-status`} role="status" aria-live="polite">
        <strong>{status === "short" ? t("Wpisz co najmniej 2 znaki") : status === "loading" ? t("Szukanie…") : status === "error" ? t("Nie udało się wyszukać. Spróbuj ponownie.") : t("Brak wyników")}</strong>
        {status === "success" && <p>{t("Spróbuj krótszej frazy.")}</p>}
      </div>
      {status === "error" && <Button type="button" onClick={onRetry}>{t("Ponów")}</Button>}
    </div>}
  </div>;
}
