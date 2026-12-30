import { suggestCaptureKind } from "../domain/capture";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { InboxPlan } from "../components/InboxPlan";
import type { PlanRow } from "../domain/inboxPlan";
import { previewAddress, type linkMetadata } from "../../../../supabase/functions/_shared/inbox-preview";
import { InboxRow } from "./InboxRow";
import { Fragment } from "react";
import { AppShell, PageHeading } from "../components/AppShell";
import { ActionFilterControl } from "../components/ActionFilterControl";
import { localDateForTimeZone } from "../domain/activity";
import { locale, t } from "../i18n/language";
import { ActionGroupTypePicker } from "../components/ActionGroupTypePicker";
import { actionGroupType } from "../domain/actionGroups";
import type { CreationReceipt } from "../components/creationDraft";
import { normalizeQuickAddContext } from "../domain/quickAdd";
import { KnowledgeSourceField } from "../components/KnowledgeSourceField";
import { CreationDialog, CreationBody, CreationFooter } from "../components/CreationForm";
import { InboxProcessingSurface } from "../components/InboxProcessingSurface";
import { AddMenu } from "../components/AddMenu";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { GoalCreationOptions } from "../components/GoalCreationOptions";
import { TriageActionFields } from "../components/TriageActionFields";
import { BookCreationFields } from "../components/BookCreationFields";
import { emptyDraft } from "../components/creationDraft";
import { useCreationReceipt } from "../components/useCreationReceipt";
import { requestAppQuickAdd } from "../components/appQuickAddRequest";
import { useQuery } from "@tanstack/react-query";
import { useInboxItem } from "../hooks/useInboxItem";
import { KnowledgeSuggestions } from "../components/KnowledgeSuggestions";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlarmClock, Archive, CalendarDays, Check, File, Flag, Inbox, Link2, ListPlus, Mic, RotateCcw, Sparkles, TextCursorInput, Trash2 } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { Modal } from "../components/Modal";
import { useActionFeedback } from "../components/action-feedback-context";
import { Button, EmptyState, ListSkeleton, Panel } from "../components/ui";
import type { GoalKind, InboxItem, InboxKind, ReadingStatus } from "../domain/types";
import { inboxReturnDates, inboxReturnTime, tomorrowAtLocalTime } from "../domain/inbox";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { mergePagedItems, useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { recordFirstFlowStage } from "../lib/firstFlow";
import { AIInboxTriagePreview } from "../components/AIInboxTriagePreview";
import { inboxChoice } from "../domain/aiInboxTriage";
import type { AIInboxTriageProposal } from "../domain/aiInboxTriage";
import { KnowledgeKindPicker } from "../components/KnowledgeKindPicker";
import { knowledgeKindGuidance, type CreatableKnowledgeKind } from "../domain/knowledge-kinds";
import { KnowledgeNoteFields } from "../components/KnowledgeNoteFields";
import { DraftStatus } from "../components/DraftStatus";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { prepareKnowledgeNote } from "../domain/knowledgeNote";
import { routeForEntity } from "../domain/routes";
import { inboxStatusLabels } from "../domain/labels";
import { safeHttpUrl } from "../domain/http-url";
import "../components/workspace-list.css";
import "./inbox.css";

const modes: Array<{ id: InboxKind; label: string; icon: typeof TextCursorInput }> = [
  { id: "text", label: t("Tekst"), icon: TextCursorInput }, { id: "link", label: "Link", icon: Link2 }
];
const legacyModes = [...modes, { id: "voice" as const, label: t("Głos (historyczny)"), icon: Mic }, { id: "file" as const, label: t("Plik (historyczny)"), icon: File }];
const inboxViews: InboxItem["status"][] = ["unprocessed", "snoozed", "someday", "resolved"];


type Intent = "goal" | "action" | "knowledge";
type InboxReceipt = CreationReceipt & { statusOnly?: boolean };
type InboxNoteDraft = { sourceBookId?: string; title: string; detail: string; goalId: string; projectId: string; idempotencyKey: string };

function LinkPreview({entry, address, comment, expanded = false}: {entry:InboxItem; address: string; comment?: string; expanded?: boolean}) {
  const {mode,state} = useStore();
  const {data} = useQuery({
    queryKey:["inbox-link",state.workspaceId,entry.id],
    enabled:mode === "supabase" && entry.status === "unprocessed" && Boolean(previewAddress(entry.content)),
    staleTime:86400000, retry:false,
    queryFn:async () => {
      const {getSupabase} = await import("../lib/supabase");
      const result = await getSupabase().functions.invoke("inbox-preview",{body:{id:entry.id}});
      return result.error ? null : result.data as ReturnType<typeof linkMetadata>;
    }
  });
  const url = new URL(address);
  const domain = url.hostname.replace(/^www\./, "");
  const tail = url.pathname.split("/").filter(Boolean).at(-1);
  const fallback = tail ? `${domain} › ${tail}` : domain;
  if (!expanded) return <strong className="inbox-content-preview inbox-link-title">{comment || data?.title || fallback}</strong>;
  return data?.title ? <div className="inbox-link-preview">
    {data.image && <img src={data.image} loading="lazy" alt="" referrerPolicy="no-referrer"/>}
    <span><strong>{data.title}</strong><small>{data.publisher}</small>{data.description && <small>{data.description}</small>}</span>
  </div> : null;
}

function InboxViewSwitcher({desktop, view, disabled, changeView}: {
  desktop: boolean;
  view: InboxItem["status"];
  disabled: boolean;
  changeView: (status: InboxItem["status"]) => boolean;
}) {
  if (!desktop) return <AddMenu textOnly label={inboxStatusLabels[view]} ariaLabel={t("Widoki Skrzynki") + " · " + inboxStatusLabels[view]} disabled={disabled}
        items={inboxViews.map(status => ({label:inboxStatusLabels[status], icon:status === view ? <Check /> : <span className="inbox-check-space" />, checked:status === view, onClick:() => changeView(status)}))} />;
  return <div className="inbox-view-tabs" role="tablist" aria-label={t("Widoki Skrzynki")} onKeyDown={(event) => {
    if (disabled || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = inboxViews.indexOf(view);
    const next = event.key === "Home" ? 0 : event.key === "End" ? inboxViews.length - 1
      : (index + inboxViews.length + (event.key === "ArrowRight" ? 1 : -1)) % inboxViews.length;
    const target = inboxViews[next]!;
    if (changeView(target)) event.currentTarget.querySelector<HTMLButtonElement>(`#inbox-tab-${target}`)?.focus();
  }}>
    {inboxViews.map((status) => <button type="button" role="tab" id={`inbox-tab-${status}`} aria-controls="inbox-results-panel" aria-selected={view === status} tabIndex={view === status ? 0 : -1} key={status} disabled={disabled} onClick={() => changeView(status)}>{inboxStatusLabels[status]}</button>)}
  </div>;
}

export function KnowledgeInbox() {
  const desktop = useDesktopLayout();
  const { state, mode, loading, triageInboxIntent, triageExistingKnowledge, setInboxStatus, releaseDueInbox, requestInboxTriageProposal, submitInboxTriageFeedback } = useStore();

  const { notifyUndo, notifySuccess } = useActionFeedback();
  const navigate = useNavigate();
  const dismissSuccess = useRef<(() => void) | undefined>(undefined);
  const [completed, setCompleted] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [item, setItem] = useState<InboxItem>();
  const [automaticSelection, setAutomaticSelection] = useState(false);
  const initialSelectionHandled = useRef(false);
  const selectedTriggerRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const handledRequestRef = useRef<string | null>(null);
  const [batchLeft, setBatchLeft] = useState(0);
  const [finished, setFinished] = useState<InboxReceipt>();
  const triageInitial = useMemo(() => ({ groupType: "category" as "category" | "task", title: item?.content.slice(0, 100) ?? "", outcome: "", firstAction: "", detail: item?.content ?? "", goalId: "", areaId: "", projectId: "", targetDate: "", pin: false, knowledgeKind: item?.kind === "link" ? "resource" as CreatableKnowledgeKind : "note" as CreatableKnowledgeKind, isBook: false, resourceAuthor: "", readingStatus: "to_read" as ReadingStatus, goalKind: "custom" as GoalKind, goalTemplateId: "", goalCriteria: "", intent: undefined as Intent | undefined, receipt: undefined as CreationReceipt | undefined }), [item?.content, item?.kind]);
  const formDraft = usePersistentDraft("inbox-triage", triageInitial, 250, { targetId: item?.id ?? "none", enabled: Boolean(item) });
  const form = formDraft.value;
  const setForm = formDraft.setValue;
  const flushForm = formDraft.flush;
  const intent = form.intent;
  const completion = useCreationReceipt(formDraft.storageKey, { value: formDraft.value.receipt, save: (receipt) => { formDraft.setValue((current) => ({ ...current, receipt })); return formDraft.flush(); } });
  const busyRef = useRef(false);
  const chooseIntent = (next: Intent) => {
    if (automaticSelection) {
      recordFirstFlowStage("triage-started");
      setAutomaticSelection(false);
    }
    setForm((current) => ({ ...current, intent: next }));
  };

  const noteInitial = useMemo<InboxNoteDraft>(() => ({ title: "", detail: item?.content ?? "", goalId: "", projectId: "", idempotencyKey: item?.id ? crypto.randomUUID() : "" }), [item?.content, item?.id]);
  const noteDraft = usePersistentDraft<InboxNoteDraft>("inbox-knowledge-note", noteInitial, 450, { targetId: item?.id ?? "none", enabled: Boolean(item) });
  const flushNote = noteDraft.flush;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [aiProposal, setAIProposal] = useState<AIInboxTriageProposal>();
  const [aiLoading, setAILoading] = useState(false);
  const [noteProposalConflict, setNoteProposalConflict] = useState(false);
  const [aiError, setAIError] = useState("");
  const mutation = useKeyedMutation();

  const view = (searchParams.get("status") ?? searchParams.get("view") ?? "unprocessed") as InboxItem["status"];
  const inboxPage = useWorkspaceInfinitePage<InboxItem>("inbox", 50, { inboxStatus: view });
  const [loadQueue, setLoadQueue] = useState(false);
  const {hasNextPage, fetchNextPage, isFetching, isError} = inboxPage;
  useEffect(() => {
    if (loadQueue && view === "unprocessed" && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [loadQueue,view,hasNextPage,isFetching,isError,fetchNextPage]);
  const captureOpen = searchParams.get("capture") === "true";
  useEffect(() => { if (!captureOpen) return; const next = new URLSearchParams(searchParams); next.delete("capture"); setSearchParams(next, { replace: true }); requestAppQuickAdd({ mode: "inbox", draftKey: "knowledge-inbox" }); }, [captureOpen, searchParams, setSearchParams]);
  useEffect(() => {
    if (view !== "discarded" && !inboxViews.includes(view)) {
      const next = new URLSearchParams(searchParams); next.set("status", "unprocessed"); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, view]);
  useEffect(() => {
    const release = () => { void releaseDueInbox(); };
    release(); window.addEventListener("focus", release); return () => window.removeEventListener("focus", release);
  }, [releaseDueInbox]);
  // Hide the stale route while the router commits a close after a mutation.
  const [closingId, setClosingId] = useState<string>();
  const addressId = searchParams.get("item");
  const requestedId = closingId === addressId ? null : addressId;
  useEffect(() => { if (closingId && closingId !== addressId) setClosingId(undefined); }, [closingId, addressId]);
  const inboxItems = mergePagedItems(state.inbox, inboxPage.data?.items ?? []);
  const { item: requested, query: selectedQuery } = useInboxItem(requestedId ?? undefined, inboxItems.find((entry) => entry.id === requestedId));
  const finishedSource = finished ? inboxItems.find((entry) => entry.id === finished.id) : undefined;
  const resultSource = finishedSource ?? requested;
  const resultId = resultSource?.status === "resolved" ? resultSource.resolvedToIds?.at(-1) : undefined;
  const resultType = !resultId ? undefined
    : state.knowledge.some((entry) => entry.id === resultId) ? "knowledge"
    : state.actions.some((entry) => entry.id === resultId) ? "action"
    : state.goals.some((entry) => entry.id === resultId) ? "goal" : undefined;
  const localResult = resultId && resultType && (mode === "demo" || finishedSource || resultType === "action")
    ? routeForEntity({ id: resultId, type: resultType })
    : undefined;
  const resultQuery = useQuery({
    queryKey: ["inbox-result", state.workspaceId, resultSource?.id, resultId],
    enabled: mode === "supabase" && Boolean(state.workspaceId && resultSource?.status === "resolved" && !localResult),
    queryFn: async () => resultSource && state.workspaceId
      ? (await import("../data/supabaseWorkspaceRepository")).loadSupabaseInboxResult(state.workspaceId, resultSource)
      : null
  });
  const resolvedRoute = localResult ?? (resultQuery.data && !resultQuery.isFetching && !resultQuery.isError ? routeForEntity(resultQuery.data) : undefined);
  const resultFeedback = resolvedRoute ? null
    : resultQuery.isError ? <p role="alert">{t("Nie udało się wczytać wyniku ze Skrzynki.")}{" "}<button type="button" onClick={() => void resultQuery.refetch()}>{t("Spróbuj ponownie")}</button></p>
    : resultQuery.isFetching ? <p role="status">{t("Ładowanie wyniku…")}</p>
    : resultQuery.isSuccess && resultQuery.data === null ? <p>{t("Wynik jest niedostępny.")}</p> : null;
  useEffect(() => {
    if (item || finished || !requested || requested.status === view) return;
    const next = new URLSearchParams(searchParams);
    next.set("status", requested.status);
    next.delete("organize");
    setSearchParams(next, { replace: true });
  }, [finished, item, requested, searchParams, setSearchParams, view]);
  const dismissPreview = () => { setClosingId(requestedId ?? undefined); const next = new URLSearchParams(searchParams); next.delete("item"); next.delete("organize"); setSearchParams(next, { replace: true }); };
  const plan = usePersistentDraft<PlanRow[]>("inbox-plan", [], 250, {validate: Array.isArray});

  const [filters, setFilters] = useState({kind:"", source:"", ai:""});
  const today = localDateForTimeZone(useWorkspaceClock(), state.workspaceTimezone);
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0,10);
  const day = (entry: InboxItem) => {
    const date = localDateForTimeZone(new Date(entry.createdAt), state.workspaceTimezone);
    return date === today ? t("Dzisiaj") : date === yesterday ? t("Wczoraj") : t("Wcześniej");
  };
  useEffect(() => {
    dismissSuccess.current?.();
    dismissSuccess.current = undefined;
  }, [filters, view, item?.id]);
  const [filterDraft, setFilterDraft] = useState<typeof filters>();
  const filterCount = Object.values(filters).filter(Boolean).length;
  const sourceName = (entry: InboxItem) => entry.source || "Command";
  const analyzed = new Map(plan.value.map(row => [row.id, row.original]));
  const visible = inboxItems.filter(candidate => {
    if (candidate.status !== view) return false;
    if (view !== "unprocessed") return true;
    const kind = safeHttpUrl(candidate.content.trim().split(/\s/)[0]) ? "link" : candidate.kind;
    const proposed = aiProposal?.inboxItemId === candidate.id || analyzed.get(candidate.id) === candidate.content;
    return (!filters.kind || kind === filters.kind) && (!filters.source || sourceName(candidate) === filters.source)
      && (!filters.ai || (filters.ai === "yes") === proposed);
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  const firstNewItem = view === "unprocessed" ? visible[0] : undefined;
  const selectionHidden = automaticSelection && item && !visible.some(entry => entry.id === item.id);
  useEffect(() => {
    if (desktop && selectionHidden && !intent && !aiLoading && !aiProposal && !saving && !requestedId) {
      setItem(firstNewItem);
    }
  }, [desktop, selectionHidden, firstNewItem, intent, aiLoading, aiProposal, saving, requestedId]);
  useEffect(() => {
    if (!desktop || initialSelectionHandled.current) return;
    if (requestedId || item || finished || view !== "unprocessed" || captureOpen) {
      initialSelectionHandled.current = true;
    } else if (firstNewItem) {
      initialSelectionHandled.current = true;
      setAutomaticSelection(true);
      setItem(firstNewItem);
    }
  }, [desktop, requestedId, item, finished, view, captureOpen, firstNewItem]);
  const initialInboxLoad = (loading || inboxPage.isPending) && !inboxPage.data && !visible.length;
  const refreshingInbox = !initialInboxLoad && (loading || (inboxPage.isFetching && !inboxPage.isFetchingNextPage));
  const open = useCallback((candidate: InboxItem) => {
    if (busyRef.current || aiLoading) return false;
    if (!flushForm() || !flushNote()) {
      setError(t("Nie udało się zapisać szkicu na tym urządzeniu. Ponów zapis albo skopiuj treść przed zmianą wpisu."));
      return false;
    }
    setFinished(undefined);
    recordFirstFlowStage("triage-started");
    setNoteProposalConflict(false);
    setAutomaticSelection(false);
    setItem(candidate); setError(""); setAIProposal(undefined); setAIError("");
    return true;
  }, [aiLoading, flushForm, flushNote]);
  useEffect(() => {
    // Navigation can lag local state while closing. Handle each URL request once.
    if (!requestedId || searchParams.get("organize") !== "true") {
      const leavingEditor = !requestedId && item && handledRequestRef.current === item.id;
      if (leavingEditor && (saving || aiLoading)) return;
      handledRequestRef.current = null;
      if (!leavingEditor && (!desktop || !requestedId || (!item && !finished) || saving || aiLoading)) return;
      if (!flushForm() || !flushNote()) {
        setError(t("Nie udało się zapisać szkicu na tym urządzeniu. Ponów zapis albo skopiuj treść przed zmianą wpisu."));
        return;
      }
      setItem(undefined);
      setAutomaticSelection(false);
      setFinished(undefined);
      setBatchLeft(0);
      selectedTriggerRef.current = null;
      return;
    }
    if (requested?.status === "unprocessed" && handledRequestRef.current !== requestedId) {
      handledRequestRef.current = requestedId;
      if (requested.id !== item?.id) open(requested);
      else if (automaticSelection) {
        recordFirstFlowStage("triage-started");
        setAutomaticSelection(false);
      }
    }
  }, [desktop, requested, requestedId, searchParams, item, automaticSelection, finished, saving, aiLoading, flushForm, flushNote, open]);
  useEffect(() => {
    if (!desktop || item || requestedId || finished) return;
    const target = returnFocusRef.current;
    returnFocusRef.current = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, [desktop, item, requestedId, finished]);
  const close = (confirmed = false) => {
    if (!confirmed && (busyRef.current || aiLoading)) return false;
    if (!confirmed && (!formDraft.flush() || !noteDraft.flush())) {
      setError(t("Nie udało się zapisać szkicu na tym urządzeniu. Skopiuj treść albo ponów zapis szkicu przed zamknięciem."));
      return false;
    }
    setItem(undefined);
    setAutomaticSelection(false);
    setFinished(undefined);
    if (!confirmed) setBatchLeft(0);
    if (requestedId) dismissPreview();
    if (desktop && !confirmed) {
      const selectedId = item?.id ?? requestedId;
      const fallback = Array.from(document.querySelectorAll<HTMLElement>("[data-inbox-id]")).find((row) => row.getAttribute("data-inbox-id") === selectedId)?.querySelector<HTMLElement>("a");
      const trigger = selectedTriggerRef.current?.isConnected ? selectedTriggerRef.current : fallback;
      returnFocusRef.current = trigger ?? null;
    }
    return true;
  };
  const select = (candidate: InboxItem, trigger?: HTMLElement) => {
    if (candidate.id === item?.id && requestedId === candidate.id) return true;
    if (candidate.id === item?.id) {
      setAutomaticSelection(false);
      recordFirstFlowStage("triage-started");
    } else if (candidate.status === "unprocessed") {
      if (!open(candidate)) return false;
    } else {
      if (!close()) return false;
    }
    selectedTriggerRef.current = trigger ?? null;
    const next = new URLSearchParams(searchParams);
    next.set("item", candidate.id);
    if (candidate.status === "unprocessed") next.set("organize", "true"); else next.delete("organize");
    setSearchParams(next, { replace: true });
    return true;
  };
  const focusNeighbour = (id: string) => {
    const index = visible.findIndex(entry => entry.id === id);
    const neighbour = visible[index + 1] ?? visible[index - 1];
    const previous = document.activeElement;
    requestAnimationFrame(() => {
      if (document.activeElement !== previous && document.activeElement !== document.body) return;
      const row = Array.from(document.querySelectorAll<HTMLElement>("[data-inbox-id]"))
        .find(node => node.dataset.inboxId === neighbour?.id);
      const target = row?.querySelector("a") ?? document.getElementById("inbox-results-panel");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    });
  };
  const completeProcessing = (result: InboxReceipt) => {
    close(true);
    setCompleted(true);
    setFinished(result);
    if (!desktop && batchLeft <= 1) focusNeighbour(result.id);
    setBatchLeft((count) => Math.max(0, count - 1));
  };
  const inboxAddress = (id: string, status: InboxItem["status"]) => {
    const next = new URLSearchParams(searchParams);
    next.delete("section");
    next.set("status", status);
    next.set("item", id);
    next.delete("organize");
    next.delete("capture");
    return `/inbox?${next}`;
  };
  const resultReceipt = (source: InboxItem, message: string, confirmation = t("Zapisano materiał")): CreationReceipt => ({
    id: source.id,
    url: inboxAddress(source.id, "resolved"),
    message: desktop ? t("Zapisano. {0}", message) : confirmation
  });
  const confirmationFor = (kind: string) => {
    if (kind === "note") return t("Zapisano notatkę");
    if (kind === "action") return t("Dodano działanie");
    if (kind === "goal") return t("Utworzono grupę");
    if (kind === "resource") return t("Zapisano materiał");
    return t("Zapisano");
  };
  const backToDecision = () => {
    if (intent === "knowledge" && form.knowledgeKind === "note" && !noteDraft.flush()) {
      setError(t("Nie udało się zapisać szkicu na tym urządzeniu. Skopiuj treść albo ponów zapis szkicu przed zmianą widoku."));
      return;
    }
    setForm((current) => ({ ...current, intent: undefined })); setAIProposal(undefined);
  };
  const requestAI = async () => {
    if (!item || aiLoading) return;
    setAILoading(true); setAIError("");
    try { setAIProposal(await requestInboxTriageProposal(item.id)); }
    catch (caught) { setAIError(caught instanceof Error ? caught.message : t("Nie udało się przygotować propozycji AI.")); }
    finally { setAILoading(false); }
  };
  const applyAIProposal = (replaceDraft = false) => {
    if (!aiProposal) return;
    const { suggestion } = inboxChoice(aiProposal.proposal, state);
    if (suggestion.decision === "keep_inbox") { close(); return; }
    const goalId = suggestion.linkedType === "goal" ? suggestion.linkedId ?? "" : "";
    const projectId = suggestion.linkedType === "project" ? suggestion.linkedId ?? "" : "";
    if (suggestion.decision === "knowledge" && (suggestion.knowledgeKind ?? "note") === "note") {
      if (noteDraft.dirty && !replaceDraft) { setNoteProposalConflict(true); return; }
      noteDraft.setValue((current) => ({ ...current, title: suggestion.title ?? "", detail: suggestion.detail ?? item?.content ?? "", goalId, projectId }));
    }
    setNoteProposalConflict(false);
    if (suggestion.decision === "goal") {
      chooseIntent("goal"); setForm((current) => ({ ...current, groupType: "task", title: suggestion.title ?? current.title, outcome: suggestion.detail ?? current.detail, firstAction: "", areaId: projectId, targetDate: suggestion.targetDate ?? "" }));
    } else if (suggestion.decision === "action") {
      chooseIntent("action"); setForm((current) => ({ ...current, title: suggestion.title ?? current.title, detail: suggestion.detail ?? current.detail, goalId, areaId: projectId, targetDate: suggestion.targetDate ?? "" }));
    } else {
      chooseIntent("knowledge"); setForm((current) => ({ ...current, title: suggestion.title ?? current.title, detail: suggestion.detail ?? current.detail, knowledgeKind: suggestion.knowledgeKind ?? "note", goalId, projectId }));
    }
  };
  const approveAIProposal = async () => {
    if (!item || !aiProposal || saving) return;
    const { suggestion, manual } = inboxChoice(aiProposal.proposal, state);
    if (suggestion.decision === "keep_inbox") { close(); return; }
    if (manual) return;
    const goalId = suggestion.linkedType === "goal" ? suggestion.linkedId ?? undefined : undefined;
    const projectId = suggestion.linkedType === "project" ? suggestion.linkedId ?? undefined : undefined;
    if (busyRef.current || !formDraft.flush()) return;
    busyRef.current = true;
    setSaving(true); setError("");
    try {
      if (suggestion.decision === "goal") await triageInboxIntent(item.id, { kind: "goal", groupType: "task", title: suggestion.title!, outcome: suggestion.detail!, areaId: projectId, targetDate: suggestion.targetDate ?? undefined });
      if (suggestion.decision === "action") await triageInboxIntent(item.id, { kind: "action", title: suggestion.title!, detail: suggestion.detail ?? undefined, goalId, areaId: projectId, targetDate: suggestion.targetDate ?? undefined });
      if (suggestion.decision === "knowledge") await triageInboxIntent(item.id, { kind: "knowledge", knowledgeKind: suggestion.knowledgeKind!, title: suggestion.title!, detail: suggestion.detail ?? "", goalId, projectId, sourceUrl: safeHttpUrl(item.content.trim().split(/\s/)[0]) });
      const label = suggestion.decision === "goal" ? t("Grupa działań") : suggestion.decision === "action" ? t("Działanie") : knowledgeKindGuidance[suggestion.knowledgeKind!].label;
      const result = resultReceipt(item, `${label} · ${suggestion.title}`, confirmationFor(suggestion.knowledgeKind ?? suggestion.decision));
      completion.remember(result);
      if (!completion.finish(formDraft.clear)) { setError(t("Zapis potwierdzony. Usuń zapisany szkic.")); return; }
      completeProcessing(result);
    } catch (caught) { setError(caught instanceof Error ? caught.message : t("Nie udało się zatwierdzić propozycji.")); }
    finally { busyRef.current = false; setSaving(false); }
  };
  const finish = async () => {
    if (!item || busyRef.current) return;
    const receipt = completion.receipt;
    if (receipt) {
      if (completion.finish(() => formDraft.clear() && noteDraft.clear())) completeProcessing(receipt);
      return;
    }
    if (!intent) return;
    const context = normalizeQuickAddContext({ mode: intent === "knowledge" ? "library" : intent, goalId: destinationGoal || undefined, areaId: destinationProject || undefined, activeGoals: state.goals, activeAreas: state.areas });
    if (context.unavailable) { setError(t("{0} — zmień lub odłącz powiązanie przed zapisem.", context.unavailable.label)); return; }
    if (intent === "action" && form.goalId && form.areaId && context.areaId !== form.areaId) { setError(t("Grupa działań należy do innego Projektu. Wybierz powiązanie ponownie.")); return; }
    if (intent === "knowledge" && form.knowledgeKind === "note" && !noteDraft.value.detail.trim()) return;
    if (intent === "knowledge" && form.knowledgeKind !== "note" && knowledgeKindGuidance[form.knowledgeKind].detailRequired && !form.detail.trim()) return;
    if (!formDraft.flush() || (intent === "knowledge" && form.knowledgeKind === "note" && !noteDraft.flush())) { setError(t("Nie udało się zapisać szkicu. Ponów zapis przed zmianą wpisu.")); return; }
    busyRef.current = true;
    setSaving(true); setError("");
    const snapshot = structuredClone(form);
    try {
      const note = intent === "knowledge" && snapshot.knowledgeKind === "note" ? prepareKnowledgeNote(noteDraft.value.detail, noteDraft.value.title) : undefined;
      if (intent === "goal") await triageInboxIntent(item.id, { kind: "goal", title: snapshot.title, outcome: snapshot.outcome.trim(), groupType: actionGroupType(snapshot), goalKind: snapshot.goalKind, templateId: actionGroupType(snapshot) === "task" ? snapshot.goalTemplateId || undefined : undefined, criteria: actionGroupType(snapshot) === "task" ? snapshot.goalCriteria.split("\n").map((value) => value.trim()).filter(Boolean) : [], firstActionTitle: snapshot.firstAction || undefined, areaId: snapshot.areaId || undefined, targetDate: actionGroupType(snapshot) === "task" ? snapshot.targetDate || undefined : undefined });
      if (intent === "action") await triageInboxIntent(item.id, { kind: "action", title: snapshot.title, detail: snapshot.detail, goalId: snapshot.goalId || undefined, areaId: snapshot.areaId || undefined, pinnedToToday: snapshot.pin, targetDate: snapshot.targetDate || undefined });
      if (note) {
        await triageInboxIntent(item.id, { kind: "knowledge", knowledgeKind: "note", title: note.title, detail: note.detail, goalId: noteDraft.value.goalId || undefined, projectId: noteDraft.value.projectId || undefined, sourceBookId: noteDraft.value.sourceBookId });
      }
      if (intent === "knowledge" && snapshot.knowledgeKind !== "note") await triageInboxIntent(item.id, { kind: "knowledge", knowledgeKind: snapshot.knowledgeKind, title: snapshot.title, detail: snapshot.detail, goalId: snapshot.goalId || undefined, projectId: snapshot.projectId || undefined, sourceUrl: safeHttpUrl(item.content.trim().split(/\s/)[0]), resourceFormat: snapshot.knowledgeKind === "resource" && snapshot.isBook ? "book" : undefined, resourceAuthor: snapshot.knowledgeKind === "resource" && snapshot.isBook ? snapshot.resourceAuthor : undefined, readingStatus: snapshot.knowledgeKind === "resource" && snapshot.isBook ? snapshot.readingStatus : undefined });
      if (intent === "action") recordFirstFlowStage("action-created");
      const label = intent === "goal" ? t("Grupa działań") : intent === "action" ? t("Działanie") : snapshot.isBook && snapshot.knowledgeKind === "resource" ? t("Książka") : knowledgeKindGuidance[snapshot.knowledgeKind].label;
      const result = resultReceipt(item, `${label} · ${note?.title ?? snapshot.title.trim()}`, confirmationFor(intent === "knowledge" ? snapshot.knowledgeKind : intent));
      completion.remember(result);
      if (!completion.finish(() => formDraft.clear() && (intent !== "knowledge" || snapshot.knowledgeKind !== "note" || noteDraft.clear()))) { setError(t("Zapis potwierdzony. Usuń zapisany szkic.")); return; }
      completeProcessing(result);
    } catch (caught) { setError(caught instanceof Error ? caught.message : t("Nie udało się przetworzyć przechwycenia.")); }
    finally { busyRef.current = false; setSaving(false); }
  };
  const done = (candidate: InboxItem) => triageInboxIntent(candidate.id, {
    kind: "action", complete: true, title: candidate.content.trim().slice(0, 100), detail: candidate.content
  });
  const someday = async (candidate: InboxItem) => {
    await setInboxStatus(candidate.id, "someday");
    notifyUndo({ message: t("Przeniesiono do Kiedyś / Może."), undo: () => setInboxStatus(candidate.id, candidate.status) });
  };
  const [snoozeTarget, setSnoozeTarget] = useState<InboxItem>();
  const [returnDate, setReturnDate] = useState("");
  const returnDates = inboxReturnDates(today);
  const returnLabel = (until: string) => t("Wróci {0}", new Date(until).toLocaleString(locale, {
    timeZone: state.workspaceTimezone, dateStyle: "medium", timeStyle: "short"
  }));
  const closeSnooze = () => { setSnoozeTarget(undefined); setReturnDate(""); };
  const changeStatus = async (candidate: InboxItem, status: "snoozed" | "discarded", date?: string) => {
    const now = new Date();
    const zone = state.workspaceTimezone;
    if (date && date <= localDateForTimeZone(now, zone)) throw new Error(t("Wybierz przyszły dzień."));
    const until = status === "discarded" ? undefined : date ? inboxReturnTime(date, zone) : tomorrowAtLocalTime(now, zone);
    await setInboxStatus(candidate.id, status, until);
    notifyUndo({ message: until ? returnLabel(until) : t("Przechwycenie odrzucone."), undo: () => setInboxStatus(candidate.id, candidate.status, candidate.snoozedUntil) });
  };
  const snoozeOn = (candidate: InboxItem, date: string) =>
    runInboxOperation(candidate, () => changeStatus(candidate, "snoozed", date));
  const runInboxOperation = async (candidate: InboxItem, operation?: () => Promise<void>) => {
    if (busyRef.current || aiLoading) return;
    if (!formDraft.flush() || !noteDraft.flush()) {
      setError(t("Nie udało się zapisać szkicu. Ponów zapis przed zmianą wpisu."));
      return;
    }
    busyRef.current = true;
    setSaving(true);
    const key = `status:${candidate.id}`;
    try {
      const succeeded = operation ? await mutation.run(key, operation) : await mutation.retry(key)?.();
      if (succeeded) {
        closeSnooze();
        dismissSuccess.current?.();
        if (candidate.status === "unprocessed") setCompleted(true);
        if (batchLeft > 1 && candidate.id === item?.id) {
          completeProcessing({ id:candidate.id, message:t("Zaktualizowano wpis"), url:"/inbox", statusOnly:true });
          return;
        }
        if (candidate.id === item?.id || (!item && requestedId === candidate.id)) close(true);
        if (!desktop) focusNeighbour(candidate.id);
        setBatchLeft(0);
      }
    } finally { busyRef.current = false; setSaving(false); }
  };
  const changeView = (target: InboxItem["status"]) => {
    if (view === target) return true;
    if (!close()) return false;
    setBatchLeft(0);
    setPlanOpen(false);
    setLoadQueue(false);
    const next = new URLSearchParams(searchParams);
    next.set("status", target);
    next.delete("item");
    next.delete("organize");
    setSearchParams(next);
    return true;
  };

  const suggestionKind = item && !intent && !aiProposal && !formDraft.dirty && !noteDraft.dirty
    ? suggestCaptureKind(item.content) : undefined;
  const choices = [
    { kind: "action" as const, label: t("Dodaj Działanie"), Icon: ListPlus, reason: t("Sugestia · konkretny krok") },
    { kind: "note" as const, label: t("Zapisz notatkę"), Icon: Archive, reason: t("Sugestia · własna obserwacja") },
    { kind: "resource" as const, label: t("Zapisz materiał"), Icon: Link2, reason: t("Sugestia · sam adres internetowy") }
  ];
  if (desktop && suggestionKind) choices.sort((a, b) => Number(b.kind === suggestionKind) - Number(a.kind === suggestionKind));
  const editorTitle = aiProposal && !intent ? t("Podgląd propozycji AI") : intent ? intent === "goal" ? t("Utwórz grupę") : intent === "action" ? t("Dodaj Działanie") : form.knowledgeKind === "note" ? t("Zapisz notatkę") : t("Zapisz w Bibliotece") : t("Co chcesz z tym zrobić?");
  const panelTitle = item ? editorTitle : finished ? t("Wynik") : requestedId ? t("Zapis ze Skrzynki") : t("Wybierz wpis ze Skrzynki");
  const aiScope = <p className="ai-inbox-scope" id="inbox-ai-scope">{t("AI otrzyma ten wpis i ograniczony kontekst aktywnych grup oraz Projektów. Przed zapisem zobaczysz propozycję.")}</p>;
  const isNote = intent === "knowledge" && form.knowledgeKind === "note";
  const destinationGoal = isNote ? noteDraft.value.goalId : intent === "goal" ? "" : form.goalId;
  const destinationProject = intent === "knowledge" ? isNote ? noteDraft.value.projectId : form.projectId : form.areaId;
  const destination = [
    destinationGoal && t("Grupa: {0}", state.goals.find(goal => goal.id === destinationGoal)?.title ?? t("Niedostępna grupa działań")),
    destinationProject && t("Projekt: {0}", state.areas.find(area => area.id === destinationProject)?.name ?? t("Niedostępny Projekt"))
  ].filter(Boolean).join(" · ");
  const sourceAddress = safeHttpUrl(item?.content.trim().split(/\s/)[0]);
  const linkedActions = (inboxItems.find(entry => entry.id === item?.id)?.resolvedToIds ?? item?.resolvedToIds ?? []).filter(id => state.actions.some(a => a.id === id));
  const quickDecisions = <>
    <Button onClick={() => item && runInboxOperation(item, () => done(item))}><Check />{t("Oznacz jako wykonane")}</Button>
    <div className="inbox-defer" role="group" aria-label={t("Odłóż")}>
      <Button variant={desktop ? "ghost" : "secondary"} onClick={() => item && runInboxOperation(item, () => changeStatus(item, "snoozed"))}><AlarmClock aria-hidden="true" />{t("Odłóż do jutra")}</Button>
      <Button variant={desktop ? "ghost" : "secondary"} onClick={() => setSnoozeTarget(item)}><CalendarDays aria-hidden="true" />{t("Wybierz datę powrotu")}</Button>
    </div>
  </>;
  const secondaryDecisions = <>
    <Button onClick={() => item && runInboxOperation(item, () => someday(item))}><Inbox aria-hidden="true" />{t("Kiedyś / Może")}</Button>
    {aiScope}
    <Button variant={desktop ? "ghost" : "secondary"} aria-describedby="inbox-ai-scope" loading={aiLoading} onClick={() => void requestAI()}><Sparkles aria-hidden="true" />{t("Zaproponuj przez AI")}</Button>

    <Button variant={desktop ? "ghost" : "secondary"} onClick={() => item && runInboxOperation(item, () => changeStatus(item, "discarded"))}><Trash2 aria-hidden="true" />{t("Odrzuć")}</Button>
  </>;
  const aiErrorMessage = aiError ? <p role="alert">{aiError}</p> : null;
  const sourcePreview = requested ? <>
    <p className="inbox-source-preview">{requested.content}</p>
    {requested.status === "unprocessed" ? <Button onClick={() => desktop ? select(requested) : open(requested)}>{t("Uporządkuj")}</Button> : <>
      <p>{t("Status:")}{" "}{inboxStatusLabels[requested.status]}</p>
      {requested.status === "someday" && <Button onClick={() => runInboxOperation(requested, () => setInboxStatus(requested.id,"someday"))}>{t("Zostaw na później")}</Button>}
      {requested.resolvedToIds?.slice(0,-1).map(id => {
        const action = state.actions.find(entry => entry.id === id);
        const goal = state.goals.find(entry => entry.id === id);
        const name = action?.title ?? goal?.title ?? state.knowledge.find(entry => entry.id === id)?.title;
        return name ? <Link key={id} to={routeForEntity({type:action ? "action" : goal ? "goal" : "knowledge",id})}>{name}</Link> : null;
      })}
      {requested.status === "resolved" && resultSource?.id === requested.id ? <>
        {resolvedRoute ? <Link className="button button-secondary" to={resolvedRoute}>{t("Otwórz wynik")}</Link> : null}
        {resultFeedback}
      </> : null}
    </>}
  </> : selectedQuery.isPending && mode !== "demo" ? <p role="status">{t("Ładowanie zapisu…")}</p>
    : selectedQuery.isError ? <p role="alert">{t("Nie udało się otworzyć zapisu.")}{" "}<button onClick={() => void selectedQuery.refetch()}>{t("Spróbuj ponownie")}</button></p>
      : <p>{t("Zapis źródłowy jest niedostępny.")}</p>;
  const remaining = visible.filter(candidate => candidate.id !== finished?.id);
  const nextCandidate = remaining[0];
  const series = !desktop && finished && batchLeft > 0 && nextCandidate;
  useEffect(() => {
    if (desktop || !finished || series || requestedId) return;
    const url = resolvedRoute ?? finished.url;
    if (!finished.statusOnly) dismissSuccess.current = notifySuccess(finished.message, {
      label: resolvedRoute ? t("Otwórz") : t("Historia"),
      onClick: () => navigate(url)
    });
    setFinished(undefined);
    setBatchLeft(0);
  }, [desktop, finished, series, requestedId, resolvedRoute, notifySuccess, navigate]);
  const batchSize = Math.min(3, visible.length);
  const startBatch = () => {
    if (firstNewItem && (desktop ? select(firstNewItem) : open(firstNewItem))) setBatchLeft(batchSize);
  };
  const resetFilters = () => {
    setFilters({kind:"", source:"", ai:""});
    if (!filterDraft) document.querySelector<HTMLButtonElement>(".inbox-toolbar .action-filter-trigger")?.focus({preventScroll:true});
  };
  const filtered = view === "unprocessed" && filterCount > 0;
  const filterSummary = [legacyModes.find(m => m.id === filters.kind)?.label, filters.source,
    filters.ai && (filters.ai === "yes" ? t("Z propozycją") : t("Bez propozycji"))].filter(Boolean).join(" · ");
  const emptyTitle = hasNextPage ? t("Brak dopasowań we wczytanych wpisach")
    : filtered ? t("Brak pasujących wpisów")
    : view === "unprocessed" ? completed ? t("Wszystko uporządkowane") : t("Skrzynka jest pusta")
    : t("Brak elementów w tym widoku");
  const emptyDetail = filtered ? filterSummary : hasNextPage ? t("Możesz wczytać kolejne wpisy.")
    : view === "snoozed" ? t("Tutaj zobaczysz odłożone wpisy i daty ich powrotu.")
    : view !== "unprocessed" ? t("Możesz wrócić do innego widoku Skrzynki.")
    : completed ? t("Nie ma więcej wpisów do przejrzenia.") : t("Dodaj link lub treść do Skrzynki. Uporządkujesz go później bez tracenia oryginału.");
  const finishedContent = desktop && finished ? <Panel className="inbox-finished">
    <p role="status">{finished.message}</p>
    {nextCandidate ? <Button variant="primary" onClick={() => select(nextCandidate)}>{batchLeft > 0 ? t("Następny wpis · zostało {0}", Math.min(batchLeft, remaining.length)) : t("Następny wpis")}</Button> : null}
    {finishedSource && resolvedRoute ? <Link className="button button-secondary" to={resolvedRoute}>{t("Otwórz wynik")}</Link> : null}
    {finishedSource ? resultFeedback : null}
    {!finished.statusOnly && <Link className="button button-ghost" to={finished.url} onClick={() => { setFinished(undefined); setBatchLeft(0); }}>{t("Pokaż w historii")}</Link>}
    <Button variant="ghost" onClick={() => { setFinished(undefined); setBatchLeft(0); }}>{t("Zakończ")}</Button>
  </Panel> : null;

  return <div className="inbox-workspace" onKeyDown={(event) => {
    if (desktop && event.key === "Escape" && (item || requestedId || finished) && !document.querySelector('[aria-modal="true"]')) { event.preventDefault(); close(); }
  }}><div className="inbox-collection">
    <div className="inbox-toolbar">
      <InboxViewSwitcher desktop={desktop} view={view} disabled={saving || aiLoading} changeView={changeView} />
      {view === "resolved" || view === "discarded" ? <Button variant="ghost" onClick={() => changeView(view === "resolved" ? "discarded" : "resolved")}>{view === "resolved" ? t("Odrzucone") : t("Historia")}</Button> : null}
      {view === "unprocessed" && <ActionFilterControl inline label={t("Filtry")} active={filterCount > 0} count={filterCount} ariaLabel={filterCount ? t("Filtry Skrzynki") + " · " + filterCount : t("Filtry Skrzynki")} dialogTitle={t("Filtry Skrzynki")} open={Boolean(filterDraft)} onOpenChange={open => setFilterDraft(open ? filters : undefined)}
        footer={<>
          <Button variant="ghost" disabled={!filterDraft || !Object.values(filterDraft).some(Boolean)} onClick={() => setFilterDraft({kind:"", source:"", ai:""})}>{t("Wyczyść")}</Button>
          <Button variant="primary" onClick={() => { if (filterDraft) setFilters(filterDraft); setFilterDraft(undefined); }}>{t("Pokaż wyniki")}</Button>
        </>}>
        {filterDraft && <>
        <label>{t("Rodzaj treści")}<select value={filterDraft.kind} onChange={event => setFilterDraft({...filterDraft,kind:event.target.value})}><option value="">{t("Wszystkie")}</option>{legacyModes.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <label>{t("Źródło")}<select value={filterDraft.source} onChange={event => setFilterDraft({...filterDraft,source:event.target.value})}><option value="">{t("Wszystkie")}</option>{[...new Set(inboxItems.map(sourceName))].map(name => <option key={name}>{name}</option>)}</select></label>
        <label>{t("Analiza AI")}<select value={filterDraft.ai} onChange={event => setFilterDraft({...filterDraft,ai:event.target.value})}><option value="">{t("Wszystkie")}</option><option value="yes">{t("Z propozycją")}</option><option value="no">{t("Bez propozycji")}</option></select></label>
        </>}
      </ActionFilterControl>}
    </div>
    {filtered && (visible.length > 0 || isError) && <div className="inbox-active-filters"><span>{filterSummary}</span><Button variant="ghost" onClick={resetFilters}>{t("Wyczyść filtry")}</Button></div>}
    {view === "unprocessed" && !hasNextPage && <InboxPlan items={inboxItems.filter(i => i.status === "unprocessed")} rows={plan.value}
      save={rows => {plan.setValue(rows); return plan.flush();}} open={planOpen} onClose={() => {setPlanOpen(false); setLoadQueue(false);}}
      onApplied={ids => { if (item && ids.includes(item.id)) close(true); if (ids.length) setCompleted(true); }} />}
    {series && <CreationDialog open title={finished.message} className="inbox-series" onClose={() => close()}>
      <div className="quick-add"><CreationBody>
        {!finished.statusOnly && <Link to={resolvedRoute ?? finished.url} onClick={() => {setFinished(undefined);setBatchLeft(0);}}>{resolvedRoute ? t("Otwórz wynik") : t("Pokaż w historii")}</Link>}
      </CreationBody><CreationFooter><Button variant="ghost" onClick={() => close()}>{t("Zakończ")}</Button>
        <Button variant="primary" onClick={() => open(series)}>{t("Następny wpis")} ({Math.min(batchLeft, remaining.length)})</Button>
      </CreationFooter></div>
    </CreationDialog>}
    <Modal open={!desktop && Boolean(requestedId) && !item && !finished} title={t("Zapis ze Skrzynki")} onClose={dismissPreview}>{sourcePreview}</Modal>

    <div id="inbox-results-panel" tabIndex={-1} role={desktop ? "tabpanel" : "region"} aria-label={visible.length || initialInboxLoad || isError ? inboxStatusLabels[view] : emptyTitle}>
    {initialInboxLoad ? <ListSkeleton label={t("Ładowanie Skrzynki")} /> : null}
    <p className="sr-only" role="status">{refreshingInbox ? t("Odświeżanie Skrzynki…") : ""}</p>
    {visible.length ? <ul className="workspace-list inbox-results" role="list" aria-label={t("Wpisy Skrzynki")}>{visible.map((candidate,index) => {
      const kind = legacyModes.find((entry) => entry.id === candidate.kind);
      const content = candidate.content.trim();
      const source = safeHttpUrl(content.match(/^https?:\/\/\S+/i)?.[0]);
      const description = source ? content.slice(source.length).trim() : "";
      const Icon = source ? Link2 : kind?.icon ?? Inbox;
      const key = `status:${candidate.id}`;
      const selected = desktop && (item?.id === candidate.id || (!item && requestedId === candidate.id));
      const complete = {
        label: t("Oznacz jako wykonane"), icon: <Check />,
        onClick: () => void runInboxOperation(candidate, async () => {
          await done(candidate);
          if (!desktop) notifySuccess(t("Wykonane"));
        })
      };
      const assign = {
        label: t("Uporządkuj wpis"), icon: <ListPlus />, onClick: () => select(candidate)
      };
      const snooze = {
        label: t("Odłóż do jutra"), icon: <AlarmClock />,
        onClick: () => void runInboxOperation(candidate, () => changeStatus(candidate, "snoozed"))
      };
      const chooseDate = {
        label: t("Wybierz datę powrotu"), icon: <CalendarDays />, onClick: () => setSnoozeTarget(candidate)
      };
      const discard = {
        label: t("Odrzuć"), icon: <Trash2 />,
        onClick: () => void runInboxOperation(candidate, () => changeStatus(candidate, "discarded"))
      };
      const actions = [
        complete,
        assign,
        snooze,
        chooseDate,
        {label:t("Kiedyś / Może"), icon:<Inbox/>, onClick: () => void runInboxOperation(candidate, () => someday(candidate))},
        discard
      ];
      const restore = {
        label: t("Przywróć teraz"), icon: <RotateCcw aria-hidden="true" />,
        onClick: () => void runInboxOperation(candidate, async () => {
          await setInboxStatus(candidate.id, "unprocessed");
          notifyUndo({ message: t("Przywrócono do Skrzynki."), undo: () => setInboxStatus(candidate.id, candidate.status, candidate.snoozedUntil) });
        })
      };
      return <Fragment key={candidate.id}>
      {view === "unprocessed" && (!index || day(visible[index-1]!) !== day(candidate)) && <li role="presentation" className="inbox-day"><h2>{day(candidate)}</h2>
        {!index && <AddMenu textOnly label={loadQueue && isFetching ? t("Ładowanie…") : batchSize > 1 ? t("Uporządkuj wiele") : t("Uporządkuj wpis")} ariaLabel={batchSize > 1 ? t("Uporządkuj wiele") : t("Uporządkuj wpis")} disabled={saving || aiLoading || (loadQueue && isFetching)}
          items={[
            ...(batchSize > 1 ? [{label:t("Przejrzyj {0} wpisy",batchSize), icon:<ListPlus />, onClick:startBatch}] : [{label:t("Uporządkuj wpis"),icon:<ListPlus />,onClick:() => select(candidate)}]),
            {label:hasNextPage ? t("Wczytaj całą Skrzynkę do analizy") : t("Uporządkuj z AI"), icon:<Sparkles />, onClick:() => {
              setPlanOpen(true);
              if (hasNextPage) {setLoadQueue(true); if (isError) void fetchNextPage();}
            }}
          ]} />}</li>}
      <InboxRow id={candidate.id} selected={selected} disabled={saving || aiLoading}
        swipe={desktop ? undefined : view === "unprocessed"
          ? { right: assign, left: discard }
          : { right: restore }}>
        <div className="workspace-row-main">
          <Link draggable={desktop} className="workspace-row-link inbox-result-title" aria-describedby={`inbox-meta-${candidate.id}`} aria-label={candidate.content} to={`${inboxAddress(candidate.id, candidate.status)}${candidate.status === "unprocessed" ? "&organize=true" : ""}`} aria-current={selected ? "true" : undefined} aria-disabled={saving || aiLoading || undefined} onClick={(event) => {
            if (saving || aiLoading) { event.preventDefault(); return; }
            if (!desktop || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            select(candidate, event.currentTarget);
          }}><span className="workspace-row-leading"><Icon aria-hidden="true" /></span>
          <span className="workspace-row-copy">
            {source ? <LinkPreview entry={candidate} address={source} comment={description}/> : <strong className="inbox-content-preview">{candidate.content}</strong>}
          <small id={`inbox-meta-${candidate.id}`} className="inbox-result-meta">
            {source && description ? `${new URL(source).hostname.replace(/^www\./,"")} · ` : ""}
            {candidate.snoozedUntil
              ? returnLabel(candidate.snoozedUntil)
              : day(candidate) !== t("Wcześniej") && view === "unprocessed"
              ? new Date(candidate.createdAt).toLocaleTimeString(locale, { timeZone: state.workspaceTimezone, timeStyle: "short" })
              : new Date(candidate.createdAt).toLocaleDateString(locale, { timeZone: state.workspaceTimezone, dateStyle: "medium" })}
          </small></span></Link>
          {mutation.error(key) ? <p className="inline-mutation-error" role="alert">{mutation.error(key)} <button type="button" disabled={saving || aiLoading} onClick={() => void runInboxOperation(candidate)}>{t("Spróbuj ponownie")}</button></p> : null}
        </div>
        <div className="inbox-result-actions">
          {view === "unprocessed" || view === "snoozed" ? <AddMenu iconOnly label={t("Więcej opcji wpisu")} ariaLabel={t("Więcej opcji wpisu") + " · " + content.slice(0, 60)} disabled={saving || aiLoading}
            items={view === "snoozed" ? [restore, chooseDate] : actions} />
          : <Button variant="ghost" title={restore.label} aria-label={restore.label} loading={mutation.isBusy(key)} disabled={saving || aiLoading} onClick={restore.onClick}>{restore.icon}</Button>}
        </div>
      </InboxRow></Fragment>;
    })}</ul> : !initialInboxLoad && !inboxPage.isError ? <EmptyState icon={<Inbox />} title={emptyTitle} detail={emptyDetail} action={filtered ? <Button onClick={resetFilters}>{t("Wyczyść filtry")}</Button> : view === "unprocessed" && !hasNextPage && !captureOpen ? <Button variant="primary" onClick={() => requestAppQuickAdd({ mode: "inbox", draftKey: "knowledge-inbox" })}>{t("Zapisz do Skrzynki")}</Button> : undefined} /> : null}
    {inboxPage.isError ? <p className="inline-mutation-error" role="alert">{inboxPage.isFetchNextPageError ? t("Nie udało się pobrać kolejnych elementów Skrzynki.") : t("Nie udało się pobrać Skrzynki.")} <Button onClick={() => void (inboxPage.isFetchNextPageError ? fetchNextPage() : inboxPage.refetch())}>{t("Spróbuj ponownie")}</Button></p> : null}
    {inboxPage.hasNextPage && !isError ? <div className="list-pagination"><Button loading={inboxPage.isFetchingNextPage} onClick={() => void inboxPage.fetchNextPage()}>{t("Załaduj starsze")}</Button></div> : null}
    </div>
    </div>
    <InboxProcessingSurface onBack={intent && !completion.receipt ? backToDecision : undefined} desktop={desktop} open={Boolean(item) && (desktop || (!snoozeTarget && (!automaticSelection || Boolean(intent))))} busy={saving || aiLoading} title={panelTitle} focusKey={item ? `process:${item.id}` : finished ? "finished" : requestedId ? `source:${requestedId}` : ""} focusOnOpen={!automaticSelection} onClose={() => close()} idle={finished ? finishedContent : requestedId ? <div className="inbox-readonly-source">{sourcePreview}</div> : null}><div className={intent || aiProposal ? "quick-add" : "quick-add inbox-decision"}><CreationBody><fieldset className="creation-fields" disabled={saving || aiLoading || Boolean(completion.receipt)}>
      {item && !intent && <>{item.content.length > 520 || item.content.split("\n").length > 8 ?
        <details className="inbox-original inbox-long-entry">
          <summary>{t("Oryginalny wpis")}<span>{Array.from(item.content.split("\n").slice(0, 3).join(" ")).slice(0, 100).join("")}…</span></summary>
          <blockquote className="inbox-source-preview">{item.content}</blockquote>
        </details> : desktop && !sourceAddress && item.content.length <= 60 && !item.content.includes("\n") && visible.some(entry => entry.id === item.id)
          ? <details className="inbox-original" key={item.id}><summary>{t("Oryginalny wpis")}</summary><blockquote className="inbox-source-preview">{item.content}</blockquote></details>
          : <blockquote className="inbox-source-preview" tabIndex={0}>{item.content}</blockquote>}
        {sourceAddress && <LinkPreview entry={item} address={sourceAddress} expanded />}</>}
      {item && !intent && linkedActions.map(id => <Panel key={id}>
        <Link to={routeForEntity({type:"action",id})}>{state.actions.find(action => action.id === id)?.title}</Link>
        <div className="button-row">
          <Button onClick={() => runInboxOperation(item, () => setInboxStatus(item.id,"resolved",undefined,id))}>{t("Zachowaj powiązanie")}</Button>
          <Button onClick={() => runInboxOperation(item, () => setInboxStatus(item.id,"unprocessed",undefined,id))}>{t("Odłącz bez usuwania")}</Button>
        </div>
      </Panel>)}
      {!intent && aiProposal && noteProposalConflict ? <div role="alert"><p>{t("Masz własny szkic notatki. Wybierz, którą treść chcesz edytować.")}</p><div className="button-row"><Button onClick={() => { setNoteProposalConflict(false); chooseIntent("knowledge"); setForm((current) => ({ ...current, knowledgeKind: "note" })); }}>{t("Otwórz zapisany szkic")}</Button><Button onClick={() => applyAIProposal(true)}>{t("Zastąp szkic propozycją AI")}</Button></div></div> : null}
      {!intent && aiProposal ? <AIInboxTriagePreview proposal={aiProposal} state={state} onApprove={() => void approveAIProposal()} onEdit={() => applyAIProposal()} onReject={() => { setAIProposal(undefined); setNoteProposalConflict(false); }} onFeedback={(rating) => void submitInboxTriageFeedback(aiProposal.proposalId, rating)} /> : !intent ? <div className="intent-list">
        {choices.map(({ kind, label, Icon, reason }) => {
          const suggested = suggestionKind === kind;
          return <button key={kind} aria-describedby={suggested ? "capture-reason" : undefined} onClick={() => {
            if (kind === "action") chooseIntent("action");
            else {
              setForm(current => ({ ...current, knowledgeKind: kind }));
              chooseIntent("knowledge");
            }
          }}>
            <Icon aria-hidden="true" />
            <span><strong>{label}</strong>{suggested && <small id="capture-reason" aria-hidden="true"><b>{reason}</b></small>}</span>
          </button>;
        })}
        <div className="inbox-quick">{quickDecisions}</div>
        <details key={item?.id} className="inbox-more">
          <summary>{t("Więcej możliwości")}</summary>
          <Button onClick={() => chooseIntent("goal")}><Flag aria-hidden="true" />{t("Utwórz grupę")}</Button>
          {secondaryDecisions}
          {aiErrorMessage}
        </details>
        {item && mutation.error(`status:${item.id}`) ? <p role="alert">{mutation.error(`status:${item.id}`)}</p> : null}
      </div> : <>
        {desktop && <button className="back-link" onClick={backToDecision}>{t("← Wróć do decyzji")}</button>}
        {intent !== "knowledge" || form.knowledgeKind !== "note" ? <><label className="field-label" htmlFor="triage-title">{intent === "goal" ? t("Nazwa grupy") : intent === "action" ? t("Jakie Działanie wykonać?") : knowledgeKindGuidance[form.knowledgeKind].titleLabel}</label><input id="triage-title" placeholder={intent === "knowledge" ? knowledgeKindGuidance[form.knowledgeKind].titlePlaceholder : undefined} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required /></> : null}
        {intent === "knowledge" && form.knowledgeKind !== "note" && <><label className="field-label" htmlFor="triage-detail">{intent === "knowledge" ? knowledgeKindGuidance[form.knowledgeKind].detailLabel : t("Treść / kontekst")}{intent === "knowledge" && !knowledgeKindGuidance[form.knowledgeKind].detailRequired ? <span className="optional-label"> {t("opcjonalnie")}</span> : null}</label><textarea id="triage-detail" rows={4} required={intent === "knowledge" && knowledgeKindGuidance[form.knowledgeKind].detailRequired} placeholder={intent === "knowledge" ? knowledgeKindGuidance[form.knowledgeKind].detailPlaceholder : undefined} value={form.detail} onChange={(event) => setForm((current) => ({ ...current, detail: event.target.value }))} /></>}        {intent === "goal" ? <><label className="field-label" htmlFor="triage-outcome">{actionGroupType(form) === "category" ? t("Opis") : t("Rezultat")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><textarea id="triage-outcome" rows={3} value={form.outcome} onChange={(event) => setForm((current) => ({ ...current, outcome: event.target.value }))} /><label className="field-label" htmlFor="triage-goal-project">{t("Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="triage-goal-project" value={form.areaId} onChange={(event) => setForm((current) => ({ ...current, areaId: event.target.value }))}><option value="">{t("Bez Projektu")}</option>{state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select><ActionGroupTypePicker value={actionGroupType(form)} onChange={(groupType) => setForm((current) => ({ ...current, groupType }))} /><GoalCreationOptions value={{ ...emptyDraft, groupType: actionGroupType(form), mode: "goal", title: form.title, detail: form.outcome, firstActionTitle: form.firstAction, goalKind: form.goalKind, goalTemplateId: form.goalTemplateId, goalCriteria: form.goalCriteria }} onChange={(value) => setForm((current) => ({ ...current, firstAction: value.firstActionTitle ?? "", goalKind: value.goalKind ?? "custom", goalTemplateId: value.goalTemplateId ?? "", goalCriteria: value.goalCriteria ?? "" }))} />{actionGroupType(form) === "task" ? <><label className="field-label" htmlFor="triage-date">{t("Termin")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="triage-date" type="date" value={form.targetDate} onChange={(event) => setForm((current) => ({ ...current, targetDate: event.target.value }))} /></> : null}</> : null}
        {intent === "action" ? <TriageActionFields key={item?.id} value={form} onChange={(changes) => setForm((current) => ({ ...current, ...changes }))} /> : null}
        {intent === "knowledge" && <>{item?.kind === "link" && form.knowledgeKind === "resource" ? <KnowledgeSuggestions url={item.content} onUse={async (material) => {
          if (busyRef.current) return;
          if (!formDraft.flush() || !noteDraft.flush()) throw new Error(t("Nie udało się zapisać szkicu. Ponów zapis przed połączeniem materiału."));
          busyRef.current = true; setSaving(true);
          try { await triageExistingKnowledge(item.id, material.id, form.goalId || undefined, form.projectId || undefined); completeProcessing(resultReceipt(item, t("Powiązany materiał · {0}", material.title))); }
          finally { busyRef.current = false; setSaving(false); }
        }} /> : null}{form.knowledgeKind === "note" ? <KnowledgeNoteFields idPrefix={`inbox-note-${item?.id ?? "new"}`} content={noteDraft.value.detail} onContentChange={(detail) => noteDraft.setValue((current) => ({ ...current, detail }))} title={noteDraft.value.title} onTitleChange={(title) => noteDraft.setValue((current) => ({ ...current, title }))} contextInDetails context={t("Skrzynka · oryginał zostaje w historii")} disabled={saving}><label className="field-label" htmlFor="triage-note-goal">{t("Grupa działań")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="triage-note-goal" value={noteDraft.value.goalId} onChange={(event) => noteDraft.setValue((current) => ({ ...current, goalId: event.target.value }))}><option value="">{t("Bez grupy")}</option>{state.goals.filter((goal) => goal.visibility === "active").map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select><label className="field-label" htmlFor="triage-note-project">{t("Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="triage-note-project" value={noteDraft.value.projectId} onChange={(event) => noteDraft.setValue((current) => ({ ...current, projectId: event.target.value }))}><option value="">{t("Bez Projektu")}</option>{state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select><KnowledgeSourceField id="triage-note-source" value={noteDraft.value.sourceBookId} onChange={(sourceBookId) => noteDraft.setValue((current) => ({ ...current, sourceBookId }))} /></KnowledgeNoteFields> : <details className="inbox-more"><summary>{t("Więcej możliwości")}</summary>{form.knowledgeKind === "resource" ? <><BookCreationFields value={form} onChange={(changes) => setForm((current) => ({ ...current, ...changes }))} /></> : null}<label className="field-label" htmlFor="triage-goal">{t("Połącz z grupą")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="triage-goal" value={form.goalId} onChange={(event) => setForm((current) => ({ ...current, goalId: event.target.value, projectId: "" }))}><option value="">{t("Bez powiązania")}</option>{state.goals.filter((goal) => goal.visibility === "active").map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select><label className="field-label" htmlFor="triage-project">{t("Połącz z Projektem")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="triage-project" value={form.projectId} onChange={(event) => setForm((current) => ({ ...current, projectId: event.target.value, goalId: "" }))}><option value="">{t("Bez powiązania")}</option>{state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select></details>}</>}
        {noteDraft.status !== "idle" && intent === "knowledge" && form.knowledgeKind === "note" ? <DraftStatus status={noteDraft.status} restored={noteDraft.restored} errorMessage={noteDraft.errorMessage} onRetry={() => void noteDraft.retry()} onCopy={() => void navigator.clipboard?.writeText(`${noteDraft.value.title}\n${noteDraft.value.detail}`)} /> : null}
        {noteDraft.dirty && intent === "knowledge" && form.knowledgeKind === "note" ? <Button type="button" variant="ghost" onClick={() => noteDraft.discard()}>{t("Odrzuć szkic")}</Button> : null}


        {destination && <p className="quick-add-context-summary">{t("Miejsce zapisu:")} {destination}</p>}
        {item && <details className="inbox-original"><summary>{t("Oryginalny wpis")}</summary><blockquote className="inbox-source-preview">{item.content}</blockquote></details>}
        {intent === "knowledge" && <details className="inbox-knowledge-type"><summary>{t("Zmień typ ·")}{" "}{knowledgeKindGuidance[form.knowledgeKind].label}</summary><KnowledgeKindPicker value={form.knowledgeKind} onChange={(knowledgeKind) => { if (form.knowledgeKind === "note" && !noteDraft.flush()) { setError(t("Nie udało się zapisać szkicu na tym urządzeniu. Skopiuj treść albo ponów zapis szkicu przed zmianą rodzaju.")); return; } if (knowledgeKind === "note" && !noteDraft.dirty) noteDraft.setValue((current) => ({ ...current, detail: form.detail, title: "" })); setError(""); setForm((current) => ({ ...current, knowledgeKind, isBook: knowledgeKind === "resource" ? current.isBook : false })); }} name="triage-knowledge-kind" /></details>}

      </>}
    </fieldset>{error ? <p className="auth-message error" role="alert">{error}</p> : null}</CreationBody>{intent || completion.receipt ? <CreationFooter><Button variant="ghost" disabled={saving} onClick={() => close()}>{t("Anuluj")}</Button><Button variant="primary" loading={saving} disabled={!completion.receipt && ((intent === "knowledge" && form.knowledgeKind === "note" ? !noteDraft.value.detail.trim() : !form.title.trim()) || (intent === "knowledge" && form.knowledgeKind !== "note" && knowledgeKindGuidance[form.knowledgeKind].detailRequired && !form.detail.trim()))} onClick={() => void finish()}><Check />{completion.receipt ? t("Usuń zapisany szkic") : intent === "knowledge" && form.knowledgeKind === "note" ? t("Zapisz notatkę") : intent === "knowledge" ? knowledgeKindGuidance[form.knowledgeKind].saveLabel : t("Zapisz")}</Button></CreationFooter> : null}</div></InboxProcessingSurface>
    <Modal open={Boolean(snoozeTarget)} title={t("Wybierz datę powrotu")} closeDisabled={saving} onClose={closeSnooze}>
      {snoozeTarget && <form className="inbox-return" onSubmit={event => {
        event.preventDefault();
        if (returnDate > today) void snoozeOn(snoozeTarget, returnDate);
      }}>
        {returnDates.map((date, index) => <Button key={date} type="button" disabled={saving} onClick={() => snoozeOn(snoozeTarget, date)}>
          {index === 0 ? t("Jutro") : index === returnDates.length - 1 ? t("Za 7 dni") : t("Najbliższy poniedziałek")}
          <small>{returnLabel(inboxReturnTime(date, state.workspaceTimezone))}</small>
        </Button>)}
        <label className="field-label" htmlFor="inbox-return-date">{t("Własna data")} · {state.workspaceTimezone}</label>
        <input type="date" id="inbox-return-date" required min={returnDates[0]} disabled={saving} value={returnDate} onChange={event => setReturnDate(event.target.value)} />
        {returnDate && <small role="status">{returnDate > today ? returnLabel(inboxReturnTime(returnDate, state.workspaceTimezone)) : t("Wybierz przyszły dzień.")}</small>}
        {(mutation.error(`status:${snoozeTarget.id}`) || error) && <p role="alert">{mutation.error(`status:${snoozeTarget.id}`) || error}</p>}
        <div className="modal-actions">
          <Button type="button" disabled={saving} onClick={closeSnooze}>{t("Anuluj")}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={returnDate <= today}>{t("Odłóż")}</Button>
        </div>
      </form>}
    </Modal>
  </div>;
}

export function InboxPage() {
  return <AppShell addAction={{label:t("Dodaj"), ariaLabel:t("Dodaj do Skrzynki"), quickAdd:{mode:"inbox"}}}>
    <PageHeading mobileTitle={t("Skrzynka")} title={t("Skrzynka")} />
    <KnowledgeInbox />
  </AppShell>;
}
