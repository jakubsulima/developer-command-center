import { knowledgeListExcerpt } from "../domain/knowledgeNote";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { KnowledgeRelationPicker } from "./KnowledgeRelationPicker";
import { Modal } from "./Modal";
import { t } from "../i18n/language";
import { requestActionMaterial } from "./appQuickAddRequest";
import { type ReactNode, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link2, Plus, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useStore } from "../app/useStore";
import type { GoalAction, KnowledgeItem, KnowledgeKind, KnowledgeRelationMeaning } from "../domain/types";
import { knowledgeDefaultRelationMeaning, knowledgeKindLabels, knowledgeRelationMeaningLabels } from "../domain/labels";
import { routeForEntity } from "../domain/routes";
import { Button, Panel } from "./ui";
import { KnowledgeKindBadge } from "./KnowledgeKindBadge";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { NavigationLink } from "./ContextNavigation";
import { navigationCardId, type NavigationBreadcrumb } from "../domain/navigation";

const groups: Array<{ meaning: KnowledgeRelationMeaning; label: string }> = [
  { meaning: "material", label: t("Materiały") },
  { meaning: "result", label: t("Rezultaty") },
  { meaning: "decision", label: t("Decyzje") },
  { meaning: "reference", label: t("Pozostałe") }
];

function allowedMeanings(kind: KnowledgeKind): KnowledgeRelationMeaning[] {
  if (kind === "artifact") return ["result", "material", "reference"];
  if (kind === "decision") return ["decision", "material", "reference"];
  return ["material", "reference"];
}

export function ActionKnowledgeRelations({ action, navigation, variant = "compact", onClosePicker, onAddResult, suggestions }: { suggestions?: ReactNode; action: GoalAction; navigation?: { breadcrumbs: NavigationBreadcrumb[]; returnTo: string; returnLabel: string }; onClosePicker?: () => void; variant?: "compact" | "detail" | "focus"; onAddResult?: () => void }) {
  const { mode, state, linkKnowledge, unlinkKnowledge } = useStore();
  const mutation = useKeyedMutation();
  const readOnly = variant === "focus" || Boolean(action.archivedAt || action.archivedContext);
  const location = useLocation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Partial<Record<KnowledgeRelationMeaning, boolean>>>({});
  const [meaning, setMeaning] = useState<KnowledgeRelationMeaning>("reference");
  const openCreate = () => requestActionMaterial(action);
  const links = state.knowledgeLinks.filter((link) => link.actionId === action.id);
  const missingIds = [...new Set(links.map((link) => link.knowledgeItemId)
    .filter((id) => !state.knowledge.some((item) => item.id === id)))].sort();
  const relatedKnowledge = useQuery({
    queryKey: ["knowledge-related", mode, state.workspaceId, action.id, missingIds],
    enabled: mode === "supabase" && Boolean(state.workspaceId && missingIds.length),
    queryFn: async () => (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(missingIds)
  });
  const restoreCardId = location.state && typeof location.state === "object" && "navigationRestore" in location.state && typeof location.state.navigationRestore === "object" && location.state.navigationRestore && "sourceCardId" in location.state.navigationRestore && typeof location.state.navigationRestore.sourceCardId === "string" ? location.state.navigationRestore.sourceCardId : undefined;
  const [expanded, setExpanded] = useState(() => variant === "detail" || Boolean(restoreCardId && links.some((link) => navigationCardId("knowledge", link.knowledgeItemId) === restoreCardId)));
  const remote = mode === "supabase" && !readOnly && (pickerOpen || Boolean(onClosePicker) || (variant === "compact" && expanded));
  const results = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, {
    knowledgeVisibility: "active", searchText: query.trim() || undefined
  }, remote);
  const candidates = remote ? results.data?.items ?? [] : state.knowledge;
  const available = candidates.filter((item) => !item.archivedAt && !item.trashedAt && !links.some((link) => link.knowledgeItemId === item.id));
  const selected = available.find((item) => item.id === selectedId);
  const roleOptions = useMemo<KnowledgeRelationMeaning[]>(() => selected ? allowedMeanings(selected.type) : ["material", "reference"], [selected]);

  const connect = () => mutation.run(`action-relations:${action.id}`, async () => { if (readOnly || !selected) return; await linkKnowledge(selectedId, { actionId: action.id }, meaning); setSelectedId(""); setQuery(""); onClosePicker?.(); });


  const renderLink = (link: typeof links[number]) => {
    const item = state.knowledge.find((candidate) => candidate.id === link.knowledgeItemId)
      ?? relatedKnowledge.data?.find((candidate) => candidate.id === link.knowledgeItemId);
    const excerpt = item && variant === "detail" ? knowledgeListExcerpt(item) : "";
    const content = item && <>
      <KnowledgeKindBadge kind={item.type} compact />
      <span>{item.title}{excerpt && <small aria-hidden="true" className="action-relation-excerpt line-clamp-2">{excerpt.slice(0, 240)}</small>}</span>
    </>;
    return <span className="action-relation-chip" key={link.id} data-navigation-card-id={item ? navigationCardId("knowledge", item.id) : undefined} tabIndex={item ? -1 : undefined}>{item ? navigation ? <NavigationLink to={routeForEntity({ type: "knowledge", id: item.id })} breadcrumbs={navigation.breadcrumbs} returnTo={navigation.returnTo} returnLabel={navigation.returnLabel} sourceCardId={navigationCardId("knowledge", item.id)}>{content}</NavigationLink> : <Link to={routeForEntity({ type: "knowledge", id: item.id })}>{content}</Link> : <span>{t("Niedostępna Wiedza")}</span>}{!readOnly ? <Button variant="ghost" aria-label={t("Odłącz {0} od Działania", item?.title ?? t("Wiedzę"))} onClick={() => void mutation.run(`action-relations:${action.id}`, () => unlinkKnowledge(link.id))}><X /></Button> : null}</span>;
  };
  const renderGroup = (group: typeof groups[number]) => {
    const groupLinks = links.filter((link) => link.meaning === group.meaning);
    const showAll = expandedGroups[group.meaning] ?? groupLinks.some((link) => navigationCardId("knowledge", link.knowledgeItemId) === restoreCardId);
    const visibleLinks = showAll ? groupLinks : groupLinks.slice(0, 3);
    return <div className="action-relation-group" key={group.meaning}>
      <strong>{group.label}</strong><div className="action-relation-items">
        {visibleLinks.map(renderLink)}
        {groupLinks.length > 3 ? <Button variant="ghost" aria-expanded={showAll} onClick={() => setExpandedGroups((current) => ({ ...current, [group.meaning]: !showAll }))}>{showAll ? t("Pokaż mniej") : t("Pokaż wszystkie ({0})", groupLinks.length)}</Button> : null}
      </div>
    </div>;
  };
  if (!links.length && (readOnly || (variant === "compact" && !onClosePicker))) return null;
  const key = `action-relations:${action.id}`;
  const counts = new Map<string, number>();
  for (const item of available) counts.set(item.title, (counts.get(item.title) ?? 0) + 1);
  const resultSources = new Map(state.knowledgeLinks.filter(link => link.meaning === "result" && link.actionId)
    .map(link => [link.knowledgeItemId, link.actionId]));
  const options = available.filter(item => remote || `${item.title} ${item.detail}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(item => {
    const sourceId = resultSources.get(item.id);
    const extra = (counts.get(item.title) ?? 0) > 1 ? [sourceId && state.actions.find(candidate => candidate.id === sourceId)?.title, item.createdAt?.slice(0, 10), item.detail?.slice(0, 96), item.id.slice(-6)] : [];
    return { id: item.id, label: [knowledgeKindLabels[item.type], item.title, ...extra].filter(Boolean).join(" · ") };
  });
  const picker = <div className={variant === "detail" ? "action-relation-connect action-relation-connect-detail" : "action-relation-connect"}>
    <input type="search" placeholder={t("Szukaj w wiedzy")} aria-label={t("Szukaj w wiedzy")} value={query} disabled={mutation.isBusy(key)}
      onChange={event => { setQuery(event.target.value); setSelectedId(""); }} />
    {query.trim() && !options.length && !results.isFetching && !results.isError && <p role="status">{t("Brak wyników")}</p>}
    <KnowledgeRelationPicker label={t("Podepnij Wiedzę do Działania: {0}", action.title)}
      placeholder={variant === "detail" ? t("Podepnij istniejącą Wiedzę…") : t("Podepnij istniejącą…")}
      options={options} value={selectedId} onChange={id => {
        const next = available.find(item => item.id === id);
        setSelectedId(id);
        setMeaning(next ? knowledgeDefaultRelationMeaning(next.type) : "reference");
      }} loading={remote && results.isLoading} loadingMore={results.isFetchingNextPage}
      loadMore={remote && results.hasNextPage ? () => void results.fetchNextPage() : undefined}
      retry={remote && results.isError ? () => void (results.isFetchNextPageError ? results.fetchNextPage() : results.refetch()) : undefined}
      saving={mutation.isBusy(key)} icon={null} hideSubmitUntilSelected={variant === "detail"}
      beforeSubmit={selected && <>
        <small className="selected-knowledge-title">{options.find(option => option.id === selected.id)?.label}</small>
        <select aria-label={t("Rola relacji Wiedzy")} disabled={mutation.isBusy(key)} value={meaning} onChange={event => setMeaning(event.target.value as KnowledgeRelationMeaning)}>
          {roleOptions.map(option => <option key={option} value={option}>{knowledgeRelationMeaningLabels[option]}</option>)}
        </select>
      </>} submitLabel={t("Połącz")} onSubmit={() => void connect()} />
    {selected && !onClosePicker && <Button variant="ghost" disabled={mutation.isBusy(key)} onClick={() => {
      setSelectedId("");
      setQuery("");
    }}>{t("Anuluj")}</Button>}
    {variant === "compact" && mutation.error(key) && <p className="inline-mutation-error" role="alert">{mutation.error(key)}</p>}
  </div>;
  if (variant !== "compact") return <section className="action-relations-detail" aria-labelledby={`action-relations-${action.id}`}>
    <h2 className={links.length ? undefined : "sr-only"} id={`action-relations-${action.id}`} aria-label={t("Wiedza Działania")}>{t("Wiedza")}</h2>
    {!readOnly ? <div className="action-knowledge-tools">
      {onAddResult ? <Button variant="ghost" onClick={onAddResult}><Plus aria-hidden="true" />{t("Dodaj rezultat")}</Button> : null}
      <details className="detail-connect-disclosure" onToggle={event => setPickerOpen(event.currentTarget.open)}>
        <summary><Link2 aria-hidden="true" />{t("Połącz wiedzę")}</summary>
        {picker}
        {!selected && <Button variant="ghost" onClick={openCreate}><Plus aria-hidden="true" />{t("Dodaj materiał")}</Button>}
        {pickerOpen && !query.trim() && !selected && suggestions}
      </details>
    </div> : null}
    {mutation.error(`action-relations:${action.id}`) ? <p className="inline-mutation-error" role="alert">{mutation.error(`action-relations:${action.id}`)} <button type="button" onClick={() => void mutation.retry(`action-relations:${action.id}`)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
    {relatedKnowledge.isError && <p role="alert">{t("Nie udało się wczytać powiązanej Wiedzy.")} <Button onClick={() => void relatedKnowledge.refetch()}>{t("Spróbuj ponownie")}</Button></p>}
    {groups.filter((group) => links.some((link) => link.meaning === group.meaning)).map(renderGroup)}
  </section>;
  if (onClosePicker && !readOnly) return <Modal open title={t("Połącz wiedzę")} onClose={onClosePicker}
    initialFocusSelector="input" closeDisabled={mutation.isBusy(key)} className="action-knowledge-picker">
    <p>{action.title}</p>
    {picker}
  </Modal>;
  return <Panel className="action-relations-panel" aria-labelledby={`action-relations-${action.id}`}>
    <div className="action-relations-heading">
      <h3 id={`action-relations-${action.id}`}><Link2 />{t("Wiedza Działania")}</h3>
      <Button variant="ghost" className="action-relations-toggle" aria-expanded={expanded}
        aria-controls={`action-relations-content-${action.id}`} onClick={() => setExpanded(!expanded)}>
        {t("Wiedza · {0}", links.length)}
      </Button>
    </div>
    {expanded && <div id={`action-relations-content-${action.id}`}>
      <div className="action-relations-expanded-heading"><span className="muted-copy">{t("Powiązania i źródła Działania")}</span>{!readOnly && <Button variant="ghost" onClick={openCreate}><Plus />{t("Nowa")}</Button>}</div>
      {groups.map((group) => { const groupLinks = links.filter((link) => link.meaning === group.meaning); if (!groupLinks.length) return null; return <div className="action-relation-group" key={group.meaning}><strong>{group.label}</strong>{groupLinks.map(renderLink)}</div>; })}
      {!readOnly && picker}
    </div>}
  </Panel>;
}
