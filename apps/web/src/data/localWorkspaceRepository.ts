import { language, t } from "../i18n/language";
import { executeDomainCommand, type DomainCommand } from "../domain/commands";
import { normalizeDemoWorkspace } from "./demo";
import { routeForEntity } from "../domain/routes";
import type { AppState } from "../domain/types";
import { deriveWeeklyReview, isOpenAction } from "../domain/weeklyReview";
import { isActiveAction, isHistoricalWorkspaceAction, isVisibleWorkspaceKnowledge, isVisibleWorkspaceProgress, withinDateRange, zonedStartOfDay } from "../domain/activity";
import { createDemoAIGoalReview } from "../domain/demoAIGoalReview";
import { createDemoAIInboxTriageProposal } from "../domain/demoAIInboxTriage";
import type { AIInboxTriageFeedbackRating, AIInboxTriageProposal } from "../domain/aiInboxTriage";
import { actionContextVisibility } from "../domain/actionArchive";
import { actionListFilterFromState, isActionVisibleInList, actionListSortDirection, actionListSortValue, matchesActionListFilter } from "../domain/actionsList";
import { emptyState } from "./empty";
import { knowledgeSearchText, knowledgeSortValue, createKnowledgeFilter, duplicateKnowledgeResultTitles, knowledgeResultTitleKey } from "../domain/knowledgeFilters";
import { filterableKnowledgeKinds, knowledgeSectionSize } from "../domain/knowledge-kinds";
import { decodeAIReviewSettings, type AIReviewSettings } from "../domain/aiReviewSettings";
import type { AIGoalReview, AIGoalReviewFreshness } from "../domain/aiGoalReview";
import { pageByCursor, type SearchResult, type WeeklyActivityDetail, type WorkspaceCore, type WorkspacePageItem, type WorkspacePageQuery, type WorkspaceRepository as CoreWorkspaceRepository } from "./workspaceRepository";

const DATABASE_NAME = "developer-command-center";
const STORE_NAME = "workspace";
const STATE_KEY = "active";
const FALLBACK_KEY = "command-center-local-workspace-v2";
const POLISH_GOAL_REVIEW_KEY = "command-center-ai-goal-review-v1";
const ENGLISH_GOAL_REVIEW_KEY = "command-center-ai-goal-review-en-v1";
const GOAL_REVIEW_KEY = language === "en" ? ENGLISH_GOAL_REVIEW_KEY : POLISH_GOAL_REVIEW_KEY;
const SCHEMA_VERSION = 6;

interface StoredWorkspace {
  version: number;
  savedAt: string;
  state: AppState;
}

interface StoredDemoGoalReview {
  review: AIGoalReview;
  sourceSignature: string;
  cacheExpiresAt: string;
}

function demoGoalReviewSourceSignature(state: AppState) {
  return JSON.stringify({
    goals: state.goals.filter((goal) => goal.status === "active" && goal.visibility === "active"),
    criteria: state.goalCriteria,
    actions: state.actions.filter((action) => action.goalId),
    progress: state.progressEntries.slice(0, 250)
  });
}

export interface WorkspaceRepository extends CoreWorkspaceRepository {
  load(): Promise<AppState | null>;
  save(state: AppState): Promise<void>;
  execute(command: DomainCommand): Promise<AppState>;
  export(): Promise<{ format: string; version: number; exportedAt: string; state: AppState }>;
  clear(): Promise<void>;
}

interface LocalRepositoryOptions {
  indexedDb: IDBFactory | undefined;
  storage: Storage;
}

function envelope(state: AppState): StoredWorkspace {
  return { version: SCHEMA_VERSION, savedAt: new Date().toISOString(), state: structuredClone(state) };
}

function toWorkspaceCore(state: AppState): WorkspaceCore {
  const weekly = deriveWeeklyReview(state);
  const openActions = state.actions.filter((action) => isOpenAction(action) && isActiveAction(action) && actionContextVisibility(state, action) !== "trashed");
  const visibleActions = openActions.filter((action) => isActionVisibleInList(state, action));
  return {
    workspaceId: state.workspaceId,
    workspaceTimezone: state.workspaceTimezone,
    aiReviewSettings: decodeAIReviewSettings(state.aiReviewSettings),
    areas: structuredClone(state.areas),
    projectTypes: structuredClone(state.projectTypes ?? []),
    projectCategories: structuredClone(state.projectCategories ?? []),
    goalTemplates: structuredClone(state.goalTemplates),
    goals: structuredClone(state.goals),
    goalCriteria: structuredClone(state.goalCriteria),
    actions: structuredClone(openActions),
    legacyProjects: structuredClone(state.projects),
    recurringActionTemplates: structuredClone(state.recurringActionTemplates),
    knowledgeLinks: structuredClone(state.knowledgeLinks),
    counts: {
      inbox: state.inbox.filter((item) => item.status === "unprocessed").length,
      knowledge: state.knowledge.filter((item) => !item.archivedAt && !item.trashedAt).length,
      openActions: visibleActions.length,
      start: visibleActions.filter((action) => action.pinnedToToday).length
    },
    weeklySummary: {
      periodStart: weekly.startDate,
      periodEnd: weekly.endDate,
      completedActions: weekly.completedActions,
      focusMinutes: weekly.focusMinutes,
      knowledgeAdded: weekly.knowledgeAdded,
      progressUpdates: weekly.progressUpdates,
      recentReviews: structuredClone(state.reviews.slice(0, 4))
    }
  };
}

function pageItems(state: AppState, collection: WorkspacePageQuery["collection"], goalId?: string): WorkspacePageItem[] {
  if (collection === "inbox") return state.inbox;
  if (collection === "goal-progress") return state.progressEntries.filter((entry) => !goalId || entry.goalId === goalId);
  if (collection === "completed-actions") return state.actions.filter((action) => action.status === "completed" && !action.trashedAt && actionContextVisibility(state, action) !== "trashed");
  return state.reviews;
}

function pageSortValue(item: WorkspacePageItem, collection: WorkspacePageQuery["collection"]) {
  if (collection === "weekly-activity") return (item as WeeklyActivityDetail).occurredAt;
  if (collection === "completed-actions") return (item as AppState["actions"][number]).completedAt ?? (item as AppState["actions"][number]).updatedAt ?? "";
  if (collection === "reviews") return (item as AppState["reviews"][number]).completedAt;
  if (collection === "goal-progress") return (item as AppState["progressEntries"][number]).createdAt;
  return (item as AppState["inbox"][number] | AppState["knowledge"][number]).createdAt ?? (item as AppState["knowledge"][number]).updatedAt ?? "";
}

export function pageLocalActions(state: AppState, query: WorkspacePageQuery) {
  if (query.collection === "archived-actions") {
    const archived = state.actions.filter((action) => action.archivedAt && !action.trashedAt && actionContextVisibility(state, action) !== "trashed");
    return pageByCursor(archived, query.pageSize, query.cursor, (action) => action.archivedAt!, "desc");
  }
  const filter = actionListFilterFromState(state, query.actionFilter ?? { view: "open" });
  const actions = state.actions.filter((action) => matchesActionListFilter(state, action, filter));
  return pageByCursor(actions, query.pageSize, query.cursor, (action) => actionListSortValue(action, filter), actionListSortDirection(filter.view));
}

export function pageLocalKnowledge(state: AppState, query: WorkspacePageQuery) {
  const grouped = query.knowledgeGrouped;
  const filter = createKnowledgeFilter(state, {
    resourceFormat: grouped ? undefined : query.resourceFormat,
    readingStatus: grouped ? undefined : query.readingStatus,
    revisitOnOrBefore: grouped ? undefined : query.revisitOnOrBefore,
    searchText: grouped ? undefined : query.searchText,
    projectId: query.projectId,
    goalId: query.knowledgeGoalId,
    visibility: grouped ? "active" : query.knowledgeVisibility
  });
  const candidates = state.knowledge.filter((item) => (grouped || !query.knowledgeItemId || item.id === query.knowledgeItemId) && filter(item));
  const kindCounts: Record<string, number> = {};
  for (const item of candidates) kindCounts[item.type] = (kindCounts[item.type] ?? 0) + 1;
  const filtered = !grouped && query.knowledgeKind ? candidates.filter((item) => item.type === query.knowledgeKind) : candidates;
  const search = knowledgeSearchText(query.searchText?.trim() ?? "");
  const page = grouped ? {
    items: filterableKnowledgeKinds.flatMap((kind) => pageByCursor(
      filtered.filter((item) => item.type === kind), knowledgeSectionSize, undefined, (item) => item.createdAt ?? "", "desc"
    ).items)
  } : pageByCursor(filtered, query.pageSize, query.cursor, (item) =>
    knowledgeSortValue(item, search, query.revisitOnOrBefore), query.revisitOnOrBefore ? "asc" : "desc");
  const duplicateTitles = duplicateKnowledgeResultTitles(filtered);
  const duplicateResultIds = page.items
    .filter((item) => item.type === "artifact" && duplicateTitles.has(knowledgeResultTitleKey(item.title)))
    .map((item) => item.id);
  return { ...page, totalCount: filtered.length, kindCounts, duplicateResultIds };
}

function localWeeklyActivityItems(state: AppState, query: WorkspacePageQuery): WeeklyActivityDetail[] {
  const { activityKind, periodStart, periodEndExclusive, periodTimeZone } = query;
  if (!activityKind || !periodStart || !periodEndExclusive || !periodTimeZone) return [];
  const start = zonedStartOfDay(periodStart, periodTimeZone);
  const end = zonedStartOfDay(periodEndExclusive, periodTimeZone);
  const items: WeeklyActivityDetail[] = [];
  if (activityKind === "actions") {
    for (const action of state.actions) {
      const goal = action.goalId ? state.goals.find((candidate) => candidate.id === action.goalId) : undefined;
      const projectId = action.areaId ?? goal?.areaId;
      if (action.status !== "completed" || !isHistoricalWorkspaceAction(state, action) || !withinDateRange(action.completedAt, start, end)) continue;
      if (query.activityGoalId && action.goalId !== query.activityGoalId) continue;
      if (query.activityProjectId && projectId !== query.activityProjectId) continue;
      items.push({ id: action.id, kind: activityKind, title: action.title, detail: action.detail, occurredAt: action.completedAt!, goalId: action.goalId, projectId });
    }
  } else if (activityKind === "knowledge") {
    for (const knowledge of state.knowledge) {
      const link = state.knowledgeLinks.find((candidate) => candidate.knowledgeItemId === knowledge.id);
      const goalId = link?.goalId;
      const goal = goalId ? state.goals.find((candidate) => candidate.id === goalId) : undefined;
      const projectId = knowledge.projectId ?? goal?.areaId;
      if (!isVisibleWorkspaceKnowledge(state, knowledge) || !withinDateRange(knowledge.createdAt, start, end)) continue;
      if (query.activityGoalId && goalId !== query.activityGoalId) continue;
      if (query.activityProjectId && projectId !== query.activityProjectId) continue;
      items.push({ id: knowledge.id, kind: activityKind, title: knowledge.title, detail: knowledge.detail, occurredAt: knowledge.createdAt!, goalId, projectId });
    }
  } else {
    for (const entry of state.progressEntries) {
      const goal = state.goals.find((candidate) => candidate.id === entry.goalId);
      if (!isVisibleWorkspaceProgress(state, entry) || !withinDateRange(entry.createdAt, start, end)) continue;
      if (query.activityGoalId && entry.goalId !== query.activityGoalId) continue;
      if (query.activityProjectId && goal?.areaId !== query.activityProjectId) continue;
      items.push({ id: entry.id, kind: activityKind, title: goal?.title ?? t("Aktualizacja postępu"), detail: entry.content, occurredAt: entry.createdAt, goalId: entry.goalId, projectId: goal?.areaId });
    }
  }
  return items;
}

export function pageLocalWeeklyActivity(state: AppState, query: WorkspacePageQuery) {
  const items = localWeeklyActivityItems(state, query);
  return { ...pageByCursor(items, query.pageSize, query.cursor, (item) => item.occurredAt), totalCount: items.length };
}

function openDatabase(factory: IDBFactory) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, SCHEMA_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexed_db_open_failed"));
  });
}

async function readIndexedDb(factory: IDBFactory) {
  const database = await openDatabase(factory);
  return new Promise<StoredWorkspace | null>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(STATE_KEY);
    request.onsuccess = () => resolve((request.result as StoredWorkspace | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("indexed_db_read_failed"));
    transaction.oncomplete = () => database.close();
  });
}

async function writeIndexedDb(factory: IDBFactory, value: StoredWorkspace | null) {
  const database = await openDatabase(factory);
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    if (value) store.put(value, STATE_KEY);
    else store.delete(STATE_KEY);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("indexed_db_write_failed")); };
  });
}

export function createLocalWorkspaceRepository(options: LocalRepositoryOptions = {
  indexedDb: globalThis.indexedDB,
  storage: globalThis.localStorage
}): WorkspaceRepository {
  const { indexedDb, storage } = options;
  const inboxTriageProposals = new Map<string, AIInboxTriageProposal>();

  const readStoredGoalReview = (): StoredDemoGoalReview | undefined => {
    try {
      const value = JSON.parse(storage.getItem(GOAL_REVIEW_KEY) ?? "null") as StoredDemoGoalReview | null;
      return value?.review && typeof value.sourceSignature === "string" && typeof value.cacheExpiresAt === "string" ? value : undefined;
    } catch { return undefined; }
  };

  const readLatestDemoGoalReview = async () => {
    const state = await load() ?? structuredClone(emptyState);
    const settings = decodeAIReviewSettings(state.aiReviewSettings);
    const stored = readStoredGoalReview();
    const checkedAt = new Date().toISOString();
    if (!stored) return { review: null, freshness: "none" as const, checkedAt };
    let freshness: AIGoalReviewFreshness;
    if (stored.review.windowDays !== settings.windowDays) freshness = "configuration_changed";
    else if (stored.sourceSignature !== demoGoalReviewSourceSignature(state)) freshness = "source_changed";
    else {
      const expiry = Math.min(Date.parse(stored.cacheExpiresAt), Date.parse(stored.review.generatedAt) + settings.cacheHours * 3_600_000);
      freshness = Number.isFinite(expiry) && Date.parse(checkedAt) < expiry ? "current" : "expired";
    }
    return { review: { ...structuredClone(stored.review), cached: true, stale: freshness !== "current" }, freshness, checkedAt };
  };

  const load = async () => {
    const stored = indexedDb
      ? await readIndexedDb(indexedDb)
      : JSON.parse(storage.getItem(FALLBACK_KEY) ?? "null") as StoredWorkspace | null;
    if (!stored?.state) return null;
    const migrated = normalizeDemoWorkspace(structuredClone(stored.state));
    return { ...migrated, aiReviewSettings: decodeAIReviewSettings(migrated.aiReviewSettings) };
  };

  const save = async (state: AppState) => {
    const stored = envelope(state);
    if (indexedDb) await writeIndexedDb(indexedDb, stored);
    else storage.setItem(FALLBACK_KEY, JSON.stringify(stored));
  };

  return {
    load,
    save,
    async execute(command: DomainCommand) {
      const current = await load() ?? structuredClone(emptyState);
      const next = executeDomainCommand(current, command);
      await save(next);
      return next;
    },
    async export() {
      return {
        format: "developer-command-center/export",
        version: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        state: await load() ?? structuredClone(emptyState)
      };
    },
    async clear() {
      if (indexedDb) await writeIndexedDb(indexedDb, null);
      else storage.removeItem(FALLBACK_KEY);
      storage.removeItem(POLISH_GOAL_REVIEW_KEY);
      storage.removeItem(ENGLISH_GOAL_REVIEW_KEY);
    },
    async loadCore() {
      return toWorkspaceCore(await load() ?? structuredClone(emptyState));
    },
    async saveAIReviewSettings(_workspaceId: string, settings: AIReviewSettings) {
      const validated = decodeAIReviewSettings(settings);
      const current = await load() ?? structuredClone(emptyState);
      await save({ ...current, aiReviewSettings: validated });
      return validated;
    },
    async loadPage(query: WorkspacePageQuery) {
      const state = await load() ?? structuredClone(emptyState);
      if (query.collection === "archived-actions" && query.workspaceId !== (state.workspaceId ?? "demo")) return { items: [] };
      if (query.collection === "weekly-activity") {
        return pageLocalWeeklyActivity(state, query);
      }
      if (query.collection === "knowledge") {
        return pageLocalKnowledge(state, query);
      }
      if (query.collection === "actions" || query.collection === "archived-actions") return pageLocalActions(state, query);
      const items = pageItems(state, query.collection, query.goalId);
      if (query.collection === "inbox") {
        const filtered = (items as AppState["inbox"]).filter((item) => !query.inboxStatus || item.status === query.inboxStatus);
        return { ...pageByCursor(filtered, query.pageSize, query.cursor, (item) => item.createdAt, "desc"), totalCount: filtered.length };
      }
      return pageByCursor(items, query.pageSize, query.cursor, (item) => pageSortValue(item, query.collection));
    },
    async loadAction(id, workspaceId) {
      const state = await load();
      if (!state || (workspaceId && workspaceId !== (state.workspaceId ?? "demo"))) return undefined;
      const action = state.actions.find((item) => item.id === id);
      return action && !action.trashedAt && actionContextVisibility(state, action) !== "trashed" ? action : undefined;
    },
    async loadKnowledgeItem(id: string) {
      return (await load())?.knowledge.find((item) => item.id === id);
    },
    async loadKnowledgeItems(ids: string[]) {
      const wanted = new Set(ids);
      return (await load())?.knowledge.filter((item) => wanted.has(item.id)) ?? [];
    },
    async loadLegacyFocusSession(id: string) {
      return (await load())?.focusSessions.find((session) => session.id === id);
    },
    async search(query: string, limit = 20): Promise<SearchResult[]> {
      const normalized = query.trim().toLocaleLowerCase();
      if (normalized.length < 2) return [];
      const state = await load() ?? structuredClone(emptyState);
      const knowledgeMatches = state.knowledge.filter((item) => `${item.title} ${item.detail} ${item.resourceAuthor ?? ""}`.toLocaleLowerCase().includes(normalized));
      const matchingKnowledgeIds = new Set(knowledgeMatches.map((item) => item.id));
      const matchingKnowledgeSources = new Set(knowledgeMatches.map((item) => item.sourceInboxItemId));
      const inboxMatches = state.inbox.filter((item) => item.content.toLocaleLowerCase().includes(normalized)
        && (item.status !== "resolved" || (!matchingKnowledgeSources.has(item.id)
          && !item.resolvedToIds?.some((id) => matchingKnowledgeIds.has(id)))));
      const results: SearchResult[] = [
        ...state.goals.filter((item) => `${item.title} ${item.outcome}`.toLocaleLowerCase().includes(normalized)).map((item) => ({ id: item.id, type: "goal" as const, title: item.title, detail: item.outcome, route: `/goals/${item.id}` })),
        ...state.actions.filter((item) => isActionVisibleInList(state, item) && `${item.title} ${item.detail}`.toLocaleLowerCase().includes(normalized)).map((item) => ({ id: item.id, type: "action" as const, title: item.title, detail: item.detail, route: `/actions/${item.id}` })),
        ...knowledgeMatches.map((item) => ({ id: item.id, type: "knowledge" as const, title: item.title, detail: item.detail, route: `/knowledge/${item.id}` })),
        ...state.areas.filter((item) => item.visibility === "active" && `${item.name} ${item.description ?? ""}`.toLocaleLowerCase().includes(normalized)).map((item) => ({ id: item.id, type: "project" as const, title: item.name, detail: item.description, route: `/projects/${item.id}` })),
        ...inboxMatches.map((item) => ({ id: item.id, type: "inbox" as const, title: item.content, route: routeForEntity({ type: "inbox", id: item.id, status: item.status }) }))
      ];
      return results.slice(0, Math.min(20, Math.max(1, limit)));
    },
    async exportWorkspace() {
      return this.export();
    },
    async getLatestGoalReview() {
      return readLatestDemoGoalReview();
    },
    async requestGoalReview(_workspaceId, forceRefresh = false) {
      const current = await load() ?? structuredClone(emptyState);
      if (!forceRefresh) {
        const latest = await readLatestDemoGoalReview();
        if (latest.review && latest.freshness === "current") return { ...latest.review, cached: true };
      }
      const settings = decodeAIReviewSettings(current.aiReviewSettings);
      const review = createDemoAIGoalReview(current);
      storage.setItem(GOAL_REVIEW_KEY, JSON.stringify({
        review,
        sourceSignature: demoGoalReviewSourceSignature(current),
        cacheExpiresAt: new Date(Date.parse(review.generatedAt) + settings.cacheHours * 3_600_000).toISOString()
      } satisfies StoredDemoGoalReview));
      return structuredClone(review);
    },
    async submitGoalReviewFeedback() {
      // Demo zachowuje kontrakt bez wysyłania i trwałego śledzenia oceny.
    },
    async getLatestInboxTriageProposal(_workspaceId, inboxItemId) {
      return inboxTriageProposals.get(inboxItemId);
    },
    async requestInboxTriageProposal(_workspaceId, inboxItemId, forceRefresh = false) {
      const state = await load() ?? structuredClone(emptyState);
      const item = state.inbox.find((candidate) => candidate.id === inboxItemId);
      if (!item || item.status !== "unprocessed") throw new Error("INBOX_ITEM_NOT_AVAILABLE");
      const cached = !forceRefresh ? inboxTriageProposals.get(inboxItemId) : undefined;
      if (cached) return { ...structuredClone(cached), cached: true };
      const proposal = createDemoAIInboxTriageProposal(state, item);
      inboxTriageProposals.set(inboxItemId, proposal);
      return structuredClone(proposal);
    },
    async submitInboxTriageFeedback(_workspaceId, proposalId, rating: AIInboxTriageFeedbackRating) {
      void rating;
      if (![...inboxTriageProposals.values()].some((proposal) => proposal.proposalId === proposalId)) throw new Error("PROPOSAL_NOT_FOUND");
    }
  };
}
