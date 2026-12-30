import { knowledgeVisibility } from "../domain/knowledgeFilters";
import { knowledgeDisplayDetail } from "../domain/knowledgeNote";
import { locale, t } from "../i18n/language";
import { KnowledgeReadingProgress } from "../components/KnowledgeReadingProgress";
import { useKnowledgeActions } from "../hooks/useKnowledgeContexts";
import { KnowledgeActionPicker } from "../components/KnowledgeActionPicker";
import { KnowledgeRelationPicker } from "../components/KnowledgeRelationPicker";
import "./focus-detail.css";
import { useAuth } from "../auth/useAuth";
import { recentKnowledgeKey, rememberKnowledge } from "../domain/recentKnowledge";
import { useEffect, useMemo, useState } from "react";
import { BookMarked, Info, SquarePen, ExternalLink, FolderKanban, Link2, Plus, RotateCcw, Flag, ListTodo, Repeat2, Pencil, Unlink, X } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { Modal } from "../components/Modal";
import "../components/action-form-dialog.css";
import { DetailSummary, DetailSurface } from "../components/DetailSurface";
import { MultiCombobox } from "../components/MultiCombobox";
import { Badge, Button, EmptyState, Panel } from "../components/ui";
import type { KnowledgeItem, KnowledgeKind, KnowledgeLink, ReadingStatus } from "../domain/types";
import { knowledgeProjectSourceLabels, knowledgeKindLabels as labels, readingStatusLabels } from "../domain/labels";
import { routeForEntity } from "../domain/routes";
import { safeHttpUrl } from "../domain/http-url";
import { useActionFeedback } from "../components/action-feedback-context";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { KnowledgeKindBadge } from "../components/KnowledgeKindBadge";
import { useQuery } from "@tanstack/react-query";
import { useKnowledgeItem } from "../hooks/useKnowledgeItem";
import { useInboxItem } from "../hooks/useInboxItem";
import { knowledgeSearchText } from "../domain/knowledgeFilters";
import { mergePagedItems, useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { ContextNavigation, NavigationLink } from "../components/ContextNavigation";
import { breadcrumbsForPage, locationAddress, navigationCardId, readNavigationRestore, readNavigationState, type NavigationBreadcrumb, type NavigationRestoreState } from "../domain/navigation";
import { blocksKnowledgeKindChange, resolveKnowledgeProjectContexts } from "../domain/knowledge";
import { creatableKnowledgeKinds, isCreatableKnowledgeKind, knowledgeKindGuidance } from "../domain/knowledge-kinds";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { DraftStatus } from "../components/DraftStatus";
import { DraftConflictNotice } from "../components/DraftConflictNotice";
import { isDraftVersionConflict } from "../components/draftConflict";
import { ActionProposal } from "../components/ActionProposal";
import { RelatedKnowledge } from "../components/KnowledgeSuggestions";
import { requestAppQuickAdd, requestKnowledgeWork } from "../components/appQuickAddRequest";


export function KnowledgeDetailPage() {
  const { knowledgeId } = useParams();
  return <KnowledgeDetail key={knowledgeId} knowledgeId={knowledgeId} />;
}

function KnowledgeDetail({ knowledgeId }: { knowledgeId?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { state, mode, loading, updateKnowledge, linkKnowledge, unlinkKnowledge, setVisibility } = useStore();
  const { notifyUndo, notifySuccess } = useActionFeedback();
  const mutation = useKeyedMutation();
  const { item: resolvedItem, query: itemQuery } = useKnowledgeItem(knowledgeId);
  const { user } = useAuth();
  const historyKey = recentKnowledgeKey(mode, user?.id, state.workspaceId);
  const openedId = !loading && resolvedItem && !resolvedItem.archivedAt && !resolvedItem.trashedAt && !itemQuery.isError && !itemQuery.isFetching ? resolvedItem.id : undefined;
  useEffect(() => {
    if (historyKey && openedId) rememberKnowledge(historyKey, openedId);
  }, [historyKey, openedId]);
  const { item: sourceInboxItem, query: originQuery } = useInboxItem(resolvedItem?.sourceInboxItemId);
  const [editing, setEditing] = useState(false);
  const [inlineNoteId, setInlineNoteId] = useState<string>();
  const [approvedLinkIds, setApprovedLinkIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [supportingId, setSupportingId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [sourceNoteQuery, setSourceNoteQuery] = useState("");
  const [sourceNoteToLink, setSourceNoteToLink] = useState("");
  const [notePickerOpen, setNotePickerOpen] = useState(false);
  const [evidencePickerOpen, setEvidencePickerOpen] = useState(false);
  const navigationReturn = readNavigationState(location.state)?.returnTo;
  const contextualProjectId = navigationReturn?.match(/^\/projects\/([^/?#]+)/)?.[1];
  const activeContextProjectId = state.areas.find((area) => area.visibility === "active" && area.id === (contextualProjectId ? decodeURIComponent(contextualProjectId) : undefined))?.id ?? "";
  const [selectedProject, setSelectedProject] = useState<string>();
  const { actions, query: actionsQuery, contextFor } = useKnowledgeActions(state, resolvedItem ? [resolvedItem] : []);
  const formDraft = usePersistentDraft("knowledge-edit", { kind: (resolvedItem?.type ?? "note") as KnowledgeKind, title: resolvedItem?.title ?? "", detail: resolvedItem?.detail ?? "", sourceUrl: resolvedItem?.sourceUrl ?? "", isBook: resolvedItem?.resourceFormat === "book", resourceAuthor: resolvedItem?.resourceAuthor ?? "", readingStatus: (resolvedItem?.readingStatus ?? "to_read") as ReadingStatus, goalIds: resolvedItem ? state.knowledgeLinks.filter((link) => link.knowledgeItemId === resolvedItem.id && link.goalId).map((link) => link.goalId!) : [] }, 450, { targetId: knowledgeId ?? "new", baseVersion: resolvedItem?.version, enabled: Boolean(resolvedItem) });
  const form = formDraft.value;
  const setForm = formDraft.setValue;
  const links = useMemo(() => state.knowledgeLinks.filter((link) => link.knowledgeItemId === knowledgeId), [knowledgeId, state.knowledgeLinks]);
  const supportingLinks = useMemo(() => state.knowledgeLinks.filter((link) => link.targetKnowledgeItemId === knowledgeId), [knowledgeId, state.knowledgeLinks]);
  const relatedIds = useMemo(() => [...new Set([
    ...supportingLinks.map((link) => link.knowledgeItemId),
    ...links.flatMap((link) => link.targetKnowledgeItemId ? [link.targetKnowledgeItemId] : [])
  ])].sort(), [supportingLinks, links]);
  const sourceNotesQuery = useQuery({
    queryKey: ["knowledge-related", mode, state.workspaceId, knowledgeId, relatedIds],
    enabled: Boolean(resolvedItem && relatedIds.length),
    queryFn: async () => mode === "demo" ? state.knowledge.filter((candidate) => relatedIds.includes(candidate.id))
      : (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadKnowledgeItems(relatedIds)
  });
  const existingNotesQuery = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, { knowledgeKind: "note", knowledgeVisibility: "active" }, notePickerOpen && resolvedItem?.type === "resource" && !resolvedItem.trashedAt);
  const evidenceQuery = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 50, { knowledgeVisibility: "active" }, evidencePickerOpen && resolvedItem?.type === "decision" && !resolvedItem.trashedAt);
  const projectContexts = useMemo(() => {
    const contexts = new Map<string, { project: typeof state.areas[number]; directLinks: typeof links; sources: Set<string> }>();
    for (const context of resolveKnowledgeProjectContexts({ ...state, actions }, knowledgeId ?? "")) {
      const project = state.areas.find((area) => area.id === context.projectId);
      if (!project) continue;
      const current = contexts.get(project.id) ?? { project, directLinks: [], sources: new Set<string>() };
      current.sources.add(knowledgeProjectSourceLabels[context.source]);
      current.directLinks = links.filter((link) => link.areaId === project.id);
      contexts.set(project.id, current);
    }
    return [...contexts.values()];
  }, [knowledgeId, links, state, actions]);
  if (!resolvedItem && itemQuery.isPending) return <AppShell navigationReady={false}><EmptyState icon={<BookMarked />} title={t("Ładowanie Wiedzy")} detail={t("Pobieram element…")} /></AppShell>;
  if (!resolvedItem && itemQuery.isError) return <AppShell><EmptyState icon={<BookMarked />} title={t("Nie udało się wczytać Wiedzy")} detail={t("Sprawdź połączenie i spróbuj ponownie.")} action={<Button onClick={() => void itemQuery.refetch()}>{t("Spróbuj ponownie")}</Button>} /></AppShell>;
  if (!resolvedItem) return <AppShell><EmptyState icon={<BookMarked />} title={t("Nie znaleziono elementu Wiedzy")} detail={t("Element nie istnieje albo nie jest dostępny w tej przestrzeni pracy.")} action={<Button onClick={() => navigate("/knowledge")}>{t("Wróć do Wiedzy")}</Button>} /></AppShell>;
  const item = resolvedItem;
  const writable = knowledgeVisibility(item) === "active";
  const body = knowledgeDisplayDetail(item);
  const editableKind = isCreatableKnowledgeKind(form.kind) ? form.kind : undefined;
  const editGuidance = editableKind ? knowledgeKindGuidance[editableKind] : undefined;
  const fallbackBreadcrumbs: NavigationBreadcrumb[] = [{ label: t("Wiedza"), to: "/knowledge" }];
  const knowledgeRoute = `/knowledge/${encodeURIComponent(item.id)}`;
  const currentBreadcrumb = { label: t("Wiedza: {0}", item.title), to: knowledgeRoute };
  const breadcrumbs = breadcrumbsForPage(location.state, fallbackBreadcrumbs, currentBreadcrumb);
  const itemNavigation = { breadcrumbs, returnTo: locationAddress(location), returnLabel: t("Wiedza: {0}", item.title) };
  const closeEditor = () => {
    setApprovedLinkIds([]);
    setInlineNoteId(undefined);
    setEditing(false);
  };

  const addingContent = inlineNoteId === item.id && !editing;
  const save = async () => {
    if (saving || !writable) return;
    if (addingContent) {
      if (!formDraft.dirty || !form.detail.trim()) {
        if (!formDraft.dirty || formDraft.discard()) closeEditor();
        return;
      }
      formDraft.flush();
    } else if (!removalsApproved || (editGuidance?.detailRequired && !form.detail.trim())) return;
    setSaving(true); setError("");
    const resourceFormat = form.kind === "resource" && form.isBook ? "book" : null;
    const removeLinkIds = blockingLinks.map((link) => link.id);
    const removedGoalIds = new Set(blockingLinks.filter((removed) => removed.goalId && !links.some((link) =>
      link.goalId === removed.goalId && !removeLinkIds.includes(link.id)
    )).map((link) => link.goalId));
    try {
      await updateKnowledge(item.id, addingContent ? { detail: form.detail } : {
        kind: form.kind, title: form.title, detail: form.detail, sourceUrl: form.sourceUrl || null, resourceFormat,
        resourceAuthor: resourceFormat ? form.resourceAuthor : undefined, readingStatus: resourceFormat ? form.readingStatus : undefined,
        goalIds: form.goalIds.filter((id) => !removedGoalIds.has(id)),
        ...(removeLinkIds.length ? { removeLinkIds } : {})
      }, typeof formDraft.baseVersion === "number" ? formDraft.baseVersion : undefined);
      formDraft.clear();
      setConflict(false);
      closeEditor();
    }
    catch (caught) {
      if (isDraftVersionConflict(caught)) setConflict(true);
      const message = caught instanceof Error ? caught.message : "";
      setError(/knowledge_(source|decision|result|link_removal)_/.test(message) ? t("Powiązania wpisu blokują zmianę rodzaju. Odśwież widok i sprawdź Powiązania.") : message || t("Nie udało się zapisać zmian."));
    }
    finally { setSaving(false); }
  };
  const context = contextFor(item.id);
  const suggestedProject = context.suggestedProjectId ?? "";
  const workProjectId = selectedProject ?? suggestedProject;
  const openWorkQuickAdd = (mode: "goal" | "action") => requestKnowledgeWork(item.id, workProjectId, mode);
  const relatedItemById = new Map([...(sourceNotesQuery.data ?? []), ...state.knowledge].map((candidate) => [candidate.id, candidate]));
  const linkedTargets = links.filter((link) => !link.areaId).map((link) => ({ link, goal: state.goals.find((goal) => goal.id === link.goalId), action: actions.find((action) => action.id === link.actionId), series: state.recurringActionTemplates.find((series) => series.id === link.recurringTemplateId), knowledge: link.targetKnowledgeItemId ? relatedItemById.get(link.targetKnowledgeItemId) : undefined }));
  const resultAction = item.type === "artifact" ? context.resultAction : undefined;
  const primaryProject = context.projects[0];
  const normalizedNoteQuery = knowledgeSearchText(sourceNoteQuery.trim());
  const activeSourceNotes = supportingLinks.filter((link) => link.meaning === "source").map((link) => ({ link, item: relatedItemById.get(link.knowledgeItemId) })).filter((entry): entry is { link: KnowledgeLink; item: KnowledgeItem } => Boolean(entry.item))
    .filter(({ item: sourceNote }) => !sourceNote.archivedAt && !sourceNote.trashedAt)
    .sort((a, b) => (b.item.updatedAt ?? b.item.createdAt ?? "").localeCompare(a.item.updatedAt ?? a.item.createdAt ?? "") || a.item.id.localeCompare(b.item.id));
  const sourceNotes = activeSourceNotes.filter(({ item: sourceNote }) => knowledgeSearchText(`${sourceNote.title}\n${sourceNote.detail}`).includes(normalizedNoteQuery));
  const linkedSourceNoteIds = new Set(state.knowledgeLinks.filter((link) => link.meaning === "source").map((link) => link.knowledgeItemId));
  const existingSourceNoteCandidates = mergePagedItems(state.knowledge, existingNotesQuery.data?.items ?? [])
    .filter((candidate) => candidate.type === "note" && !candidate.archivedAt && !candidate.trashedAt && !linkedSourceNoteIds.has(candidate.id));
  const supportingItems = supportingLinks.filter((link) => link.meaning !== "source").flatMap((link) => {
    const linkedItem = relatedItemById.get(link.knowledgeItemId);
    return linkedItem ? [{ link, item: linkedItem }] : [];
  });
  const linkedEvidenceIds = new Set(supportingLinks.map((link) => link.knowledgeItemId));
  const evidenceCandidates = mergePagedItems(state.knowledge, evidenceQuery.data?.items ?? [])
    .filter((candidate) => candidate.id !== item.id && !candidate.archivedAt && !candidate.trashedAt && !linkedEvidenceIds.has(candidate.id));
  const availableProjects = state.areas.filter((area) => area.visibility === "active" && !projectContexts.some((context) => context.project.id === area.id));
  const sourceHref = safeHttpUrl(item.sourceUrl);
  const sourceMaterial = linkedTargets.find(({ link, knowledge }) => link.meaning === "source" && knowledge)?.knowledge;
  const blockingLinks = form.kind === item.type ? [] : [...links, ...supportingLinks]
    .filter((link) => blocksKnowledgeKindChange(link, item.id, form.kind));
  const removalsApproved = blockingLinks.every((link) => approvedLinkIds.includes(link.id));
  const blockingNames = blockingLinks.map((link) => {
    const target = linkedTargets.find((entry) => entry.link.id === link.id);
    return target?.knowledge?.title ?? target?.goal?.title ?? target?.action?.title ?? target?.series?.title
      ?? state.areas.find((area) => area.id === link.areaId)?.name
      ?? (link.targetKnowledgeItemId === item.id ? relatedItemById.get(link.knowledgeItemId)?.title : undefined)
      ?? t("Powiązany wpis");
  });
  const unlinkKey = (link: KnowledgeLink) => `knowledge-unlink:${link.id}`;
  const detach = (link: KnowledgeLink) => void mutation.run(unlinkKey(link), async () => {
    await unlinkKnowledge(link.id);
    if (link.goalId) setForm((current) => ({ ...current, goalIds: current.goalIds.filter((id) => id !== link.goalId) }));
  });
  const unlinkError = (link: KnowledgeLink) => mutation.error(unlinkKey(link)) ? <p className="inline-mutation-error" role="alert">
    {t("Nie udało się odłączyć powiązania.")}{" "}<button type="button" onClick={() => void mutation.retry(unlinkKey(link))?.()}>{t("Spróbuj ponownie")}</button>
  </p> : null;
  const restoreKey = `knowledge-restore:${item.id}`;
  const restore = () => mutation.run(restoreKey, async () => {
    const previous = item.trashedAt ? "trashed" as const : "archived" as const;
    await setVisibility("knowledge", item.id, "active");
    notifyUndo({ message: t("„{0}” przywrócono.", item.title), undo: () => setVisibility("knowledge", item.id, previous) });
  });
  const readingStatusKey = `book-reading-status:${item.id}`;
  const changeReadingStatus = (readingStatus: ReadingStatus) => {
    const previous = item.readingStatus ?? "to_read";
    if (readingStatus === previous) return;
    void mutation.run(readingStatusKey, async () => {
      await updateKnowledge(item.id, { readingStatus }, item.version);
      notifyUndo({ message: t("Status książki zmieniono na „{0}”.", readingStatusLabels[readingStatus]), undo: () => updateKnowledge(item.id, { readingStatus: previous }, typeof item.version === "number" ? item.version + 1 : undefined) });
    });
  };

  const isBook = item.resourceFormat === "book";
  const updatedAt = item.updatedAt ?? item.createdAt;
  const editLabel = t("Edytuj");
  const connectionCount = projectContexts.length + linkedTargets.length;
  const restoreCardId = readNavigationRestore(itemNavigation.returnTo)?.sourceCardId
    ?? (location.state as Partial<NavigationRestoreState> | null)?.navigationRestore?.sourceCardId;
  const restoreConnection = Boolean(restoreCardId && linkedTargets.some(({ link }) =>
    (link.goalId && navigationCardId("goal", link.goalId) === restoreCardId)
    || (link.actionId && navigationCardId("action", link.actionId) === restoreCardId)
    || (link.targetKnowledgeItemId && navigationCardId("knowledge", link.targetKnowledgeItemId) === restoreCardId)
  ));
  const waitingForRestore = sourceNotesQuery.isPending && relatedIds.some((id) =>
    navigationCardId("knowledge", id) === restoreCardId && !relatedItemById.has(id)
  );
  const hasSourceLink = linkedTargets.some(({ link }) => link.meaning === "source");
  const relatedError = sourceNotesQuery.isError ? <p className="inline-mutation-error" role="alert">{t("Nie udało się wczytać powiązanej Wiedzy.")}{" "}<button type="button" onClick={() => void sourceNotesQuery.refetch()}>{t("Spróbuj ponownie")}</button></p> : null;
  const relatedContent = <div className="knowledge-detail-options">
    {!editing && <KnowledgeReadingProgress key={`${item.id}:${item.version ?? 1}`} item={item} />}
    <details id="knowledge-connections" className="knowledge-detail-option" open={restoreConnection || undefined}>
      <DetailSummary icon={Link2}>{connectionCount ? t("Powiązania ({0})", connectionCount) : t("Powiązania")}</DetailSummary>
      <div className="knowledge-detail-option-content">
        {projectContexts.length ? <section className="knowledge-projects-panel" aria-label={t("Projekty")}><h3 className="sr-only">{t("Projekty")}</h3>
          {projectContexts.length > 1 ? <div className="cross-project-signal">{t("Łączy")}{" "}{projectContexts.length} {t("Projekty")}</div> : null}
          {projectContexts.map((context) => <div className="knowledge-context-row" key={context.project.id}><span className="knowledge-context-type"><FolderKanban /><span>{t("Projekt")}</span></span><NavigationLink to={`/projects/${context.project.id}`} breadcrumbs={breadcrumbs} returnTo={itemNavigation.returnTo} returnLabel={itemNavigation.returnLabel}>{context.project.name}<small>{[...context.sources].join(" · ")}</small></NavigationLink>{writable && context.project.visibility === "active" && <div className="knowledge-context-actions">
            {context.directLinks.length ? context.directLinks.map(link => <Button key={link.id} variant="ghost"
              disabled={mutation.isBusy(`project-context:${item.id}`)}
              aria-label={t("Odłącz Projekt: {0}", context.project.name)}
              onClick={() => void mutation.run(`project-context:${item.id}`, async () => {
                await unlinkKnowledge(link.id);
                const remaining = [...context.sources].filter(source => source !== t("bezpośrednio"));
                if (remaining.length) notifySuccess(t("Odłączono. Pozostałe powiązania: {0}", remaining.join(", ")));
              })}><X aria-hidden="true" />{context.directLinks.length > 1 && (link.meaning === "material" ? t("Materiał") : t("Odniesienie"))}</Button>)
              : <Button variant="ghost" disabled={mutation.isBusy(`project-context:${item.id}`)}
                onClick={() => void mutation.run(`project-context:${item.id}`, async () => { await linkKnowledge(item.id, { areaId: context.project.id }, "reference"); })}>{t("Połącz bezpośrednio")}</Button>}
          </div>}</div>)}
        </section> : null}
        {mutation.error(`project-context:${item.id}`) ? <p className="inline-mutation-error" role="alert">{mutation.error(`project-context:${item.id}`)} <button type="button" onClick={() => void mutation.retry(`project-context:${item.id}`)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
        {writable ? <KnowledgeActionPicker item={item} projectId={suggestedProject} /> : null}
        {!hasSourceLink && item.type !== "resource" && item.type !== "decision" ? relatedError : null}
        {actionsQuery.isError ? <Button onClick={() => void actionsQuery.refetch()}>{t("Spróbuj ponownie")}</Button> : null}
        {linkedTargets.map(({ link, goal, action, series, knowledge }) => <div className="knowledge-context-row" key={link.id} data-navigation-card-id={goal ? navigationCardId("goal", goal.id) : action ? navigationCardId("action", action.id) : knowledge ? navigationCardId("knowledge", knowledge.id) : undefined} tabIndex={goal || action || knowledge ? -1 : undefined}><span className="knowledge-context-type">{goal ? <Flag /> : action ? <ListTodo /> : series ? <Repeat2 /> : <BookMarked />}<span>{goal ? t("Grupa działań") : action ? t("Działanie") : series ? t("Rutyna") : t("Wiedza")}<small>{link.meaning === "result" ? t("Rezultat") : link.meaning === "decision" ? t("Decyzja") : link.meaning === "material" ? t("Materiał") : link.meaning === "source" ? t("Źródło") : t("Powiązanie")}</small></span></span>{goal ? <NavigationLink to={routeForEntity({ type: "goal", id: goal.id })} breadcrumbs={breadcrumbs} returnTo={itemNavigation.returnTo} returnLabel={itemNavigation.returnLabel} sourceCardId={navigationCardId("goal", goal.id)}>{goal.title}</NavigationLink> : action ? <NavigationLink to={routeForEntity({ type: "action", id: action.id })} breadcrumbs={breadcrumbs} returnTo={itemNavigation.returnTo} returnLabel={itemNavigation.returnLabel} sourceCardId={navigationCardId("action", action.id)}>{action.title}</NavigationLink> : series ? <NavigationLink to={`/?series=${series.id}`} breadcrumbs={breadcrumbs} returnTo={itemNavigation.returnTo} returnLabel={itemNavigation.returnLabel}>{series.title}</NavigationLink> : knowledge ? <NavigationLink to={routeForEntity({ type: "knowledge", id: knowledge.id })} breadcrumbs={breadcrumbs} returnTo={itemNavigation.returnTo} returnLabel={itemNavigation.returnLabel} sourceCardId={navigationCardId("knowledge", knowledge.id)}>{link.meaning === "source" ? knowledge.title : t("Powiązana Wiedza: {0}", knowledge.title)}</NavigationLink> : <span>{sourceNotesQuery.isFetching ? t("Ładowanie powiązania…") : t("Niedostępny obiekt")}</span>}{writable && !goal ? <Button variant="ghost" loading={mutation.isBusy(unlinkKey(link))} aria-label={t("Odłącz powiązanie")} onClick={() => detach(link)}><X aria-hidden="true" /></Button> : null}{unlinkError(link)}</div>)}
        {!projectContexts.length && !linkedTargets.length ? <p className="muted-copy">{t("Bez powiązań.")}</p> : null}
        {writable && <details className="detail-connect-disclosure knowledge-connect"><summary><Link2 />{t("Połącz wiedzę")}</summary>
          <div className="knowledge-project-connect"><h3>{t("Połącz z projektem")}</h3><div className="inline-link"><select aria-label={t("Połącz z kolejnym Projektem")} value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">{t("Wybierz Projekt…")}</option>{availableProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select><Button disabled={!projectId} loading={mutation.isBusy(`project-context:${item.id}`)} onClick={() => void mutation.run(`project-context:${item.id}`, async () => { await linkKnowledge(item.id, { areaId: projectId }, "reference"); setProjectId(""); })}><Plus />{t("Połącz Projekt")}</Button></div></div>
          <Button variant="ghost" onClick={() => setEditing(true)}><Flag />{t("Edytuj powiązane Grupy działań")}</Button>
        </details>}
      </div>
    </details>
    {writable && (item.type === "resource" || item.type === "note") ? <details className="knowledge-detail-option">
      <DetailSummary icon={ListTodo}>{isBook ? t("Połącz z pracą") : t("Utwórz Działanie")}</DetailSummary>
      <div className="knowledge-detail-option-content book-work-links">
        <label className="field-label" htmlFor="book-work-project">{t("Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label>
        <select id="book-work-project" value={workProjectId} onChange={(event) => setSelectedProject(event.target.value)}>
          <option value="">{t("Bez Projektu")}</option>
          {state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
        </select>
        <div className="button-row">
          <Button onClick={() => openWorkQuickAdd("action")}><ListTodo />{t("Nowe Działanie")}</Button>
          {openedId && <ActionProposal item={item} projectId={workProjectId} />}
          {isBook ? <Button variant="secondary" onClick={() => openWorkQuickAdd("goal")}><Flag />{t("Nowa grupa działań")}</Button> : null}
        </div>
      </div>
    </details> : null}
    {openedId && <RelatedKnowledge source={item} />}
    {updatedAt || item.sourceInboxItemId ? <details className="knowledge-detail-option">
      <DetailSummary icon={Info}>{t("Szczegóły")}</DetailSummary>
      <div className="knowledge-detail-option-content">
        {updatedAt ? <p className="muted-copy">{t("Zaktualizowano")}{" "}<time dateTime={updatedAt}>{new Date(updatedAt).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</time></p> : null}
        {item.sourceInboxItemId ? <section className="knowledge-origin">
          <h2>{t("Pochodzenie")}</h2>
          {sourceInboxItem ? <Link className="history-link" to={routeForEntity({ type: "inbox", id: sourceInboxItem.id, status: sourceInboxItem.status })}><span>{sourceInboxItem.content}</span><span>{t("Otwórz przechwycenie")}</span></Link>
            : mode === "supabase" && originQuery.isPending ? <p role="status">{t("Ładowanie zapisu…")}</p> : originQuery.isError
              ? <p role="alert">{t("Nie udało się otworzyć zapisu.")}{" "}<button type="button" onClick={() => void originQuery.refetch()}>{t("Spróbuj ponownie")}</button></p>
              : <p className="muted-copy">{t("Zapis źródłowy jest niedostępny.")}</p>}
        </section> : null}
      </div>
    </details> : null}
  </div>;
  const decisionEvidence = item.type === "decision" ? <section className="decision-evidence-panel" aria-labelledby="decision-evidence-heading">
    <h2 id="decision-evidence-heading">{t("Potwierdzenia decyzji")}</h2>
    {!hasSourceLink ? relatedError : null}
    {sourceNotesQuery.isFetching ? <p role="status">{t("Ładowanie powiązania…")}</p> :
      !sourceNotesQuery.isError && !supportingItems.length ? <p className="muted-copy">{t("Brak potwierdzeń. Dodaj materiał lub notatkę, które uzasadniają decyzję.")}</p> : null}
    {supportingItems.length > 0 && <p className="muted-copy">{t("Potwierdzenia uzasadniają decyzję. Pozostałe powiązania wskazują kontekst.")}</p>}
    {supportingItems.map(({ link, item: supportingItem }) => <div key={link.id}>
      <div className="linked-knowledge" data-navigation-card-id={navigationCardId("knowledge", supportingItem.id)} tabIndex={-1}>
        <NavigationLink to={routeForEntity({ type: "knowledge", id: supportingItem.id })} {...itemNavigation} sourceCardId={navigationCardId("knowledge", supportingItem.id)}>{supportingItem.title}</NavigationLink>
        {writable && <Button variant="ghost" loading={mutation.isBusy(unlinkKey(link))} aria-label={t("Odłącz potwierdzenie: {0}", supportingItem.title)} onClick={() => detach(link)}><X aria-hidden="true" /></Button>}
      </div>
      {unlinkError(link)}
    </div>)}
    {writable ? <details className="detail-connect-disclosure" onToggle={(event) => setEvidencePickerOpen(event.currentTarget.open)}>
      <summary><Plus aria-hidden="true" />{t("Dodaj potwierdzenie")}</summary>
      <KnowledgeRelationPicker label={t("Materiał potwierdzający decyzję")} placeholder={t("Wybierz wpis…")}
        options={evidenceCandidates.map((candidate) => ({ id: candidate.id, label: `${labels[candidate.type]} · ${candidate.title}` }))}
        value={supportingId} onChange={setSupportingId} submitLabel={t("Dołącz")} icon={<Plus aria-hidden="true" />}
        onSubmit={() => void mutation.run(`decision-evidence:${item.id}`, async () => {
          await linkKnowledge(supportingId, { targetKnowledgeItemId: item.id }, "material");
          setSupportingId("");
        })}
        saving={mutation.isBusy(`decision-evidence:${item.id}`)} loading={evidenceQuery.isPending}
        loadingMore={evidenceQuery.isFetchingNextPage} loadMore={evidenceQuery.hasNextPage ? () => void evidenceQuery.fetchNextPage() : undefined}
        retry={evidenceQuery.isError ? () => void (evidenceQuery.isFetchNextPageError ? evidenceQuery.fetchNextPage() : evidenceQuery.refetch()) : undefined}
      />
    </details> : null}
    {mutation.error(`decision-evidence:${item.id}`) ? <p className="inline-mutation-error" role="alert">{mutation.error(`decision-evidence:${item.id}`)}{" "}<button type="button" onClick={() => void mutation.retry(`decision-evidence:${item.id}`)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
  </section> : null;
  return <AppShell appearance="focus-detail" navigationReady={!waitingForRestore}>
    <PageHeading className="detail-surface-toolbar"
      context={<ContextNavigation current={{ label: item.title, to: knowledgeRoute }} fallbackBreadcrumbs={fallbackBreadcrumbs} fallbackReturnTo="/knowledge" fallbackReturnLabel={t("Wróć do Wiedzy")} showBack="outside-trail" includeCurrent />}
      action={<div className="detail-surface-tools">
        {writable && <Button type="button" variant="ghost" aria-label={editLabel} disabled={saving} onClick={() => setEditing(true)}><Pencil aria-hidden="true" /><span>{editLabel}</span></Button>}
        {item.archivedAt || item.trashedAt ? <Button type="button" variant="ghost" aria-label={t("Przywróć")} loading={mutation.isBusy(restoreKey)} onClick={() => void restore()}><RotateCcw aria-hidden="true" /><span>{t("Przywróć")}</span></Button> : null}
      </div>}
    />
    <DetailSurface title={item.title}
      metadata={<>
        <div className="knowledge-detail-meta">
          {isBook ? <Badge>{t("Książka")}</Badge> : <KnowledgeKindBadge kind={item.type} />}
          {item.type === "investigation" && <span>{t("Wpis historyczny")}</span>}
          {item.trashedAt ? <Badge>{t("W Koszu")}</Badge> : item.archivedAt ? <Badge>{t("W Archiwum")}</Badge> : null}
          {resultAction ? <NavigationLink to={routeForEntity({ type: "action", id: resultAction.id })} {...itemNavigation}>{t("Działanie: {0}", resultAction.title)}</NavigationLink>
            : sourceMaterial ? <NavigationLink to={routeForEntity({ type: "knowledge", id: sourceMaterial.id })} {...itemNavigation}>{t("Źródło:")} {sourceMaterial.title}</NavigationLink>
            : primaryProject ? <NavigationLink to={`/projects/${encodeURIComponent(primaryProject.id)}`} {...itemNavigation}>{t("Projekt: {0}", primaryProject.name)}</NavigationLink> : null}
          {item.type === "artifact" && !resultAction && !actionsQuery.isFetching && !actionsQuery.isError ? <span>{t("Brak dostępnego działania źródłowego")}</span> : null}
          {(item.archivedAt || item.trashedAt) && <span>{t("Po przywróceniu wpis wróci do biblioteki.")}</span>}
          {item.archivedAt && !item.trashedAt && item.type === "resource" ? <span>{t("Możesz zapisać nową notatkę bez zmiany materiału.")}</span> : null}
          {needsExcerpt(body) && <Button className="jump-to-relations" variant="ghost" onClick={() => {
            const panel = document.getElementById("knowledge-connections");
            if (panel instanceof HTMLDetailsElement) {
              panel.open = true;
              panel.querySelector("summary")?.focus();
              panel.scrollIntoView?.({ block: "center" });
            }
          }}>{t("Powiązania")} ({connectionCount})</Button>}
          {isBook && item.resourceAuthor ? <span>{item.resourceAuthor}</span> : null}
          {isBook && !editing ? <div className="book-reading-status-control">
            <label htmlFor="book-reading-status">{t("Status czytania")}</label>
            <select id="book-reading-status" value={item.readingStatus ?? "to_read"} disabled={!writable || mutation.isBusy(readingStatusKey)} onChange={(event) => changeReadingStatus(event.target.value as ReadingStatus)}>
              {Object.entries(readingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div> : null}
        </div>
        {mutation.error(readingStatusKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(readingStatusKey)} <button type="button" onClick={() => void mutation.retry(readingStatusKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
        {mutation.error(restoreKey) ? <p className="inline-mutation-error" role="alert">{mutation.error(restoreKey)} <button type="button" onClick={() => void mutation.retry(restoreKey)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
      </>}
      aside={relatedContent}
    >
      {hasSourceLink ? relatedError : null}
      <div className="knowledge-detail-entry">
          {sourceHref ? <div className="knowledge-detail-sources">
            <a className="source-link" href={sourceHref} target="_blank" rel="noopener noreferrer">{t("Otwórz źródło")}{" "}<ExternalLink aria-hidden="true" /></a>
          </div> : null}
          {addingContent && writable ? (
            <div className="working-note knowledge-inline-note" aria-busy={saving}>
              <textarea autoFocus rows={2} aria-label={t("Treść notatki")} placeholder={t("Dodaj treść…")}
                value={formDraft.dirty ? form.detail : ""} disabled={saving}
                onChange={event => { setError(""); setForm({ ...form, detail: event.target.value }); }}
                onBlur={() => { if (!error && !conflict) void save(); }}
                onKeyDown={event => {
                  if (event.key === "Escape" && !saving) closeEditor();
                }} />
              {error && <p role="alert" className="inline-mutation-error">{error}</p>}
              {error && !conflict && <Button variant="ghost" onClick={() => void save()}>{t("Spróbuj ponownie")}</Button>}
              {conflict && <DraftConflictNotice onCopy={() => void navigator.clipboard?.writeText(form.detail)}
                onOpenCurrent={() => { formDraft.clear(); setConflict(false); closeEditor(); }} />}
            </div>
          ) : body ? <div className="knowledge-body">{body}</div> : writable && item.type === "note" ? (
            <button type="button" className="working-note-empty" onClick={() => {
              setError("");
              if (formDraft.dirty) setEditing(true);
              else setInlineNoteId(item.id);
            }}><SquarePen aria-hidden="true" />{formDraft.dirty ? t("Otwórz szkic") : t("Dodaj treść…")}</button>
          ) : !item.detail && !isBook && !sourceHref ? <p className="muted-copy">{t("Brak treści.")}</p> : null}
      </div>
      {decisionEvidence}
      {item.type === "resource" ? <Panel className="book-reading-notes" aria-labelledby="book-notes-heading"><div className="section-heading"><h2 id="book-notes-heading">{isBook ? t("Notatki do książki") : t("Notatki do materiału")}</h2>{!item.trashedAt ? <Button variant="primary" onClick={() => requestAppQuickAdd({ mode: "library", libraryKind: "note", sourceMaterialId: item.id, sourceMaterialTitle: item.title, areaId: activeContextProjectId || undefined, draftKey: `book-${item.id}-note` })}><Plus aria-hidden="true" />{isBook ? t("Zapisz myśl") : t("Zapisz wniosek")}</Button> : null}</div>

        {activeSourceNotes.length > 1 || sourceNoteQuery ? <label className="knowledge-search book-note-search">
          <span className="sr-only">{isBook ? t("Szukaj w notatkach książki") : t("Szukaj w notatkach…")}</span>
          <input type="search" placeholder={t("Szukaj w notatkach…")} value={sourceNoteQuery} onChange={(event) => setSourceNoteQuery(event.target.value)} />
        </label> : null}
        {sourceNotesQuery.isLoading ? <p className="muted-copy">{t("Ładowanie notatek…")}</p> : null}
        {sourceNotesQuery.isError ? <p className="auth-message error" role="alert">{t("Nie udało się wczytać notatek.")}{" "}<button type="button" onClick={() => void sourceNotesQuery.refetch()}>{t("Spróbuj ponownie")}</button></p> : null}
        {sourceNotes.map(({ link, item: sourceNote }) => {
          const displayDetail = knowledgeDisplayDetail(sourceNote);
          const noteDate = sourceNote.updatedAt ?? sourceNote.createdAt;
          return <article className="book-note-card" key={link.id} data-navigation-card-id={navigationCardId("knowledge", sourceNote.id)} tabIndex={-1}>
            <div className="book-note-heading">
              <NavigationLink to={routeForEntity({ type: "knowledge", id: sourceNote.id })} breadcrumbs={breadcrumbs} returnTo={itemNavigation.returnTo} returnLabel={itemNavigation.returnLabel} sourceCardId={navigationCardId("knowledge", sourceNote.id)}>{sourceNote.title}</NavigationLink>
              {writable && <Button variant="ghost" loading={mutation.isBusy(unlinkKey(link))} aria-label={t("Odłącz notatkę: {0}", sourceNote.title)} onClick={() => detach(link)}><Unlink aria-hidden="true" /></Button>}
            </div>
            {displayDetail && <NoteExcerpt text={displayDetail} />}
            <div className="book-note-card-footer">
              {noteDate && Number.isFinite(Date.parse(noteDate)) ? <small><time dateTime={noteDate}>{new Date(noteDate).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</time></small> : null}
            </div>
            {unlinkError(link)}
          </article>;
        })}
        {!sourceNotes.length && !sourceNotesQuery.isLoading && !sourceNotesQuery.isError ? <p className="muted-copy">{sourceNoteQuery.trim() ? t("Brak pasujących notatek.") : isBook ? t("Ta książka nie ma jeszcze notatek.") : t("Ten materiał nie ma jeszcze notatek.")}</p> : null}
        {writable ? <details className="detail-connect-disclosure" onToggle={(event) => setNotePickerOpen(event.currentTarget.open)}>
          <summary><Link2 aria-hidden="true" />{t("Połącz istniejącą notatkę")}</summary>
          <KnowledgeRelationPicker label={isBook ? t("Połącz istniejącą notatkę z książką") : t("Połącz istniejącą notatkę z materiałem")} placeholder={t("Wybierz istniejącą notatkę…")}
            options={existingSourceNoteCandidates.map((candidate) => ({ id: candidate.id, label: candidate.title }))}
            value={sourceNoteToLink} onChange={setSourceNoteToLink} submitLabel={t("Połącz")} icon={<Link2 aria-hidden="true" />}
            onSubmit={() => void mutation.run(`book-source-note:${item.id}`, async () => {
              await linkKnowledge(sourceNoteToLink, { targetKnowledgeItemId: item.id }, "source");
              setSourceNoteToLink("");
            })}
            saving={mutation.isBusy(`book-source-note:${item.id}`)} loading={existingNotesQuery.isPending}
            loadingMore={existingNotesQuery.isFetchingNextPage} loadMore={existingNotesQuery.hasNextPage ? () => void existingNotesQuery.fetchNextPage() : undefined}
            retry={existingNotesQuery.isError ? () => void (existingNotesQuery.isFetchNextPageError ? existingNotesQuery.fetchNextPage() : existingNotesQuery.refetch()) : undefined}
          />
          {mutation.error(`book-source-note:${item.id}`) ? <p className="inline-mutation-error" role="alert">{mutation.error(`book-source-note:${item.id}`)}{" "}<button type="button" onClick={() => void mutation.retry(`book-source-note:${item.id}`)?.()}>{t("Spróbuj ponownie")}</button></p> : null}
        </details> : null}
        {isBook && item.trashedAt ? <p className="muted-copy">{t("Książka w Koszu pozostaje źródłem istniejących notatek. Przywróć ją, aby zapisać nową myśl lub utworzyć powiązanie.")}</p> : null}
      </Panel> : null}
    </DetailSurface>
    {writable && editing && <Modal open title={t("Edycja Wiedzy")} closeDisabled={saving} onClose={closeEditor}
      className="action-form-dialog knowledge-edit-dialog" initialFocus="none">
      <form className="action-edit-form" onSubmit={event => { event.preventDefault(); void save(); }}>
        <div className="action-form-body" data-modal-scroll-body>
          {item.type === "artifact" ? <div className="knowledge-kind-readonly"><KnowledgeKindBadge kind="artifact" /><span><strong>{t("Rezultat Działania")}</strong><small>{t("Ten rodzaj jest nadawany podczas ukończenia Działania.")}</small></span></div> : <>
            <label className="field-label" htmlFor="knowledge-edit-kind">{t("Rodzaj")}</label>
            <select id="knowledge-edit-kind" aria-describedby={blockingLinks.length ? "knowledge-kind-blocked" : undefined} value={form.kind} disabled={saving} onChange={(event) => {
              setApprovedLinkIds([]);
              setForm((current) => ({ ...current, kind: event.target.value as KnowledgeKind }));
            }}>
              {item.type === "investigation" ? <option value="investigation">{t("Poszukiwanie (historyczne)")}</option> : null}
              {creatableKnowledgeKinds.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
            </select>
            {item.type === "note" && form.kind === "note" && <p className="field-help">{t("Jeśli ta notatka opisuje samą książkę, wybierz Materiał i zaznacz „To książka”.")}</p>}
            {blockingLinks.length ? <div>
              <p id="knowledge-kind-blocked" role="status">{t("Aby zmienić rodzaj, odłącz powiązania z {0}.", new Intl.ListFormat(locale).format(blockingNames))}</p>
              <label className="checkbox-field">
                <input type="checkbox" checked={removalsApproved} disabled={saving} onChange={(event) => setApprovedLinkIds(event.target.checked ? blockingLinks.map((link) => link.id) : [])} />
                <span>{t("Odłącz te powiązania przy zapisie")}</span>
              </label>
            </div> : null}
            {item.type === "investigation" ? <p className="field-help">{t("Nowe poszukiwania zapisuj jako Działania. Ten historyczny wpis możesz zmienić w Notatkę, Materiał lub Decyzję.")}</p> : null}
          </>}
          <label className="field-label" htmlFor="knowledge-edit-title">{editGuidance?.titleLabel ?? t("Tytuł rezultatu")}</label>
          <textarea id="knowledge-edit-title" rows={1} placeholder={editGuidance?.titlePlaceholder} value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value.replace(/\n/g, " ") }))} required />
          {(form.kind === "resource" || form.sourceUrl) ? <><label className="field-label" htmlFor="knowledge-edit-url">{t("Link do źródła")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="knowledge-edit-url" type="url" placeholder="https://…" value={form.sourceUrl} onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))} /></> : null}
          {form.kind === "resource" ? <><label className="checkbox-field"><input type="checkbox" checked={form.isBook} onChange={(event) => setForm((current) => ({ ...current, isBook: event.target.checked }))} /><span>{t("To książka")}</span></label>{form.isBook ? <><label className="field-label" htmlFor="knowledge-edit-author">{t("Autor")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="knowledge-edit-author" value={form.resourceAuthor} onChange={(event) => setForm((current) => ({ ...current, resourceAuthor: event.target.value }))} /><label className="field-label" htmlFor="knowledge-edit-reading-status">{t("Status czytania")}</label><select id="knowledge-edit-reading-status" value={form.readingStatus} onChange={(event) => setForm((current) => ({ ...current, readingStatus: event.target.value as ReadingStatus }))}>{Object.entries(readingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></> : null}</> : null}
          <label className="field-label" htmlFor="knowledge-edit-detail">{editGuidance?.detailLabel ?? t("Opis rezultatu")}{editGuidance && !editGuidance.detailRequired ? <span className="optional-label"> {t("opcjonalnie")}</span> : null}</label>
          <textarea id="knowledge-edit-detail" rows={4} required={editGuidance?.detailRequired} placeholder={editGuidance?.detailPlaceholder} value={form.detail} onChange={(event) => setForm((current) => ({ ...current, detail: event.target.value }))} />
          <span className="field-label">{t("Powiązane Grupy działań")}</span>
          <MultiCombobox label={t("Powiązane Grupy działań")} options={state.goals.filter((goal) => goal.visibility === "active").map((goal) => ({ id: goal.id, label: goal.title }))} value={form.goalIds} onChange={(goalIds) => setForm((current) => ({ ...current, goalIds }))} />
          {error ? <p className="auth-message error" role="alert">{error}</p> : null}{conflict ? <DraftConflictNotice onCopy={() => void navigator.clipboard?.writeText(`${form.title}\n${form.detail}`)} onOpenCurrent={() => { formDraft.clear(); setConflict(false); closeEditor(); }} /> : null}
          <div className="knowledge-edit-draft"><DraftStatus status={formDraft.status} errorMessage={formDraft.errorMessage} onRetry={() => void formDraft.retry()} onCopy={() => void navigator.clipboard?.writeText(`${form.title}\n${form.detail}`)} />{formDraft.dirty ? <Button type="button" variant="ghost" onClick={() => { setApprovedLinkIds([]); formDraft.discard(); }}>{t("Odrzuć szkic")}</Button> : null}</div>
        </div>
        <div className="modal-actions">
          <Button type="button" disabled={saving} onClick={closeEditor}>{t("Anuluj")}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!removalsApproved || !form.title.trim() || Boolean(editGuidance?.detailRequired && !form.detail.trim())}>{t("Zapisz zmiany")}</Button>
        </div>
      </form>
    </Modal>}
  </AppShell>;
}


function needsExcerpt(text: string) {
  return Array.from(text).length > 600 || text.split("\n").length > 8;
}

function NoteExcerpt({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = text.split("\n");
  if (!needsExcerpt(text)) return <p>{text}</p>;
  const excerpt = Array.from(lines.slice(0, 8).join("\n")).slice(0, 520).join("").trimEnd();
  return <>
    <p>{expanded ? text : `${excerpt}…`}</p>
    <Button variant="ghost" aria-expanded={expanded} onClick={event => {
      const button = event.currentTarget;
      setExpanded(!expanded);
      if (expanded) requestAnimationFrame(() => button.scrollIntoView?.({ block: "center" }));
    }}>
      {expanded ? t("Pokaż mniej") : t("Pokaż więcej")}
    </Button>
  </>;
}
