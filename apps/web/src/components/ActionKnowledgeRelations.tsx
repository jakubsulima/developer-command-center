import { t } from "../i18n/language";
import { requestAppQuickAdd } from "./appQuickAddRequest";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link2, Plus, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useStore } from "../app/useStore";
import type { GoalAction, KnowledgeKind, KnowledgeRelationMeaning } from "../domain/types";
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

export function ActionKnowledgeRelations({ action, navigation, variant = "compact", onAddResult }: { action: GoalAction; navigation?: { breadcrumbs: NavigationBreadcrumb[]; returnTo: string; returnLabel: string }; variant?: "compact" | "detail" | "focus"; onAddResult?: () => void }) {
  const { mode, state, linkKnowledge, unlinkKnowledge } = useStore();
  const mutation = useKeyedMutation();
  const readOnly = variant === "focus" || Boolean(action.archivedAt || action.archivedContext);
  const location = useLocation();
  const [selectedId, setSelectedId] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Partial<Record<KnowledgeRelationMeaning, boolean>>>({});
  const [meaning, setMeaning] = useState<KnowledgeRelationMeaning>("reference");
  const openCreate = () => requestAppQuickAdd({ mode: "library", libraryKind: "resource", actionId: action.id, areaId: action.areaId, goalId: action.goalId, draftKey: `action-${action.id}-knowledge` });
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
  const available = state.knowledge.filter((item) => !item.archivedAt && !item.trashedAt && !links.some((link) => link.knowledgeItemId === item.id));
  const selected = state.knowledge.find((item) => item.id === selectedId);
  const roleOptions = useMemo<KnowledgeRelationMeaning[]>(() => selected ? allowedMeanings(selected.type) : ["material", "reference"], [selected]);

  const connect = () => mutation.run(`action-relations:${action.id}`, async () => { if (!selectedId) return; await linkKnowledge(selectedId, { actionId: action.id }, meaning); setSelectedId(""); });


  const renderLink = (link: typeof links[number]) => {
    const item = state.knowledge.find((candidate) => candidate.id === link.knowledgeItemId)
      ?? relatedKnowledge.data?.find((candidate) => candidate.id === link.knowledgeItemId);
    return <span className="action-relation-chip" key={link.id} data-navigation-card-id={item ? navigationCardId("knowledge", item.id) : undefined} tabIndex={item ? -1 : undefined}>{item ? navigation ? <NavigationLink to={routeForEntity({ type: "knowledge", id: item.id })} breadcrumbs={navigation.breadcrumbs} returnTo={navigation.returnTo} returnLabel={navigation.returnLabel} sourceCardId={navigationCardId("knowledge", item.id)}><KnowledgeKindBadge kind={item.type} compact /><span>{item.title}</span></NavigationLink> : <Link to={routeForEntity({ type: "knowledge", id: item.id })}><KnowledgeKindBadge kind={item.type} compact /><span>{item.title}</span></Link> : <span>{t("Niedostępna Wiedza")}</span>}{!readOnly ? <Button variant="ghost" aria-label={t("Odłącz {0} od Działania", item?.title ?? t("Wiedzę"))} onClick={() => void mutation.run(`action-relations:${action.id}`, () => unlinkKnowledge(link.id))}><X /></Button> : null}</span>;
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
  if (variant === "focus" && !links.length) return null;
  if (variant !== "compact") return <section className="action-relations-detail" aria-labelledby={`action-relations-${action.id}`}>
    <h2 id={`action-relations-${action.id}`} aria-label={t("Wiedza Działania")}>{t("Wiedza")}</h2>
    {!readOnly ? <div className="action-knowledge-tools">
      {onAddResult ? <Button variant="ghost" onClick={onAddResult}><Plus aria-hidden="true" />{t("Dodaj rezultat")}</Button> : null}
      <details className="detail-connect-disclosure">
        <summary><Link2 aria-hidden="true" />{t("Połącz wiedzę")}</summary>
        <div className="action-relation-connect action-relation-connect-detail"><select aria-label={t("Podepnij Wiedzę do Działania: {0}", action.title)} value={selectedId} onChange={(event) => { const next = state.knowledge.find((item) => item.id === event.target.value); setSelectedId(event.target.value); setMeaning(next ? knowledgeDefaultRelationMeaning(next.type) : "reference"); }}><option value="">{t("Podepnij istniejącą Wiedzę…")}</option>{available.map((item) => <option key={item.id} value={item.id}>{knowledgeKindLabels[item.type]} · {item.title}</option>)}</select>{selectedId ? <select aria-label={t("Rola relacji Wiedzy")} value={meaning} onChange={(event) => setMeaning(event.target.value as KnowledgeRelationMeaning)}>{roleOptions.map((option) => <option key={option} value={option}>{knowledgeRelationMeaningLabels[option]}</option>)}</select> : null}<Button disabled={!selectedId} loading={mutation.isBusy(`action-relations:${action.id}`)} onClick={() => void connect()}>{t("Połącz")}</Button></div>
        <Button variant="ghost" onClick={openCreate}><Plus aria-hidden="true" />{t("Dodaj materiał")}</Button>
      </details>
    </div> : null}
    {mutation.error(`action-relations:${action.id}`) ? <p className="inline-mutation-error" role="alert">{mutation.error(`action-relations:${action.id}`)} <button type="button" onClick={() => void mutation.retry(`action-relations:${action.id}`)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
    {groups.filter((group) => links.some((link) => link.meaning === group.meaning)).map(renderGroup)}
  </section>;
  return <Panel className="action-relations-panel" aria-labelledby={`action-relations-${action.id}`}>
    <div className="action-relations-heading"><h3 id={`action-relations-${action.id}`}><Link2 />{t("Wiedza Działania")}</h3><Button variant="ghost" className={`action-relations-toggle${links.length ? "" : " action-relations-toggle-empty"}`} aria-label={links.length ? t("Wiedza · {0}", links.length) : t("Dodaj materiał")} aria-expanded={expanded} aria-controls={`action-relations-content-${action.id}`} onClick={() => setExpanded((current) => !current)}>{links.length ? t("Wiedza · {0}", links.length) : t("Dodaj materiał")}</Button></div>
    {expanded ? <div id={`action-relations-content-${action.id}`}>
      <div className="action-relations-expanded-heading"><span className="muted-copy">{t("Powiązania i źródła Działania")}</span><Button variant="ghost" onClick={openCreate}><Plus />{t("Nowa")}</Button></div>
      {links.length ? groups.map((group) => { const groupLinks = links.filter((link) => link.meaning === group.meaning); if (!groupLinks.length) return null; return <div className="action-relation-group" key={group.meaning}><strong>{group.label}</strong>{groupLinks.map(renderLink)}</div>; }) : <p className="muted-copy action-relations-empty">{t("Brak powiązanej Wiedzy.")}</p>}
      <div className="action-relation-connect"><select aria-label={t("Podepnij Wiedzę do Działania: {0}", action.title)} value={selectedId} onChange={(event) => { const next = state.knowledge.find((item) => item.id === event.target.value); setSelectedId(event.target.value); setMeaning(next ? knowledgeDefaultRelationMeaning(next.type) : "reference"); }}><option value="">{t("Podepnij istniejącą…")}</option>{available.map((item) => <option key={item.id} value={item.id}>{knowledgeKindLabels[item.type]} · {item.title}</option>)}</select>{selectedId ? <select aria-label={t("Rola relacji Wiedzy")} value={meaning} onChange={(event) => setMeaning(event.target.value as KnowledgeRelationMeaning)}>{roleOptions.map((option) => <option key={option} value={option}>{knowledgeRelationMeaningLabels[option]}</option>)}</select> : null}<Button disabled={!selectedId} loading={mutation.isBusy(`action-relations:${action.id}`)} onClick={() => void connect()}>{t("Połącz")}</Button></div>
    </div> : null}

  </Panel>;
}
