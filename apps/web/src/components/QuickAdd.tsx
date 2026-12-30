import { language, t } from "../i18n/language";
import { actionGroupType } from "../domain/actionGroups";
import { ActionGroupTypePicker } from "./ActionGroupTypePicker";
import { KnowledgeSourceField } from "./KnowledgeSourceField";
import { CreationMaterialsContext } from "./CreationMaterialsContext";
import { KnowledgeSuggestions } from "./KnowledgeSuggestions";
import { ProjectCategoryPicker } from "./ProjectCategoryPicker";
import { ProjectPresetPicker } from "./ProjectPresetPicker";
import { BookMarked, ChevronDown, Flag, FolderKanban, Library, ListPlus, Plus, Repeat2 } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useStore } from "../app/useStore";
import { normalizeQuickAddContext, normalizeQuickAddMode, parseQuickAddCommand, splitQuickAddContent, type QuickAddMode } from "../domain/quickAdd";
import { captureErrorMessage, normalizeCapture } from "../domain/capture";
import { normalizeHttpUrl } from "../domain/http-url";
import { knowledgeDefaultRelationMeaning } from "../domain/labels";
import { creatableKnowledgeKinds, knowledgeKindGuidance, type CreatableKnowledgeKind } from "../domain/knowledge-kinds";
import { useActionFeedback } from "./action-feedback-context";
import { FormTransition } from "./FormTransition";
import { DraftStatus } from "./DraftStatus";
import { ActionCreationFields } from "./ActionCreationFields";
import { DraftRecovery } from "./DraftRecovery";
import { GoalCreationOptions } from "./GoalCreationOptions";
import { BookCreationFields } from "./BookCreationFields";
import { CreationDialog } from "./CreationForm";
import { useNavigate } from "react-router-dom";
import { useCreationReceipt } from "./useCreationReceipt";
import { RoutineCreationFields } from "./RoutineCreationFields";
import { useCaptureFeedback } from "./useCaptureFeedback";
import { CaptureComposer } from "./CaptureComposer";
import { creationScope, readLibraryDraftChoices, useCreationDraft, type LibraryDraftChoice } from "./useCreationDraft";
import { restartRejectedDraft, type CreationReceipt, type QuickAddDraft, type QuickAddRequest } from "./creationDraft";
import { isOperationRejected } from "../lib/operationFailure";
export type { QuickAddRequest } from "./creationDraft";
import { Button } from "./ui";
import { finishPerformanceTiming } from "../lib/performanceMetrics";
import { KnowledgeKindPicker } from "./KnowledgeKindPicker";
import { MultiCombobox } from "./MultiCombobox";
import { nextOccurrenceDates } from "../domain/recurrence";
import type { RecurringActionTemplate } from "../domain/types";
import { categoryPresetSuggestion } from "../domain/projectPresets";
import { shiftDate } from "../domain/activity";
import { describeActionSchedule, scheduleChoiceFor, type ScheduleChoice } from "../domain/actionPresentation";
import { prepareKnowledgeNote } from "../domain/knowledgeNote";
import { KnowledgeNoteFields } from "./KnowledgeNoteFields";
import { useAuth } from "../auth/useAuth";


const libraryTitles = { note: t("Dodaj notatkę"), resource: t("Dodaj materiał"), decision: t("Dodaj decyzję") };
const modes = [
  { id: "action" as const, label: t("Działanie"), command: language === "en" ? "/action" : "/dzialanie", icon: ListPlus },
  { id: "goal" as const, label: t("Grupa działań"), command: language === "en" ? "/group" : "/grupa", icon: Flag },
  { id: "project" as const, label: t("Projekt"), command: language === "en" ? "/project" : "/projekt", icon: FolderKanban },
  { id: "routine" as const, label: t("Rutyna"), command: language === "en" ? "/routine" : "/rutyna", icon: Repeat2 },
  { id: "inbox" as const, label: t("Skrzynka"), command: language === "en" ? "/inbox" : "/skrzynka", icon: BookMarked },
  { id: "library" as const, label: t("Biblioteka"), command: language === "en" ? "/library" : "/wiedza", icon: Library }
] satisfies Array<{ id: QuickAddMode; label: string; command: string; icon: typeof ListPlus }>;

const copy = {
  action: { label: t("Co chcesz zrobić?"), placeholder: t("Np. Spisać trzy pytania do rozmowy"), submit: t("Dodaj Działanie"), detail: t("Działanie zapisze się w bieżącym kontekście") },
  goal: { label: t("Nazwa grupy"), placeholder: t("Np. UI/UX lub Wydajność"), submit: t("Utwórz grupę"), detail: t("Grupa działań zapisze się w bieżącym kontekście") },
  project: { label: t("Jaki Projekt utworzyć?"), placeholder: t("Np. Finanse osobiste"), submit: t("Utwórz Projekt"), detail: t("Projekt stanie się stałym miejscem dla pracy") },
  routine: { label: t("Co ma się powtarzać?"), placeholder: t("Np. Cotygodniowy przegląd"), submit: t("Utwórz Rutynę"), detail: t("Domyślnie co tydzień, od dzisiaj") },
  inbox: { label: t("Co chcesz zachować?"), placeholder: t("Wklej link albo zapisz treść\nUporządkujesz później"), submit: t("Zapisz do Skrzynki"), detail: t("Treść trafi do Skrzynki") },
  library: { label: t("Co chcesz uporządkować?"), placeholder: t("Np. Wzorzec repozytorium"), submit: t("Zapisz w Bibliotece"), detail: t("Powstanie uporządkowany element Wiedzy") },
  knowledge: { label: t("Co chcesz zachować?"), placeholder: t("Wklej link albo zapisz treść\nUporządkujesz później"), submit: t("Zapisz do Skrzynki"), detail: t("Zgodność ze starszą komendą — surowa treść trafi do Skrzynki") }
} satisfies Record<QuickAddMode, { label: string; placeholder: string; submit: string; detail: string }>;



type QuickAddProps = { open: boolean; request?: QuickAddRequest; onClose: () => void };
type LibrarySession = { id: string; current?: LibraryDraftChoice; choices: LibraryDraftChoice[]; resume: (choice: LibraryDraftChoice) => void };


export function QuickAdd(props: QuickAddProps) {
  return props.request?.knowledgeEntry && props.request.mode === "library"
    ? <LibraryQuickAdd {...props} request={props.request} />
    : <QuickAddForm {...props} />;
}

function LibraryQuickAdd({ request, ...props }: QuickAddProps & { request: QuickAddRequest }) {
  const { user, mode } = useAuth();
  const { state } = useStore();
  const workspaceId = state.workspaceId ?? (mode === "demo" ? "demo-workspace" : undefined);
  const [id] = useState(() => crypto.randomUUID());
  const [selection, setSelection] = useState<{ userId: string; workspaceId: string; choice: LibraryDraftChoice }>();
  const current = selection && selection.userId === user?.id && selection.workspaceId === workspaceId ? selection.choice : undefined;
  const choices = useMemo(() => user?.id && workspaceId ? readLibraryDraftChoices(user.id, workspaceId, request).filter((choice) => choice.key !== current?.key) : [], [current?.key, request, user?.id, workspaceId]);
  return <QuickAddForm key={current?.key ?? id} {...props} request={current ? { ...request, libraryKind: current.kind } : request} librarySession={{ id, current, choices, resume: (choice) => { if (user?.id && workspaceId) setSelection({ userId: user.id, workspaceId, choice }); } }} />;
}

function QuickAddForm({ open, request, onClose, librarySession }: QuickAddProps & { librarySession?: LibrarySession }) {
  const { state, createAction, createGoal, createArea, createRecurringAction, createKnowledge, capture, materializeRecurring, linkKnowledge } = useStore();
  const { notifySuccess } = useActionFeedback();
  const notifyCapture = useCaptureFeedback();
  const currentDate = new Intl.DateTimeFormat("en-CA", { timeZone: state.workspaceTimezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [activeMode, setActiveMode] = useState(request?.mode);
  const draftRequest = { ...request, mode: activeMode };
  const draft = useCreationDraft(draftRequest, librarySession);
  const sessionDrafts = useRef(new Map<string, string>());
  const initialDraft = { ...draft.initial, title: "", content: "" };
  const navigate = useNavigate();
  const completion = useCreationReceipt(draft.storageKey, { value: draft.value.receipt, save: (receipt) => { draft.setValue((current) => ({ ...current, receipt })); return draft.flush(); } });
  const receipt = completion.receipt;
  const requestMaterialKnowledgeIds = draft.value.materialKnowledgeIds ?? [];
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const typeSummaryRef = useRef<HTMLButtonElement>(null);
  const [captureConfirmed, setCaptureConfirmed] = useState(false);
  const captureCloseGuard = useRef<(() => boolean) | null>(null);
  const [typePickerOpen, setTypePickerOpen] = useState(!request?.mode);
  const [typeChosen, setTypeChosen] = useState(Boolean(request?.mode));
  const [scheduleChoiceOverride, setScheduleChoiceOverride] = useState<ScheduleChoice>();
  const modeCopy = copy[draft.value.mode] ?? copy.inbox;
  const libraryGuidance = draft.value.mode === "library" ? knowledgeKindGuidance[draft.value.libraryKind] : undefined;
  const resourceEntry = draft.value.mode === "library" && draft.value.libraryKind === "resource";
  const detailRequired = draft.value.mode === "library" && Boolean(libraryGuidance?.detailRequired);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [libraryDetailsOpen, setLibraryDetailsOpen] = useState(false);
  const detailRef = useRef<HTMLTextAreaElement>(null);
  const shortNote = draft.value.mode === "library" && draft.value.libraryKind === "note";
  const compactLibrary = Boolean(librarySession);
  const scheduledFor = draft.value.scheduledFor ?? "";
  const tomorrowDate = shiftDate(currentDate, 1);
  const scheduleChoice = scheduleChoiceOverride ?? scheduleChoiceFor(scheduledFor, currentDate, tomorrowDate);
  const activeGoals = useMemo(() => state.goals.filter((goal) => goal.visibility === "active" && (draft.value.mode === "library" || goal.status === "active")), [draft.value.mode, state.goals]);
  const activeAreas = useMemo(() => state.areas.filter((area) => area.visibility === "active"), [state.areas]);
  const selectedGoalId = draft.value.context.startsWith("goal:") ? draft.value.context.slice(5) : undefined;
  const selectedAreaId = draft.value.context.startsWith("area:") ? draft.value.context.slice(5) : undefined;
  const normalizedContext = useMemo(() => normalizeQuickAddContext({ mode: draft.value.mode, goalId: selectedGoalId, areaId: selectedAreaId, goalIds: draft.value.goalIds, activeGoals, activeAreas }), [activeAreas, activeGoals, draft.value.goalIds, draft.value.mode, selectedAreaId, selectedGoalId]);
  const selectedGoal = normalizedContext.goalId ? activeGoals.find((goal) => goal.id === normalizedContext.goalId) : undefined;
  const effectiveAreaId = normalizedContext.areaId;
  const contextSummary = selectedGoal ? t("Grupa: {0}{1}", selectedGoal.title, effectiveAreaId ? t(" · Projekt: {0}", activeAreas.find((area) => area.id === effectiveAreaId)?.name ?? t("niedostępny")) : "") : effectiveAreaId ? t("Projekt: {0}", activeAreas.find((area) => area.id === effectiveAreaId)?.name ?? t("niedostępny")) : draft.value.mode === "inbox" ? t("Bez powiązań") : draft.value.mode === "project" ? t("Nowy samodzielny Projekt") : t("Bez powiązania");
  const libraryContext = [
    effectiveAreaId ? contextSummary : undefined,
    ...normalizedContext.goalIds.map((id) => activeGoals.find((goal) => goal.id === id)?.title).filter(Boolean).map((title) => compactLibrary ? t("Grupa działań: {0}", title) : title)
  ].filter(Boolean).join(" · ");
  const scheduleSummary = draft.value.mode === "action" ? `${describeActionSchedule({ scheduledFor: scheduledFor || undefined }, currentDate, state.workspaceTimezone)} · ${draft.value.pinnedToToday ? t("Na Starcie") : t("nieprzypięte")}` : undefined;
  const routinePreview = useMemo(() => {
    if (draft.value.mode !== "routine") return [];
    const startsOn = draft.value.routineStartsOn || currentDate;
    const preview = { id: "quick-add-preview", title: draft.value.title || t("Rutyna"), detail: draft.value.detail, timezone: state.workspaceTimezone, startsOn, rule: { unit: draft.value.routineUnit, interval: Math.max(1, Number(draft.value.routineInterval) || 1), weekdays: draft.value.routineUnit === "week" ? draft.value.routineWeekdays : undefined, dayOfMonth: draft.value.routineUnit === "month" ? Number(startsOn.slice(8, 10)) : undefined, endsOn: draft.value.routineEndsOn || undefined }, missedPolicy: draft.value.routineMissedPolicy ?? "skip_missed" as const, status: "active" as const, checklist: [], skippedOccurrenceCount: 0, createdAt: "", updatedAt: "" } satisfies RecurringActionTemplate;
    return nextOccurrenceDates(preview, currentDate, 3);
  }, [currentDate, draft.value, state.workspaceTimezone]);
  const titleForMode = ({ action: t("Nowe Działanie"), goal: t("Nowa grupa działań"), project: t("Nowy Projekt"), routine: t("Nowa Rutyna"), inbox: t("Dodaj do Skrzynki"), library: t("Dodaj do Biblioteki"), knowledge: t("Dodaj do Skrzynki") } as Record<QuickAddMode, string>)[draft.value.mode] ?? t("Dodaj");

  useEffect(() => { setContextExpanded(false); }, [draft.storageKey, draft.value.mode]);
  useLayoutEffect(() => {
    const field = detailRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.max(72, Math.min(field.scrollHeight, 240))}px`;
  }, [draft.value.detail, draft.value.mode, draft.value.libraryKind]);

  // Keep each type's explicit context while sharing the text and preserving
  // date, recurrence and resource settings when the user switches away.
  const changeMode = (current: QuickAddDraft, requestedMode: QuickAddMode, content?: string): QuickAddDraft => {
    const mode = normalizeQuickAddMode(requestedMode);
    const source = normalizeQuickAddContext({ mode, goalId: current.context.startsWith("goal:") ? current.context.slice(5) : undefined, areaId: current.context.startsWith("area:") ? current.context.slice(5) : undefined, goalIds: current.goalIds, activeGoals, activeAreas });
    const contexts = { ...current.contexts, [current.mode]: current.context };
    const inheritedContext = mode === "project" || mode === "inbox" ? "" : mode === "goal" || mode === "library" ? (source.areaId ? `area:${source.areaId}` : source.unavailable ? current.context : "") : current.context;
    const text = content ?? (current.mode === "inbox" ? current.content : `${current.title}${current.detail ? `\n${current.detail}` : ""}`);
    const split = splitQuickAddContent(text);
    return { ...current, mode, contexts, context: mode === current.mode ? current.context : contexts[mode] ?? inheritedContext, goalIds: mode === "library" && contexts.library === undefined ? Array.from(new Set([...current.goalIds, ...source.goalIds])) : current.goalIds, content: text, title: split.title, detail: split.detail };
  };
  const setMode = (mode: QuickAddMode, content?: string) => {
    if (savingRef.current || receipt || draft.value.attempted || captureConfirmed) return;
    if (mode === draft.value.mode) {
      setTypeChosen(true);
      if (content !== undefined) draft.setValue(changeMode(draft.value, mode, content));
      setTypePickerOpen(false); return;
    }
    if (!draft.flush()) return;
    sessionDrafts.current.set(draft.scope, JSON.stringify(draft.value));
    let changed = changeMode(draft.value, mode, content);
    if (mode === "library" && draft.value.libraryKind === "note") changed = { ...changed, title: "", detail: content ?? (draft.value.mode === "inbox" ? draft.value.content : `${draft.value.title}${draft.value.detail ? `\n${draft.value.detail}` : ""}`) };
    const nextRequest = { ...request, mode };
    const nextScope = creationScope(nextRequest);
    const result = draft.fork(nextRequest, changed, sessionDrafts.current.get(nextScope));
    if (result.error) { setError(result.error); return; }
    setTypeChosen(true);
    if (result.value) sessionDrafts.current.set(nextScope, result.value);
    setError(result.conflict ? t("Ten typ ma inny szkic. Bieżąca treść jest dostępna w sekcji Inne szkice do odzyskania.") : "");
    setActiveMode(mode); setScheduleChoiceOverride(undefined); setTypePickerOpen(false);
    if (content === undefined) typeSummaryRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => { if (open) finishPerformanceTiming("quick-add", "quick-add-open"); }, [open]);
  useEffect(() => { if (open) setTypePickerOpen(!request?.mode); }, [open, request?.mode]);

  const close = () => {
    if (savingRef.current) return;
    if (draft.value.mode === "inbox" && captureCloseGuard.current && !captureCloseGuard.current()) return;
    if (!draft.flush()) return;
    setError(""); onClose();
  };
  const updateStructuredField = (field: "title" | "detail", value: string) => {
    setError("");
    draft.setValue((current) => ({ ...current, [field]: value, content: field === "title" ? `${value}${current.detail ? `\n${current.detail}` : ""}` : `${current.title}${value ? `\n${value}` : ""}` }));
  };
  const updateTitleField = (value: string) => {
    const command = compactLibrary ? undefined : parseQuickAddCommand(value);
    if (!command) { updateStructuredField("title", value); return; }
    setMode(command.mode, `${command.content}${!command.content.includes("\n") && draft.value.detail ? `\n${draft.value.detail}` : ""}`);
  };
  const changeLibraryKind = (libraryKind: CreatableKnowledgeKind) => {
    setError("");
    draft.setValue((current) => ({
      ...current,
      libraryKind,
      title: compactLibrary && libraryKind !== "note" && !current.title.trim() && current.detail.trim() ? prepareKnowledgeNote(current.detail).title : current.title,
      detail: compactLibrary && libraryKind === "note" && !current.detail.trim() ? current.title : current.detail,
      actionMeaning: current.actionId ? knowledgeDefaultRelationMeaning(libraryKind) as QuickAddDraft["actionMeaning"] : undefined
    }), true);
  };
  const showFieldError = (message: string, id: string) => {
    setError(message);
    const field = document.getElementById(id);
    field?.closest("details")?.setAttribute("open", "");
    field?.focus({ preventScroll: true });
  };

  const settleReceipt = async (result: NonNullable<typeof receipt>) => {
    if (result.pendingOccurrences) {
      try { await materializeRecurring(currentDate); }
      catch { setError(t("Rutyna została zapisana, ale nie udało się przygotować jej wystąpień. Ponów przygotowanie.")); return; }
      result = { ...result, pendingOccurrences: false };
      if (!completion.remember(result)) { setError(t("Zapis potwierdzony. Usuń zapisany szkic.")); return; }
    }
    if (!completion.finish(() => draft.clear({ ...initialDraft, knowledgeIdempotencyKey: crypto.randomUUID() }))) { setError(t("Zapis się udał, ale szkic pozostał na tym urządzeniu. Usuń zapisany szkic.")); return; }
    notifySuccess(result.message, { label: draft.value.mode === "library" ? t("Otwórz wpis") : t("Otwórz"), onClick: () => navigate(result.url) });
    window.dispatchEvent(new CustomEvent("creation:succeeded", { detail: { id: result.id, mode: draft.value.mode } }));
    setError(""); onClose();
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRef.current) return;
    if (receipt) {
      savingRef.current = true; setSaving(true); setError("");
      try { await settleReceipt(receipt); }
      finally { savingRef.current = false; setSaving(false); }
      return;
    }
    const mode = draft.value.mode;
    if (mode === "project" && draft.value.projectTypeId && !state.projectTypes?.some(type => type.id === draft.value.projectTypeId && !type.archived)) {
      showFieldError(t("Wybierz dostępny szablon projektu."), "project-preset");
      return;
    }
    const shortNote = mode === "library" && draft.value.libraryKind === "note";
    const detail = draft.value.detail.trim();
    if (shortNote && !detail) { showFieldError(t("Wpisz treść notatki."), "quick-add-content"); return; }
    const preparedNote = shortNote ? prepareKnowledgeNote(detail, draft.value.title) : undefined;
    const content = mode === "inbox" ? draft.value.content : shortNote ? detail : `${draft.value.title.trim()}${detail ? `\n${detail}` : ""}`;
    const title = preparedNote?.title ?? draft.value.title.trim();
    const formData = { mode: normalizeQuickAddMode(mode), content, title, detail, goalId: normalizedContext.goalId, areaId: effectiveAreaId, scheduledFor, pinnedToToday: draft.value.pinnedToToday };
    if (!content.trim() || (mode !== "inbox" && !title)) {
      showFieldError(({ action: t("Podaj nazwę Działania."), goal: t("Podaj nazwę grupy."), project: t("Podaj nazwę Projektu."), routine: t("Podaj nazwę Rutyny."), library: t("Podaj nazwę wpisu."), inbox: t("Wpisz treść."), knowledge: t("Wpisz treść.") } as const)[mode], "quick-add-title"); return;
    }
    if (mode === "library" && draft.value.actionId && !state.actions.some((item) => item.id === draft.value.actionId)) { setError(t("Działanie jest niedostępne.")); return; }
    if (mode === "library" && draft.value.libraryKind === "note" && draft.value.sourceMaterialId && state.knowledge.some((item) => item.id === draft.value.sourceMaterialId && (item.type !== "resource" || item.trashedAt))) { setError(t("Źródło jest niedostępne. Zmień źródło.")); return; }
    if (normalizedContext.unavailable) { setError(t("Wybrane powiązanie jest niedostępne: {0}. Zmień je albo odłącz przed zapisem.", normalizedContext.unavailable.label)); return; }
    if (mode === "routine") {
      const interval = Number(draft.value.routineInterval);
      if (!Number.isInteger(interval) || interval < 1 || interval > 99) { showFieldError(t("Interwał Rutyny musi być liczbą całkowitą od 1 do 99."), "quick-add-routine-interval"); return; }
      if (!draft.value.routineStartsOn) { showFieldError(t("Podaj datę początku Rutyny."), "quick-add-routine-start"); return; }
      if (draft.value.routineEndsOn && draft.value.routineEndsOn < draft.value.routineStartsOn) { showFieldError(t("Data końca nie może poprzedzać początku."), "quick-add-routine-end"); return; }
      if (draft.value.routineUnit === "week" && !draft.value.routineWeekdays.length) { showFieldError(t("Wybierz co najmniej jeden dzień tygodnia."), "quick-add-routine-weekday-1"); return; }
    }
    if (mode === "library") {
      if (draft.value.libraryKind === "decision" && !detail) { showFieldError(t("Uzasadnienie decyzji jest wymagane."), "quick-add-detail"); return; }
      if (draft.value.libraryKind === "resource") {
        try { normalizeHttpUrl(draft.value.sourceUrl); }
        catch { showFieldError(t("Podaj pełny adres HTTP lub HTTPS, np. https://example.com."), "quick-add-library-url"); return; }
      }
    }
    const previousAttempt = Boolean(draft.value.attempted);
    if (mode === "action" || shortNote) draft.setValue((current) => ({ ...current, attempted: true }));
    if (!draft.flush()) { draft.setValue((current) => ({ ...current, attempted: previousAttempt })); setError(t("Nie udało się zachować szkicu. Ponów zapis szkicu przed wysłaniem.")); return; }
    savingRef.current = true;
    setSaving(true); setError("");
    // Snapshot all options before the first await. Controls remain locked until settlement.
    const snapshot = structuredClone(draft.value);
    let result: CreationReceipt | undefined;
    try {
      if (!result) {
        let id: string;
        let url: string;
        let message: string;
        if (formData.mode === "action") {
          id = await createAction({ title, detail, goalId: formData.goalId, areaId: formData.areaId, scheduledFor: formData.scheduledFor || undefined, pinnedToToday: formData.pinnedToToday, materialKnowledgeIds: requestMaterialKnowledgeIds }, snapshot.knowledgeIdempotencyKey);
          url = `/actions/${id}`; message = t("Działanie dodane.");
        } else if (formData.mode === "goal") {
          id = await createGoal({ title, outcome: detail, groupType: actionGroupType(snapshot), areaId: formData.areaId, kind: snapshot.goalKind ?? "custom", templateId: actionGroupType(snapshot) === "task" ? snapshot.goalTemplateId : undefined, firstActionTitle: snapshot.firstActionTitle || undefined, criteria: actionGroupType(snapshot) === "task" ? (snapshot.goalCriteria ?? "").split("\n").map((value) => value.trim()).filter(Boolean) : [], materialKnowledgeIds: requestMaterialKnowledgeIds });
          url = `/goals/${id}`; message = t("Grupa utworzona.");
        } else if (formData.mode === "project") {
          id = await createArea(title, detail || undefined, undefined, snapshot.projectCategoryIds ?? [], snapshot.projectPreset ?? "standard", snapshot.projectTypeId, snapshot.projectLayout);
          url = `/projects/${id}`; message = t("Projekt utworzony.");
        } else if (formData.mode === "routine") {
          id = await createRecurringAction({ title, detail, goalId: formData.goalId, areaId: formData.areaId, timezone: state.workspaceTimezone, startsOn: snapshot.routineStartsOn, rule: { unit: snapshot.routineUnit, interval: Number(snapshot.routineInterval), weekdays: snapshot.routineUnit === "week" ? snapshot.routineWeekdays : undefined, dayOfMonth: snapshot.routineUnit === "month" ? Number(snapshot.routineStartsOn.slice(8, 10)) : undefined, endsOn: snapshot.routineEndsOn || undefined }, missedPolicy: snapshot.routineMissedPolicy ?? "skip_missed", checklist: (snapshot.routineChecklist ?? "").split("\n").map((value) => value.trim()).filter(Boolean) });
          url = `/routines?series=${id}`; message = t("Rutyna utworzona.");
        } else if (formData.mode === "inbox") {
          const normalized = normalizeCapture(formData.content);
          const item = await capture(normalized.content, normalized.kind, snapshot.knowledgeIdempotencyKey);
          id = item.id; url = `/inbox?status=${item.status}&item=${id}`; message = t("Zapisano w Skrzynce.");
        } else {
          const kind = snapshot.libraryKind;
          const relations = [
            ...(formData.areaId ? [{ meaning: knowledgeDefaultRelationMeaning(kind), target: { areaId: formData.areaId } }] : []),
            ...normalizedContext.goalIds.map((goalId) => ({ meaning: knowledgeDefaultRelationMeaning(kind), target: { goalId } })),
            ...(snapshot.actionId ? [{ meaning: snapshot.actionMeaning ?? knowledgeDefaultRelationMeaning(kind), target: { actionId: snapshot.actionId } }] : []),
            ...(kind === "note" && snapshot.sourceMaterialId ? [{ meaning: "source" as const, target: { targetKnowledgeItemId: snapshot.sourceMaterialId } }] : [])
          ];
          id = await createKnowledge({ kind, title, detail, sourceUrl: kind === "resource" ? normalizeHttpUrl(snapshot.sourceUrl) : undefined, relations, resourceFormat: kind === "resource" && snapshot.isBook ? "book" : undefined, resourceAuthor: kind === "resource" && snapshot.isBook ? snapshot.resourceAuthor : undefined, readingStatus: kind === "resource" && snapshot.isBook ? snapshot.readingStatus ?? "to_read" : undefined, ...(kind === "note" ? { idempotencyKey: snapshot.knowledgeIdempotencyKey } : {}) });
          url = `/knowledge/${id}`; message = t("{0} zapisano w Bibliotece.", knowledgeKindGuidance[kind].label);
        }
        result = { id, url, message, pendingOccurrences: formData.mode === "routine" };
        if (!completion.remember(result)) { setError(t("Zapis potwierdzony. Nie udało się zachować potwierdzenia na urządzeniu. Nie wysyłaj ponownie; usuń zapisany szkic.")); return; }
      }
      await settleReceipt(result);
    } catch (caught) {
      // A rejected first attempt can be corrected. A rejection on a later
      // retry cannot disprove an earlier lost success (e.g. access revoked).
      const canCorrect = !result && !previousAttempt && (mode === "action" || shortNote) && isOperationRejected(caught);
      if (canCorrect) {
        draft.setValue(restartRejectedDraft(snapshot));
        draft.flush();
      }
      setError(canCorrect ? t("Zapis został odrzucony. Popraw pola lub powiązania i spróbuj ponownie.") : caught instanceof Error ? captureErrorMessage(caught.message) : t("Nie udało się zapisać. Spróbuj ponownie."));
    }
    finally { savingRef.current = false; setSaving(false); }
  };

  const contextOptions = <><option value="">{t("Bez powiązania")}</option>{activeGoals.length ? <optgroup label={t("Grupy działań")}>{activeGoals.filter((goal) => !effectiveAreaId || goal.areaId === effectiveAreaId).map((goal) => <option key={goal.id} value={`goal:${goal.id}`}>{goal.title}{goal.areaId ? t(" · w Projekcie") : ""}</option>)}</optgroup> : null}{activeAreas.length ? <optgroup label={t("Projekty")}>{activeAreas.map((area) => <option key={area.id} value={`area:${area.id}`}>{area.name}</option>)}</optgroup> : null}</>;
  const knowledgeTarget = draft.value.actionId ? { actionId: draft.value.actionId } : normalizedContext.goalIds.length === 1 ? { goalId: normalizedContext.goalIds[0]! } : !normalizedContext.goalIds.length && effectiveAreaId ? { areaId: effectiveAreaId } : undefined;
  const libraryRelations = libraryGuidance ? <>
    <label className="quick-add-field" htmlFor="quick-add-library-project"><span className="field-label">{t("Projekt")}</span>
      <select id="quick-add-library-project" value={effectiveAreaId ? `area:${effectiveAreaId}` : ""} onChange={(event) => draft.setValue((current) => ({ ...current, context: event.target.value }))}>
        <option value="">{t("Bez Projektu")}</option>
        {activeAreas.map((area) => <option key={area.id} value={`area:${area.id}`}>{area.name}</option>)}
      </select>
    </label>
    {activeGoals.length ? <div className="quick-add-field">
      <span className="field-label">{t("Powiązane Grupy działań")}</span>
      <MultiCombobox disabled={saving || Boolean(receipt) || draft.value.attempted} label={t("Powiązane Grupy działań")} options={activeGoals.map((goal) => ({ id: goal.id, label: goal.title }))} value={normalizedContext.goalIds} onChange={(goalIds) => draft.setValue((current) => ({ ...current, goalIds, context: effectiveAreaId ? `area:${effectiveAreaId}` : "" }))} />
    </div> : null}
  </> : null;

  const detailField = <label className="quick-add-field" htmlFor="quick-add-detail"><span className="field-label">{draft.value.mode === "goal" ? (actionGroupType(draft.value) === "category" ? t("Opis") : t("Rezultat")) : libraryGuidance?.detailLabel ?? t("Opis")}{resourceEntry ? <small className="optional-label"> {t("opcjonalnie")}</small> : null}</span><textarea ref={detailRef} id="quick-add-detail" rows={3} required={detailRequired} aria-describedby={error ? "quick-add-error" : undefined} aria-invalid={Boolean(error) && detailRequired && !draft.value.detail.trim() || undefined} placeholder={libraryGuidance?.detailPlaceholder ?? t("Dodaj szczegóły, jeśli są potrzebne")} value={draft.value.detail} disabled={saving || Boolean(receipt) || draft.value.attempted} onChange={(event) => updateStructuredField("detail", event.target.value)} /></label>;

  const typeControl = <button ref={typeSummaryRef} type="button" className="quick-add-change-type" disabled={saving || Boolean(receipt) || draft.value.attempted || captureConfirmed} aria-label={t("Zmień typ wpisu")} aria-expanded={typePickerOpen} aria-controls="quick-add-type-choices" onClick={() => setTypePickerOpen((current) => !current)}>{t("Zmień")}<ChevronDown /></button>;
  const kindControl = compactLibrary ? <select className="quick-add-library-kind" aria-describedby="quick-kind-help" aria-label={t("Rodzaj wpisu")} value={draft.value.libraryKind} disabled={saving || Boolean(receipt) || draft.value.attempted} onChange={(event) => changeLibraryKind(event.target.value as CreatableKnowledgeKind)}>
    {creatableKnowledgeKinds.map((kind) => <option key={kind} value={kind}>{knowledgeKindGuidance[kind].label}</option>)}
  </select> : typeControl;
  const bookFields = resourceEntry ? <BookCreationFields value={draft.value} onChange={(changes) => draft.setValue((current) => ({ ...current, ...changes }))} /> : null;
  const typeChoices = typePickerOpen ? <div className="quick-add-type-picker" id="quick-add-type-choices"><div className="quick-add-modes" role="group" aria-label={t("Co chcesz dodać?")}>{modes.map(({ id, label, icon: Icon }) => <button type="button" disabled={saving || Boolean(receipt) || draft.value.attempted} aria-label={id === "inbox" ? t("Do Skrzynki") : label} aria-pressed={draft.value.mode === id} key={id} onClick={() => { if (draft.value.mode === "inbox" && captureCloseGuard.current && !captureCloseGuard.current()) return; setMode(id); }}><span><Icon /></span><small>{label}</small></button>)}</div></div> : null;
  if (!typeChosen && !draft.restored && !draft.dirty) return <CreationDialog open={open} title={t("Dodaj")} initialFocus="none" onClose={close}><div className="quick-add"><div className="quick-add-body" data-modal-scroll-body><p className="quick-add-context-summary">{t("Miejsce zapisu:")}{" "}{contextSummary}</p>{typeChoices}{error ? <p role="alert">{error}</p> : null}</div></div></CreationDialog>;
  if (draft.value.mode === "inbox") return <CreationDialog open={open} title={t("Szybki zapis")} initialFocusSelector="textarea" closeDisabled={saving} onClose={close} headingAction={request?.knowledgeEntry ? undefined : typeControl}>
    <CaptureComposer id="quick-add-capture" draftKey="knowledge-capture" initialContent={draft.value.content} onContentChange={(content) => { if (content !== draft.value.content) draft.setValue((current) => ({ ...current, content })); }} onCleanup={draft.clear} onConfirmedChange={setCaptureConfirmed} header={typeChoices} closeGuard={captureCloseGuard} onSavingChange={(value) => { savingRef.current = value; setSaving(value); }} onSubmit={capture} onSuccess={(item) => { if (item) notifyCapture(item); onClose(); }} />
  </CreationDialog>;

  return <CreationDialog open={open} title={compactLibrary ? t("Dodaj") : titleForMode} ariaLabel={compactLibrary ? libraryTitles[draft.value.libraryKind] : undefined} className={draft.value.mode === "action" ? "quick-add-action-modal" : libraryGuidance ? "quick-add-library-modal" : undefined} backdropClassName="quick-add-backdrop" exitDurationMs={180} initialFocus={typeChosen || request?.mode ? "first" : "none"} initialFocusSelector="#quick-add-content, #quick-add-title" onClose={close} closeDisabled={saving} headingAction={kindControl} onEscape={() => { if (!typePickerOpen) return false; setTypePickerOpen(false); typeSummaryRef.current?.focus({ preventScroll: true }); return true; }}>
    <form className="quick-add" noValidate onSubmit={(event) => void submit(event)}>
      <div className="quick-add-body" data-modal-scroll-body>
        {draft.value.actionId ? <p>{t("Działanie:")}{" "}{state.actions.find((item) => item.id === draft.value.actionId)?.title ?? t("Niedostępne Działanie")}</p> : null}
        {shortNote && draft.value.sourceMaterialId ? <p>{t("Źródło:")}{" "}{state.knowledge.find((item) => item.id === draft.value.sourceMaterialId)?.title ?? draft.value.sourceMaterialTitle ?? draft.value.sourceMaterialId}</p> : null}
        {draft.value.mode === "action" || draft.value.mode === "goal" ? <CreationMaterialsContext ids={requestMaterialKnowledgeIds} disabled={saving || Boolean(receipt) || draft.value.attempted} onRemove={(id) => draft.setValue((current) => ({ ...current, materialKnowledgeIds: current.materialKnowledgeIds?.filter((candidate) => candidate !== id) }))} /> : null}
        {typeChoices}
        <fieldset className="creation-fields" disabled={saving || Boolean(receipt) || draft.value.attempted}><div className="quick-add-mode-panel">
          {!libraryGuidance ? <div className="quick-add-mode-heading"><span>{modeCopy.label}</span><small>{modeCopy.detail}</small></div> : null}
          {draft.value.mode === "library" && !compactLibrary ? <KnowledgeKindPicker value={draft.value.libraryKind} disabled={saving || Boolean(receipt) || draft.value.attempted} name="quick-add-library-kind" onChange={changeLibraryKind} /> : null}
          {compactLibrary && libraryGuidance ? <details className="knowledge-note-more">
            <summary>{t("Jak wybrać rodzaj?")}</summary>
            <p id="quick-kind-help">{libraryGuidance.example}</p>
            {creatableKnowledgeKinds.filter(kind => kind !== draft.value.libraryKind).map((kind) => <p key={kind}>{knowledgeKindGuidance[kind].example}</p>)}
            <p>{t("Masz wątpliwości? Zapisz w Skrzynce. Rezultat powstaje przy ukończeniu. Poszukiwanie to dawny rodzaj wpisu.")}</p>
          </details> : null}
          <FormTransition stateKey={`${draft.value.mode}:${draft.value.libraryKind}`} className="quick-add-form-fields">
          {shortNote ? <KnowledgeNoteFields idPrefix="quick-add" describedBy={compactLibrary ? "quick-kind-help" : undefined} content={draft.value.detail} onContentChange={(value) => updateStructuredField("detail", value)} title={draft.value.title} onTitleChange={(value) => updateStructuredField("title", value)} context={libraryContext} contextInDetails={compactLibrary} detailsLabel={t("Szczegóły")} disabled={saving || Boolean(receipt) || draft.value.attempted}>
            {libraryRelations}
            <KnowledgeSourceField id="quick-add-source-book" value={draft.value.sourceMaterialId} label={draft.value.sourceMaterialTitle} onChange={(sourceMaterialId) => draft.setValue((current) => ({ ...current, sourceMaterialId, sourceMaterialTitle: undefined }))} />
          </KnowledgeNoteFields> : <div className="quick-add-structured-fields">
            <label className="quick-add-field" htmlFor="quick-add-title"><span className="field-label">{libraryGuidance?.titleLabel ?? modeCopy.label}</span><input ref={titleRef} id="quick-add-title" required aria-label={libraryGuidance?.titleLabel ?? modeCopy.label} aria-describedby={error ? "quick-add-error" : compactLibrary ? "quick-kind-help" : undefined} aria-invalid={Boolean(error) && !draft.value.title.trim() || undefined} placeholder={resourceEntry ? t("Np. Dokumentacja PostgreSQL") : libraryGuidance?.titlePlaceholder ?? modeCopy.placeholder.split("\n")[0]} value={draft.value.title} disabled={saving || Boolean(receipt) || draft.value.attempted} onChange={(event) => updateTitleField(event.target.value)} /></label>
            {resourceEntry ? <label className="quick-add-field" htmlFor="quick-add-library-url"><span className="field-label">Link <span className="optional-label">{t("opcjonalnie")}</span></span><input id="quick-add-library-url" type="url" placeholder="https://…" value={draft.value.sourceUrl} onChange={(event) => draft.setValue((current) => ({ ...current, sourceUrl: event.target.value }))} /></label> : null}
            {detailField}
          </div>}
          {resourceEntry ? <KnowledgeSuggestions url={draft.value.sourceUrl} target={knowledgeTarget} onUse={knowledgeTarget ? async (item) => {
            if (savingRef.current || receipt || !draft.flush()) return;
            const target = { ...knowledgeTarget };
            savingRef.current = true; setSaving(true);
            try { await linkKnowledge(item.id, target, "material"); const result = { id: item.id, url: `/knowledge/${item.id}`, message: t("Materiał powiązany.") }; completion.remember(result); await settleReceipt(result); }
            finally { savingRef.current = false; setSaving(false); }
          } : undefined} /> : null}
          {draft.value.mode === "goal" ? <><ActionGroupTypePicker value={actionGroupType(draft.value)} disabled={saving || Boolean(receipt)} onChange={(groupType) => draft.setValue((current) => ({ ...current, groupType }))} /><GoalCreationOptions value={draft.value} onChange={draft.setValue} /></> : null}
          {bookFields}
          {draft.value.mode === "project" ? <><ProjectPresetPicker layout={draft.value.projectLayout} onLayout={projectLayout => draft.setValue(current => ({ ...current, projectLayout }))} projectTypeId={draft.value.projectTypeId} value={draft.value.projectPreset ?? "standard"} categories={state.projectCategories ?? []} categoryIds={draft.value.projectCategoryIds ?? []} onChange={(projectPreset, projectTypeId) => draft.setValue((current) => ({ ...current, projectTypeId, projectPreset, projectPresetManuallyChosen: true }))} disabled={saving || Boolean(receipt) || draft.value.attempted} /><ProjectCategoryPicker value={draft.value.projectCategoryIds ?? []} onChange={(projectCategoryIds) => draft.setValue((current) => ({ ...current, projectCategoryIds, projectPreset: current.projectPresetManuallyChosen ? current.projectPreset : categoryPresetSuggestion(state.projectCategories ?? [], projectCategoryIds).preset }))} /></> : null}
          {libraryGuidance ? !compactLibrary && !shortNote && libraryContext ? <p className="knowledge-note-context">{libraryContext}</p> : null
            : (!["action", "routine", "goal"].includes(draft.value.mode) || draft.value.context || normalizedContext.unavailable) ? <p className={`quick-add-context-summary${normalizedContext.unavailable ? " is-invalid" : ""}`}><strong>{t("Miejsce zapisu:")}</strong> {normalizedContext.unavailable ? t("{0} — wybierz inne lub odłącz", normalizedContext.unavailable.label) : contextSummary}</p> : null}
          {normalizedContext.unavailable ? <Button type="button" variant="ghost" disabled={saving || Boolean(receipt) || draft.value.attempted} onClick={() => { setError(""); draft.setValue((current) => ({ ...current, context: "", goalIds: [], contexts: { ...current.contexts, [current.mode]: "" } })); }}>{t("Odłącz niedostępne powiązanie")}</Button> : null}
          {scheduleSummary && (draft.value.mode !== "action" || draft.value.pinnedToToday || scheduleChoice === "custom") ? <p className="quick-add-context-summary"><strong>{t("Termin:")}</strong> {scheduleSummary}</p> : null}
          {draft.value.mode === "action" ? <ActionCreationFields {...{ draft, saving, currentDate, tomorrowDate, scheduledFor, scheduleChoice, setScheduleChoiceOverride, contextExpanded, setContextExpanded, activeAreas, activeGoals }} /> : null}
          {draft.value.mode === "goal" ? <div className="quick-add-project-field"><label className="field-label" htmlFor="quick-add-context-secondary">{t("Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="quick-add-context-secondary" disabled={saving || Boolean(receipt) || draft.value.attempted} value={effectiveAreaId ? `area:${effectiveAreaId}` : ""} onChange={(event) => draft.setValue((current) => ({ ...current, context: event.target.value }))}><option value="">{t("Bez Projektu")}</option>{activeAreas.map((area) => <option key={area.id} value={`area:${area.id}`}>{area.name}</option>)}</select></div> : null}
          {draft.value.mode === "routine" ? <RoutineCreationFields today={currentDate} preview={routinePreview} timezone={state.workspaceTimezone} value={draft.value} onChange={draft.setValue} contextOptions={contextOptions} /> : null}
          {libraryGuidance && !shortNote ? <details className="quick-add-library-details" open={compactLibrary ? libraryDetailsOpen : undefined} onToggle={compactLibrary ? (event) => setLibraryDetailsOpen(event.currentTarget.open) : undefined}>
            <summary><span>{t("Szczegóły")}{compactLibrary && libraryContext ? <small className="knowledge-note-context">{libraryContext}</small> : null}</span></summary>
            <div className="quick-add-library-fields">
              {libraryRelations}
            </div>
          </details> : null}
          {draft.value.actionId ? <label className="field-label">{t("Rola wobec Działania")}<select value={draft.value.actionMeaning ?? "reference"} onChange={(event) => draft.setValue((current) => ({ ...current, actionMeaning: event.target.value as QuickAddDraft["actionMeaning"] }))}><option value="material">{t("Materiał")}</option><option value="reference">{t("Powiązanie")}</option>{draft.value.libraryKind === "decision" ? <option value="decision">{t("Decyzja")}</option> : null}</select></label> : null}
          {draft.value.mode === "action" ? <p className="quick-add-action-hint">{t("Wystarczy nazwa. Resztę możesz dodać później.")}</p> : null}
          </FormTransition>
        </div>
        </fieldset>{!libraryGuidance ? <div className="quick-add-hint" aria-label={t("Dostępne komendy")}><span>{t("Możesz też zacząć od")}</span>{modes.map(({ id, command }) => <button type="button" disabled={saving || Boolean(receipt) || draft.value.attempted} key={command} onClick={() => setMode(id)}><kbd>{command}</kbd></button>)}</div> : null}
        {librarySession?.choices.filter((choice) => choice.key !== draft.storageKey).map((choice) => <Button key={choice.key} className="quick-add-resume" variant="ghost" disabled={saving} onClick={() => { if (draft.flush()) librarySession.resume(choice); }}>
          <span>{t("Wznów szkic:")}{" "}{knowledgeKindGuidance[choice.kind].label}</span>{choice.preview ? <small>{choice.preview}</small> : null}
        </Button>)}
        <div className="quick-add-draft"><DraftStatus compact status={draft.status} restored={draft.restored} context={libraryGuidance ? undefined : contextSummary} errorMessage={draft.errorMessage} onRetry={() => void draft.retry()} onCopy={() => void navigator.clipboard?.writeText(draft.value.mode === "inbox" ? draft.value.content : [draft.value.title, draft.value.detail, draft.value.sourceUrl].filter(Boolean).join("\n"))} />{draft.dirty ? <Button type="button" variant="ghost" disabled={saving || Boolean(receipt) || draft.value.attempted} onClick={() => { if (draft.clear()) { setScheduleChoiceOverride(undefined); setContextExpanded(false); } }}>{t("Odrzuć szkic")}</Button> : null}</div>
        <DraftRecovery alternatives={draft.alternatives} recover={draft.recover} disabled={saving || Boolean(receipt) || draft.value.attempted} />
        {draft.value.attempted && !saving && !receipt ? <p>{t("Nie potwierdzono zapisu. Pola zachowują wysłaną treść; ponów tę samą próbę.")}</p> : null}
        {error ? <p id="quick-add-error" className="auth-message error" role="alert">{error}</p> : null}
      </div>
        <div className="quick-add-footer">{receipt && !receipt.pendingOccurrences ? <><Button type="button" onClick={() => navigate(receipt.url)}>{t("Otwórz wynik")}</Button><Button type="button" onClick={() => { if (completion.finish(() => draft.clear({ ...initialDraft, knowledgeIdempotencyKey: crypto.randomUUID() }))) { notifySuccess(receipt.message, { label: t("Otwórz"), onClick: () => navigate(receipt.url) }); onClose(); } }}>{t("Usuń zapisany szkic")}</Button></> : null}<Button type="submit" variant="primary" loading={saving} disabled={Boolean(receipt && !receipt.pendingOccurrences) || (shortNote ? !draft.value.detail.trim() : !draft.value.title.trim())}>{!libraryGuidance ? <Plus /> : null}{receipt?.pendingOccurrences ? t("Ponów przygotowanie wystąpień") : resourceEntry && draft.value.isBook ? t("Dodaj książkę") : libraryGuidance?.saveLabel ?? modeCopy.submit}</Button></div>
    </form>
  </CreationDialog>;
}
