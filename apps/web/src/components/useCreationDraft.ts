import { t } from "../i18n/language";
import { useCallback, useMemo } from "react";
import { useStore } from "../app/useStore";
import { normalizeQuickAddMode } from "../domain/quickAdd";
import { categoryPresetSuggestion } from "../domain/projectPresets";
import { draftStorageKey, legacyDraftStorageKey, readDraftEnvelope, usePersistentDraft } from "../hooks/usePersistentDraft";
import { useAuth } from "../auth/useAuth";
import { emptyDraft, forkCreationDraft, isQuickAddDraft, migrateQuickAddDraft, type QuickAddDraft, type QuickAddRequest } from "./creationDraft";
import { creatableKnowledgeKinds, type CreatableKnowledgeKind } from "../domain/knowledge-kinds";

export function creationScope(request?: QuickAddRequest) {
  const mode = normalizeQuickAddMode(request?.mode ?? "action");
  const context = request?.actionId ? `action-${request.actionId}` : request?.sourceMaterialId ? `book-${request.sourceMaterialId}` : request?.materialKnowledgeIds?.length ? `materials-${[...request.materialKnowledgeIds].sort().join(",")}-${request.areaId ?? "global"}` : request?.goalId ? `goal-${request.goalId}` : request?.areaId ? `project-${request.areaId}` : request?.draftKey === "start" ? "start" : "global";
  return `creation:${context}:${mode}`;
}

function creationDraftSources(request: QuickAddRequest, mode: QuickAddDraft["mode"]) {
  return [
    { kind: request.draftKey ? `quick-add:${request.draftKey}` : "global-quick-add", targetId: "new" },
    ...(!request.draftKey ? [{ kind: "global-quick-add" }] : []),
    ...(request.goalId && mode === "action" ? [{ kind: "goal-action", targetId: request.goalId }, { kind: `quick-add:goal-${request.goalId}`, targetId: "new" }] : []),
    ...(request.draftKey === "start" ? [{ kind: "start-action", targetId: "new" }] : []),
    ...(mode === "routine" ? [{ kind: "routine-new", targetId: "new" }] : []),
    ...(mode === "library" ? request.sourceMaterialId ? [{ kind: "book-knowledge-note", targetId: request.sourceMaterialId }] : request.areaId ? [{ kind: "project-knowledge-note", targetId: request.areaId }] : [{ kind: "knowledge-create", targetId: "global" }] : [])
  ];
}

export type LibraryDraftChoice = { key: string; kind: CreatableKnowledgeKind; preview: string; savedAt: string };

export function readLibraryDraftChoices(userId: string, workspaceId: string, request: QuickAddRequest) {
  const scope = creationScope(request);
  const sources = [{ kind: scope, targetId: "new" }, ...creationDraftSources(request, "library")];
  const defaults = new Map<string, CreatableKnowledgeKind>(sources.flatMap(({ kind, targetId }) => [
    [draftStorageKey(userId, workspaceId, kind, targetId), "note"],
    [legacyDraftStorageKey(userId, workspaceId, kind), "note"]
  ] as const));
  for (const kind of creatableKnowledgeKinds) {
    const oldScope = `${scope}:${kind}`;
    defaults.set(draftStorageKey(userId, workspaceId, oldScope, "new"), kind);
    defaults.set(legacyDraftStorageKey(userId, workspaceId, oldScope), kind);
  }
  const entryPrefix = `${draftStorageKey(userId, workspaceId, scope)}:entry-`;
  const choices: LibraryDraftChoice[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      const libraryKind = defaults.get(key) ?? defaults.get(key.split(":recovery:")[0]!);
      if (!libraryKind && !key.startsWith(entryPrefix)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const stored = readDraftEnvelope(raw, isQuickAddDraft, (value) => migrateQuickAddDraft(value, { ...emptyDraft, mode: "library", libraryKind: libraryKind ?? "note" }));
        const draft = stored?.value;
        if (!draft || draft.mode !== "library") continue;
        const preview = [draft.title, draft.detail, draft.sourceUrl, draft.resourceAuthor, draft.content].find((value) => value?.trim())?.trim().replace(/\s+/g, " ").slice(0, 100) ?? "";
        choices.push({ key, kind: draft.libraryKind, preview, savedAt: typeof stored.savedAt === "string" ? stored.savedAt : "" });
      } catch { /* Leave unreadable drafts in storage. */ }
    }
  } catch { /* Local storage can be unavailable. */ }
  return choices.sort((left, right) => right.savedAt.localeCompare(left.savedAt));
}

export function useCreationDraft(request?: QuickAddRequest, librarySession?: { id: string; current?: LibraryDraftChoice }) {
  const { state } = useStore();
  const { user, mode: authMode } = useAuth();
  const currentDate = new Intl.DateTimeFormat("en-CA", { timeZone: state.workspaceTimezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const signature = JSON.stringify(request ?? {});
  const initial = useMemo<QuickAddDraft>(() => {
    const input = JSON.parse(signature) as QuickAddRequest;
    const projectCategoryIds = input.projectCategoryIds ?? [];
    const mode = normalizeQuickAddMode(input.mode ?? "action");
    const inheritedGoalId = input.knowledgeEntry && mode === "library" && input.areaId ? input.goalId : undefined;
    const areaContext = input.areaId ? `area:${input.areaId}` : "";
    return {
      ...emptyDraft,
      title: input.suggestedTitle ?? "",
      content: input.suggestedTitle ?? "",
      mode,
      context: input.goalId && !inheritedGoalId ? `goal:${input.goalId}` : areaContext,
      goalIds: inheritedGoalId ? [inheritedGoalId] : [],
      knowledgeIdempotencyKey: crypto.randomUUID(),
      scheduledFor: input.scheduledFor ?? "",
      pinnedToToday: input.pinnedToToday ?? false,
      routineStartsOn: currentDate,
      routineWeekdays: [new Date(`${currentDate}T12:00:00Z`).getUTCDay()],
      projectCategoryIds,
      projectPreset: input.projectPreset ?? categoryPresetSuggestion(state.projectCategories ?? [], projectCategoryIds).preset,
      projectTypeId: input.projectTypeId,
      projectPresetManuallyChosen: !!input.projectPreset,
      libraryKind: input.libraryKind ?? "note",
      isBook: input.isBook ?? false,
      readingStatus: input.readingStatus ?? "to_read",
      sourceMaterialId: input.sourceMaterialId,
      sourceMaterialTitle: input.sourceMaterialTitle,
      actionId: input.actionId,
      actionMeaning: input.actionId ? "material" : undefined,
      materialKnowledgeIds: input.materialKnowledgeIds,
      groupType: input.groupType ?? (input.goalKind ? "task" : "category"),
      goalKind: input.goalKind ?? "custom"
    };
  }, [currentDate, signature, state.projectCategories]);
  const scope = creationScope(request);
  const mode = normalizeQuickAddMode(request?.mode ?? "action");
  const migrateFrom = librarySession ? [] : creationDraftSources(request ?? {}, mode);
  const migrate = useCallback((value: unknown) => migrateQuickAddDraft(value, initial), [initial]);
  const redirect = useCallback((value: QuickAddDraft) => {
    if (normalizeQuickAddMode(value.mode) === mode || value.attempted || value.receipt) return undefined;
    const workspaceId = state.workspaceId ?? (authMode === "demo" ? "demo-workspace" : undefined);
    if (!user?.id || !workspaceId) return undefined;
    return draftStorageKey(user.id, workspaceId, creationScope({ ...JSON.parse(signature) as QuickAddRequest, mode: value.mode }), "new");
  }, [authMode, mode, signature, state.workspaceId, user?.id]);
  const draft = usePersistentDraft(scope, initial, 250, { targetId: librarySession ? `entry-${librarySession.id}` : "new", existingStorageKey: librarySession?.current?.key, includeLegacyKey: !librarySession, validate: isQuickAddDraft, migrate, redirect, migrateFrom });
  const fork = (nextRequest: QuickAddRequest, value: QuickAddDraft, expected?: string) => {
    const workspaceId = state.workspaceId ?? (authMode === "demo" ? "demo-workspace" : undefined);
    if (!user?.id || !workspaceId) return { error: t("Nie ma aktywnej przestrzeni szkicu.") };
    const key = draftStorageKey(user.id, workspaceId, creationScope(nextRequest), "new");
    try {
      const raw = localStorage.getItem(key);
      const existing = raw ? JSON.parse(raw).value as QuickAddDraft : undefined;
      if (existing?.receipt || localStorage.getItem(`${key}:receipt`)) return { error: t("Ten typ ma potwierdzony zapis. Najpierw otwórz go i usuń zapisany szkic.") };
      const candidate = forkCreationDraft(value, existing);
      if (existing && (existing.attempted || JSON.stringify(existing) !== expected && JSON.stringify(existing) !== JSON.stringify(candidate))) {
        const recovery = forkCreationDraft(value);
        localStorage.setItem(`${key}:recovery:${crypto.randomUUID()}`, JSON.stringify({ version: 2, savedAt: new Date().toISOString(), value: recovery }));
        return { conflict: true, value: JSON.stringify(existing) };
      }
      localStorage.setItem(key, JSON.stringify({ version: 2, savedAt: new Date().toISOString(), value: candidate }));
      return { value: JSON.stringify(candidate) };
    } catch { return { error: t("Nie udało się zachować obu szkiców. Skopiuj treść albo ponów zapis szkicu przed zmianą typu.") }; }
  };
  return { ...draft, initial, scope, currentDate, fork };
}
