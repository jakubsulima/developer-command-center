import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useStore } from "../app/useStore";
import { createLocalWorkspaceRepository, pageLocalActions, pageLocalKnowledge, pageLocalWeeklyActivity } from "../data/localWorkspaceRepository";
import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { pageByCursor, type Page, type PageCursor, type WorkspacePageCollection, type WorkspacePageItem, type WorkspacePageQuery, type WeeklyActivityKind } from "../data/workspaceRepository";
import type { ActionListFilter } from "../domain/actionsList";
import type { AppState, InboxStatus, KnowledgeKind } from "../domain/types";
import type { ReadingStatus } from "../domain/types";
import type { KnowledgeVisibilityFilter } from "../domain/knowledgeFilters";

const defaultPageSize: Record<WorkspacePageCollection, number> = {
  inbox: 50,
  knowledge: 50,
  "goal-progress": 25,
  "completed-actions": 50,
  "archived-actions": 30,
  "weekly-activity": 25,
  actions: 30,
  reviews: 20
};

export interface WorkspacePageOptions { inboxStatus?: InboxStatus; goalId?: string; actionFilter?: ActionListFilter; resourceFormat?: "book"; readingStatus?: ReadingStatus; revisitOnOrBefore?: string; knowledgeKind?: KnowledgeKind; knowledgeGrouped?: boolean; searchText?: string; projectId?: string; knowledgeGoalId?: string; knowledgeVisibility?: KnowledgeVisibilityFilter; activityKind?: WeeklyActivityKind; periodStart?: string; periodEndExclusive?: string; periodTimeZone?: string; activityProjectId?: string; activityGoalId?: string }

const localKnowledgeRevisions = new WeakMap<AppState, string>();
const localWeeklyActivityRevisions = new WeakMap<AppState, string>();

function localKnowledgeRevision(state: AppState) {
  const cached = localKnowledgeRevisions.get(state);
  if (cached) return cached;
  const revision = JSON.stringify([
    state.knowledge,
    state.knowledgeLinks,
    state.actions.map((item) => [item.id, item.goalId, item.areaId]),
    state.areas.map((item) => [item.id, item.name, item.visibility]),
    state.goals.map((item) => [item.id, item.areaId]),
    state.recurringActionTemplates.map((item) => [item.id, item.goalId, item.areaId])
  ]);
  localKnowledgeRevisions.set(state, revision);
  return revision;
}

function localWeeklyActivityRevision(state: AppState) {
  const cached = localWeeklyActivityRevisions.get(state);
  if (cached) return cached;
  const revision = JSON.stringify([
    state.actions.map((item) => [item.id, item.status, item.trashedAt, item.completedAt, item.scheduledFor, item.goalId, item.areaId]),
    state.progressEntries.map((item) => [item.id, item.createdAt, item.goalId, item.content]),
    state.knowledge.map((item) => [item.id, item.createdAt, item.archivedAt, item.trashedAt]),
    state.areas.map((item) => [item.id, item.visibility]),
    state.goals.map((item) => [item.id, item.visibility, item.areaId]),
    state.knowledgeLinks
  ]);
  localWeeklyActivityRevisions.set(state, revision);
  return revision;
}

export function workspacePageQueryKey(collection: WorkspacePageCollection, mode: string, workspaceId: string | undefined, options: WorkspacePageOptions = {}, pageSize = defaultPageSize[collection]) {
  return ["workspace-page", collection, mode, workspaceId, options.goalId, options.actionFilter?.view, options.actionFilter?.projectId, options.actionFilter?.goalId, options.actionFilter?.today, options.resourceFormat, options.readingStatus, options.revisitOnOrBefore, options.knowledgeKind, options.searchText, options.projectId, options.knowledgeGoalId, options.knowledgeVisibility, options.activityKind, options.periodStart, options.periodEndExclusive, options.periodTimeZone, options.activityProjectId, options.activityGoalId, options.inboxStatus, options.actionFilter?.schedule, ...(options.actionFilter?.priority ? [options.actionFilter.priority] : []), ...(options.knowledgeGrouped ? ["grouped"] : []), ...(pageSize === defaultPageSize[collection] ? [] : [pageSize])] as const;
}

export function useWorkspaceInfinitePage<T extends WorkspacePageItem>(collection: WorkspacePageCollection, pageSize = defaultPageSize[collection], options: WorkspacePageOptions = {}, enabled = true) {
  const { mode, state, loading } = useStore();
  const localRepository = useMemo(() => createLocalWorkspaceRepository(), []);
  const localRevision = mode !== "demo" ? undefined : collection === "knowledge"
    ? localKnowledgeRevision(state)
    : collection === "actions" ? JSON.stringify(state.actions.filter((action) => action.priority === "high").map((action) => action.id))
      : collection === "inbox" ? JSON.stringify(state.inbox) : collection === "weekly-activity" ? localWeeklyActivityRevision(state) : undefined;
  return useInfiniteQuery({
    queryKey: localRevision === undefined
      ? workspacePageQueryKey(collection, mode, state.workspaceId, options, pageSize)
      : [...workspacePageQueryKey(collection, mode, state.workspaceId, options, pageSize), localRevision],
    enabled: enabled && !loading && (collection !== "weekly-activity" || Boolean(options.activityKind && options.periodStart && options.periodEndExclusive && options.periodTimeZone)),
    initialPageParam: undefined as PageCursor | undefined,
    queryFn: async ({ pageParam }): Promise<Page<WorkspacePageItem>> => {
      const query: WorkspacePageQuery = { workspaceId: state.workspaceId ?? "demo", collection, pageSize, inboxStatus: options.inboxStatus, goalId: options.goalId, actionFilter: options.actionFilter, resourceFormat: options.resourceFormat, readingStatus: options.readingStatus,
        revisitOnOrBefore: options.revisitOnOrBefore, knowledgeKind: options.knowledgeKind, knowledgeGrouped: options.knowledgeGrouped, searchText: options.searchText, projectId: options.projectId, knowledgeGoalId: options.knowledgeGoalId, knowledgeVisibility: options.knowledgeVisibility, activityKind: options.activityKind, periodStart: options.periodStart, periodEndExclusive: options.periodEndExclusive, periodTimeZone: options.periodTimeZone, activityProjectId: options.activityProjectId, activityGoalId: options.activityGoalId, cursor: pageParam };
      if (mode === "demo" && collection === "inbox") {
        const items = state.inbox.filter((item) => !options.inboxStatus || item.status === options.inboxStatus);
        return { ...pageByCursor(items, pageSize, pageParam, (item) => item.createdAt, "desc"), totalCount: items.length };
      }
      if (mode === "demo" && (collection === "actions" || collection === "archived-actions")) return pageLocalActions(state, query);
      if (mode === "demo" && collection === "weekly-activity") {
        return pageLocalWeeklyActivity(state, query);
      }
      if (mode === "demo" && collection === "knowledge") {
        return pageLocalKnowledge(state, query);
      }
      const repository = mode === "demo" ? localRepository : createSupabaseWorkspaceRepository();
      return repository.loadPage(query);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    select: (data) => ({
      ...data,
      items: data.pages.flatMap((page) => page.items as T[]),
      totalCount: data.pages[0]?.totalCount,
      kindCounts: data.pages[0]?.kindCounts,
      knowledgeGrouped: data.pages[0]?.knowledgeGrouped,
      duplicateResultIds: data.pages.flatMap((page) => page.duplicateResultIds ?? [])
    })
  });
}

export function mergePagedItems<T extends { id: string }>(localItems: T[], pagedItems: T[]) {
  const merged = new Map<string, T>();
  for (const item of [...pagedItems, ...localItems]) merged.set(item.id, item);
  return [...merged.values()];
}

export function pageItemsFromState(collection: WorkspacePageCollection, state: AppState): WorkspacePageItem[] {
  if (collection === "inbox") return state.inbox;
  if (collection === "knowledge") return state.knowledge;
  if (collection === "goal-progress") return state.progressEntries;
  if (collection === "completed-actions") return state.actions.filter((action) => action.status === "completed");
  if (collection === "weekly-activity") return [];
  return state.reviews;
}
