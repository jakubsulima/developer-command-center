import { loadProjectFields, loadProjectTypes } from "./projectTypes";
import { language, t } from "../i18n/language";
import type { FocusSessionRecord, GoalAction, InboxItem, KnowledgeItem } from "../domain/types";
import { normalizeReadingFields } from "../domain/readingProgress";
import { isFilterableKnowledgeKind } from "../domain/knowledge-kinds";
import type { EntityRoute } from "../domain/routes";
import { isProjectPreset, normalizeProjectPreset } from "../domain/projectPresets";
import { getSupabase } from "../lib/supabase";
import type { Page, PageCursor, SearchResult, WorkspaceCore, WorkspaceExport, WorkspacePageItem, WorkspacePageQuery, WorkspaceRepository } from "./workspaceRepository";
import { AIGoalReviewError, decodeAIGoalReview, type AIGoalReviewFeedbackRating, type AIGoalReviewFreshness } from "../domain/aiGoalReview";
import { AIInboxTriageError, decodeAIInboxTriageProposal, type AIInboxTriageFeedbackRating } from "../domain/aiInboxTriage";
import { decodeAIReviewSettings } from "../domain/aiReviewSettings";
import { withActionPriority } from "../domain/actionPriority";

function objectPayload(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(t("{0}: nieprawidłowy JSON", label));
  return value as Record<string, unknown>;
}

function arrayPayload<T>(value: unknown, label: string): T[] {
  if (!Array.isArray(value)) throw new Error(t("{0}: oczekiwano tablicy", label));
  return value as T[];
}

function stringPayload(value: unknown, label: string) {
  if (typeof value !== "string") throw new Error(t("{0}: oczekiwano tekstu", label));
  return value;
}

function optionalStringPayload(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

async function withActionReviewDates(actions: GoalAction[]): Promise<GoalAction[]> {
  const ids = actions.filter((action) => action.status === "blocked").map((action) => action.id);
  if (!ids.length) return actions;
  const { data, error } = await getSupabase().from("actions").select("id,review_on").in("id", ids);
  if (error) {
    if (error.code === "42703") return actions;
    throw new Error(`ActionReviewDates: ${error.message}`);
  }
  const dates = new Map((data ?? []).map((row) => [row.id, row.review_on]));
  return actions.map((action) => ({ ...action, reviewOn: dates.get(action.id) ?? action.reviewOn ?? undefined }));
}

export function decodeWeeklySummary(value: unknown, label = "WorkspaceCore.weeklySummary") {
  const weeklySummary = objectPayload(value, label);
  const count = (key: string) => {
    const value = weeklySummary[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error(t("{0}.{1}: nieprawidłowy licznik", label, key));
    return value;
  };
  return {
    periodStart: optionalStringPayload(weeklySummary.periodStart),
    periodEnd: optionalStringPayload(weeklySummary.periodEnd),
    completedActions: count("completedActions"),
    focusMinutes: count("focusMinutes"),
    knowledgeAdded: count("knowledgeAdded"),
    progressUpdates: count("progressUpdates")
  };
}

export function decodeWorkspaceCore(payload: unknown): WorkspaceCore {
  const root = objectPayload(payload, "WorkspaceCore");
  const counts = objectPayload(root.counts, "WorkspaceCore.counts");
  const weeklySummaryPayload = objectPayload(root.weeklySummary, "WorkspaceCore.weeklySummary");
  const weeklySummary = decodeWeeklySummary(weeklySummaryPayload);
  return {
    workspaceId: typeof root.workspaceId === "string" ? root.workspaceId : undefined,
    workspaceTimezone: stringPayload(root.workspaceTimezone, "WorkspaceCore.workspaceTimezone"),
    aiReviewSettings: decodeAIReviewSettings(root.aiReviewSettings),
    areas: arrayPayload(root.areas, "WorkspaceCore.areas"),
    projectCategories: arrayPayload(root.projectCategories ?? [], "WorkspaceCore.projectCategories"),
    goalTemplates: arrayPayload(root.goalTemplates, "WorkspaceCore.goalTemplates"),
    goals: arrayPayload(root.goals, "WorkspaceCore.goals"),
    goalCriteria: arrayPayload(root.goalCriteria, "WorkspaceCore.goalCriteria"),
    actions: arrayPayload<GoalAction>(root.actions, "WorkspaceCore.actions").map(withActionPriority),
    legacyProjects: arrayPayload(root.legacyProjects ?? root.projects, "WorkspaceCore.legacyProjects"),
    recurringActionTemplates: arrayPayload(root.recurringActionTemplates, "WorkspaceCore.recurringActionTemplates"),
    knowledgeLinks: arrayPayload(root.knowledgeLinks, "WorkspaceCore.knowledgeLinks"),
    counts: {
      inbox: Number(counts.inbox ?? 0),
      knowledge: Number(counts.knowledge ?? 0),
      openActions: Number(counts.openActions ?? 0),
      start: Number(counts.start ?? 0)
    },
    weeklySummary: {
      ...weeklySummary,
      recentReviews: arrayPayload(weeklySummaryPayload.recentReviews, "WorkspaceCore.weeklySummary.recentReviews")
    }
  };
}

function decodePage<T>(payload: unknown, label: string): Page<T> {
  const root = objectPayload(payload, label);
  const cursor = root.nextCursor;
  return {
    items: arrayPayload<T>(root.items, `${label}.items`),
    totalCount: typeof root.totalCount === "number" && Number.isFinite(root.totalCount) ? root.totalCount : undefined,
    nextCursor: cursor && typeof cursor === "object" ? {
      sortValue: stringPayload((cursor as Record<string, unknown>).sortValue, `${label}.nextCursor.sortValue`),
      id: stringPayload((cursor as Record<string, unknown>).id, `${label}.nextCursor.id`)
    } : undefined
  };
}

function decodeLatestGoalReview(payload: unknown) {
  const root = objectPayload(payload, "AIGoalReviewLatest");
  const freshness = root.freshness;
  if (!(["none", "current", "source_changed", "expired", "configuration_changed", "unknown"] as unknown[]).includes(freshness)) {
    throw new AIGoalReviewError("INVALID_MODEL_OUTPUT", t("Nieprawidłowy status aktualności Przeglądu AI."));
  }
  if (typeof root.checkedAt !== "string") throw new AIGoalReviewError("INVALID_MODEL_OUTPUT", t("Brak czasu sprawdzenia Przeglądu AI."));
  const review = root.review === null ? null : decodeAIGoalReview(root.review);
  if ((freshness === "none") !== (review === null)) throw new AIGoalReviewError("INVALID_MODEL_OUTPUT", t("Status Przeglądu AI nie pasuje do wyniku."));
  return { review: review ? { ...review, stale: freshness !== "current" } : null, freshness: freshness as AIGoalReviewFreshness, checkedAt: root.checkedAt };
}

function cursorParams(cursor?: PageCursor) {
  return { cursor_sort_value: cursor?.sortValue ?? null, cursor_id: cursor?.id ?? null };
}

const pageRpc: Record<WorkspacePageQuery["collection"], string> = {
  inbox: "get_inbox_page",
  knowledge: "get_knowledge_page",
  "goal-progress": "get_goal_progress_page",
  "completed-actions": "get_completed_actions_page",
  "archived-actions": "get_archived_actions_page",
  actions: "get_actions_page",
  reviews: "get_reviews_page",
  "weekly-activity": "get_weekly_activity_page"
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: string | undefined) => !value || uuidPattern.test(value);

export async function loadSupabaseInboxItem(workspaceId: string, id: string) {
  if (!isUuid(id)) return null;
  const { data, error } = await getSupabase().rpc("get_inbox_filtered_page", {
    target_workspace_id: workspaceId, target_item_id: id, page_size: 1
  });
  if (error) throw new Error(t("Nie udało się otworzyć zapisu."));
  return decodePage<InboxItem>(data, "InboxItem").items[0] ?? null;
}

export async function loadSupabaseInboxResult(workspaceId: string, source: InboxItem): Promise<Exclude<EntityRoute, { type: "inbox" }> | null> {
  const client = getSupabase();
  // Triage into a new entry historically wrote its destination to the activity event.
  const [created, reused] = await Promise.all([
    client.from("activity_events").select("entity_ids,occurred_at").eq("workspace_id", workspaceId)
      .eq("command_name", "triage_inbox_intent").eq("summary_diff->>inboxItemId", source.id)
      .order("occurred_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle(),
    client.from("activity_events").select("entity_ids,occurred_at").eq("workspace_id", workspaceId)
      .eq("command_name", "triage_existing_knowledge").contains("entity_ids", [source.id])
      .order("occurred_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle()
  ]);
  if (created.error || reused.error) throw new Error(t("Nie udało się wczytać wyniku ze Skrzynki."));
  const useReused = reused.data && (!created.data || new Date(reused.data.occurred_at) >= new Date(created.data.occurred_at));
  const id = (useReused ? reused.data?.entity_ids[1] : created.data?.entity_ids[0]) ?? source.resolvedToIds?.at(-1);
  if (!id || !isUuid(id)) return null;
  const [knowledge, action, goal] = await Promise.all([
    client.from("entities").select("type").eq("workspace_id", workspaceId).eq("id", id).maybeSingle(),
    client.from("actions").select("id").eq("workspace_id", workspaceId).eq("id", id).maybeSingle(),
    client.from("goals").select("id").eq("workspace_id", workspaceId).eq("id", id).is("trashed_at", null).maybeSingle()
  ]);
  if (knowledge.error || action.error || goal.error) throw new Error(t("Nie udało się wczytać wyniku ze Skrzynki."));
  if (knowledge.data && isFilterableKnowledgeKind(knowledge.data.type)) return { type: "knowledge", id };
  if (action.data) {
    const { data, error } = await client.rpc("get_action_item", { target_action_id: id });
    if (error) throw new Error(t("Nie udało się wczytać wyniku ze Skrzynki."));
    if (data) return { type: "action", id };
  }
  if (goal.data) return { type: "goal", id };
  return null;
}

export function createSupabaseWorkspaceRepository(): WorkspaceRepository {
  return {
    async loadCore(userId) {
      const { data, error } = await getSupabase().rpc("get_workspace_core", { target_user_id: userId });
      if (error) throw new Error(`WorkspaceCore: ${error.message}`);
      const core = decodeWorkspaceCore(data);
      if (!core.workspaceId) return core;
      const [types, projectFields, categoryFields] = await Promise.all([
        loadProjectTypes(core.workspaceId),
        loadProjectFields(core.workspaceId),
        getSupabase().from("project_categories").select("id,default_preset").eq("workspace_id", core.workspaceId)
      ]);
      if (projectFields.error && projectFields.error.code !== "42703") throw new Error(`ProjectPresets: ${projectFields.error.message}`);
      if (categoryFields.error && categoryFields.error.code !== "42703") throw new Error(`CategoryPresets: ${categoryFields.error.message}`);
      const projectPresetById = new Map((projectFields.data ?? []).map((row) => [row.id, row]));
      const categoryPresetById = new Map((categoryFields.data ?? []).map((row) => [row.id, isProjectPreset(row.default_preset) ? row.default_preset : undefined]));
      core.projectTypes = types;
      core.layoutUnavailable = projectFields.layoutUnavailable;
      core.areas = core.areas.map((area) => ({ ...area, preset: normalizeProjectPreset(projectPresetById.get(area.id)?.preset), layout: projectPresetById.get(area.id)?.project_layout ?? undefined, projectTypeId: projectPresetById.get(area.id)?.project_type_id ?? undefined }));
      core.projectCategories = (core.projectCategories ?? []).map((category) => ({ ...category, defaultPreset: categoryPresetById.get(category.id) }));
      const settingsResult = await getSupabase().from("workspaces")
        .select("ai_review_window_days,ai_review_cache_hours")
        .eq("id", core.workspaceId)
        .single();
      if (settingsResult.error) {
        if (settingsResult.error.code === "42703") core.aiReviewSettings = decodeAIReviewSettings(undefined);
        else throw new Error(`WorkspaceSettings: ${settingsResult.error.message}`);
      } else {
        if (!settingsResult.data) throw new Error(t("WorkspaceSettings: brak dostępnego Workspace."));
        core.aiReviewSettings = decodeAIReviewSettings(settingsResult.data);
      }
      core.actions = await withActionReviewDates(core.actions);
      try {
        const weekly = await getSupabase().rpc("get_workspace_weekly_summary", { target_workspace_id: core.workspaceId });
        if (!weekly.error && weekly.data && typeof weekly.data === "object" && !Array.isArray(weekly.data) && Object.hasOwn(weekly.data, "completedActions")) {
          core.weeklySummary = { ...core.weeklySummary, ...decodeWeeklySummary(weekly.data, "WorkspaceWeeklySummary") };
        }
      } catch {
        // Additive compatibility: older deployments keep the core aggregate.
      }
      return core;
    },
    async saveAIReviewSettings(workspaceId, settings) {
      const validated = decodeAIReviewSettings(settings);
      const { data, error } = await getSupabase().from("workspaces")
        .update({ ai_review_window_days: validated.windowDays, ai_review_cache_hours: validated.cacheHours })
        .eq("id", workspaceId)
        .select("ai_review_window_days,ai_review_cache_hours")
        .single();
      if (error || !data) throw new Error(`WorkspaceSettings: ${error?.message ?? t("brak dostępnego Workspace")}`);
      return decodeAIReviewSettings(data);
    },
    async loadPage(query) {
      if (query.collection === "actions" && (!isUuid(query.actionFilter?.projectId) || !isUuid(query.actionFilter?.goalId))) {
        return { items: [], nextCursor: undefined } as Page<WorkspacePageItem>;
      }
      if (query.collection === "knowledge" && !isUuid(query.knowledgeItemId)) return { items: [], totalCount: 0 };
      const groupedKnowledge = query.collection === "knowledge" && query.knowledgeGrouped;
      const knowledgeVisibility = groupedKnowledge ? "active" : query.knowledgeVisibility;
      const sections = groupedKnowledge && !query.cursor ? await getSupabase().rpc("get_knowledge_sections", {
        target_workspace_id: query.workspaceId,
        target_project_id: query.projectId ?? null,
        target_goal_id: query.knowledgeGoalId ?? null
      }) : undefined;
      const sectionResult = sections?.error?.code === "PGRST202" ? undefined : sections;
      const { data, error } = sectionResult ?? await getSupabase().rpc(query.collection === "inbox" && query.inboxStatus ? "get_inbox_filtered_page" : query.collection === "actions" && query.actionFilter?.priority ? "get_high_priority_actions_page" : query.collection === "actions" && query.actionFilter?.schedule ? "get_actions_filtered_page" : query.collection === "actions" && query.actionFilter?.view === "waiting" ? "get_waiting_actions_page" : pageRpc[query.collection], {
        target_workspace_id: query.workspaceId,
        ...(query.collection === "inbox" && query.inboxStatus ? { target_status: query.inboxStatus } : {}),
        ...(query.collection === "actions" && query.actionFilter?.schedule ? { target_schedule: query.actionFilter.schedule } : {}),
        ...(query.collection === "goal-progress" ? { target_goal_id: query.goalId ?? null } : {}),
        ...(query.collection === "actions" ? {
          target_view: query.actionFilter?.view ?? "open",
          target_project_id: query.actionFilter?.projectId ?? null,
          target_goal_id: query.actionFilter?.goalId ?? null,
          target_today: query.actionFilter?.today ?? null
        } : {}),
        ...(query.collection === "weekly-activity" ? {
          target_activity_kind: query.activityKind,
          period_start: query.periodStart,
          period_end_exclusive: query.periodEndExclusive,
          period_timezone: query.periodTimeZone,
          target_project_id: query.activityProjectId ?? null,
          target_goal_id: query.activityGoalId ?? null
        } : {}),
        ...(query.collection === "knowledge" && query.knowledgeItemId ? { target_item_id: query.knowledgeItemId } : {}),
        ...(query.collection === "knowledge" && (query.revisitOnOrBefore || query.resourceFormat || query.readingStatus || query.knowledgeKind || query.searchText?.trim() || query.projectId || query.knowledgeGoalId || knowledgeVisibility) ? {
          target_resource_format: query.resourceFormat ?? null,
          target_reading_status: query.readingStatus ?? null,
          ...(query.revisitOnOrBefore ? { target_revisit_on: query.revisitOnOrBefore } : {}),
          target_knowledge_kind: query.knowledgeKind ?? null,
          target_search_text: query.searchText ?? null,
          target_project_id: query.projectId ?? null,
          target_goal_id: query.knowledgeGoalId ?? null,
          target_visibility: knowledgeVisibility ?? null
        } : {}),
        page_size: query.pageSize,
        ...cursorParams(query.cursor)
      });
      if (error?.code === "PGRST202" && query.collection === "knowledge") throw new Error(t("Filtry Wiedzy wymagają aktualizacji bazy danych. Zastosuj migrację knowledge_filtered_page."));
      if (error) throw new Error(`WorkspacePage: ${error.message}`);
      const page = decodePage<WorkspacePageItem>(data, `WorkspacePage.${query.collection}`);
      if (groupedKnowledge) page.knowledgeGrouped = Boolean(sectionResult);
      if (query.collection === "actions") return { ...page, items: await withActionReviewDates((page.items as GoalAction[]).map(withActionPriority)) };
      if (query.collection === "completed-actions" || query.collection === "archived-actions") return { ...page, items: (page.items as GoalAction[]).map(withActionPriority) };
      if (query.collection === "knowledge" && data && typeof data === "object" && "duplicateResultIds" in data && Array.isArray(data.duplicateResultIds)) {
        const counts = "kindCounts" in data ? data.kindCounts : undefined;
        const kindCounts = counts && typeof counts === "object"
          ? Object.fromEntries(Object.entries(counts).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isSafeInteger(entry[1]) && entry[1] >= 0))
          : undefined;
        return { ...page, kindCounts, duplicateResultIds: data.duplicateResultIds.filter((id: unknown): id is string => typeof id === "string") };
      }
      return page;
    },
    async loadKnowledgeItem(id): Promise<KnowledgeItem | undefined> {
      if (!isUuid(id)) return undefined;
      const { data, error } = await getSupabase().rpc("get_knowledge_item", { target_item_id: id });
      if (error) throw new Error(`KnowledgeItem: ${error.message}`);
      return data == null ? undefined : normalizeReadingFields(data as KnowledgeItem);
    },
    async loadKnowledgeItems(ids): Promise<KnowledgeItem[]> {
      if (!ids.length) return [];
      const { data, error } = await getSupabase().rpc("get_knowledge_items", { target_item_ids: ids });
      if (error) throw new Error(`KnowledgeItems: ${error.message}`);
      return arrayPayload<KnowledgeItem>(data, "KnowledgeItems").map(normalizeReadingFields);
    },
    async loadAction(id, workspaceId): Promise<GoalAction | undefined> {
      const client = getSupabase();
      if (workspaceId) {
        const { data: match, error: scopeError } = await client.from("actions").select("id")
          .eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
        if (scopeError) throw new Error(`ActionItem: ${scopeError.message}`);
        if (!match) return undefined;
      }
      const { data, error } = await client.rpc("get_action_item", { target_action_id: id });
      if (error) throw new Error(`ActionItem: ${error.message}`);
      if (!data) return undefined;
      return (await withActionReviewDates([withActionPriority(data as GoalAction)]))[0];
    },
    async loadLegacyFocusSession(id): Promise<FocusSessionRecord | undefined> {
      const { data, error } = await getSupabase().rpc("get_legacy_focus_session", { target_session_id: id });
      if (error) throw new Error(`LegacyFocusSession: ${error.message}`);
      return (data ?? undefined) as FocusSessionRecord | undefined;
    },
    async search(query, limit = 20): Promise<SearchResult[]> {
      if (query.trim().length < 2) return [];
      const { data, error } = await getSupabase().rpc("search_workspace", { search_query: query.trim(), result_limit: Math.min(limit, 20) });
      if (error) throw new Error(`WorkspaceSearch: ${error.message}`);
      return arrayPayload<SearchResult>(data, "WorkspaceSearch");
    },
    async exportWorkspace(workspaceId): Promise<WorkspaceExport> {
      const { exportWorkspaceRemote } = await import("./supabaseRepository");
      return exportWorkspaceRemote(workspaceId) as Promise<WorkspaceExport>;
    },
    async getLatestGoalReview(workspaceId) {
      const { data, error } = await getSupabase().functions.invoke("ai-goal-review", { body: { workspaceId, operation: "latest", ...(language === "en" ? { language } : {}) } });
      if (error) {
        const context = (error as { context?: Response }).context;
        let code = "WORKSPACE_NOT_AVAILABLE";
        let message = t("Nie udało się sprawdzić aktualności Przeglądu AI.");
        if (context) try {
          const payload = await context.clone().json() as { error?: { code?: string; message?: string } };
          code = payload.error?.code ?? code;
          if (language === "pl") message = payload.error?.message ?? message;
        } catch { /* zachowaj stabilny błąd odczytu */ }
        throw new AIGoalReviewError(code, message);
      }
      return decodeLatestGoalReview(data);
    },
    async requestGoalReview(workspaceId, forceRefresh = false) {
      const { data, error } = await getSupabase().functions.invoke("ai-goal-review", { body: { workspaceId, forceRefresh, ...(language === "en" ? { language } : {}) } });
      if (error) {
        const context = (error as { context?: Response }).context;
        let code = "PROVIDER_REJECTED";
        let message = t("Nie udało się wygenerować Przeglądu AI.");
        if (context) {
          try {
            const payload = await context.clone().json() as { error?: { code?: string; message?: string } };
            code = payload.error?.code ?? code;
            if (language === "pl") message = payload.error?.message ?? message;
          } catch { /* zachowaj stabilny błąd */ }
        }
        throw new AIGoalReviewError(code, message);
      }
      return decodeAIGoalReview(data);
    },
    async submitGoalReviewFeedback(workspaceId, reviewId, recommendationId, rating: AIGoalReviewFeedbackRating) {
      const { error } = await getSupabase().rpc("set_ai_goal_review_feedback", { target_workspace_id: workspaceId, target_review_id: reviewId, target_recommendation_id: recommendationId, target_rating: rating });
      if (error) throw new AIGoalReviewError("WORKSPACE_NOT_AVAILABLE", t("Nie udało się zapisać oceny."));
    },
    async getLatestInboxTriageProposal(workspaceId, inboxItemId) {
      const { data, error } = await getSupabase().from("ai_inbox_triage_proposals")
        .select("id,inbox_item_id,provider,model,proposal_json,created_at")
        .eq("workspace_id", workspaceId).eq("inbox_item_id", inboxItemId).eq("language", language).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) {
        if (error.code === "42P01" || /ai_inbox_triage_proposals.*does not exist/i.test(error.message)) return undefined;
        throw new AIInboxTriageError("WORKSPACE_NOT_AVAILABLE", t("Nie udało się pobrać propozycji AI."));
      }
      if (!data) return undefined;
      return decodeAIInboxTriageProposal({ proposalId: data.id, inboxItemId: data.inbox_item_id, status: "ready", cached: true, generatedAt: data.created_at, provider: data.provider, model: data.model, proposal: data.proposal_json });
    },
    async requestInboxTriageProposal(workspaceId, inboxItemId, forceRefresh = false) {
      const { data, error } = await getSupabase().functions.invoke("ai-inbox-triage", { body: { workspaceId, inboxItemId, forceRefresh, ...(language === "en" ? { language } : {}) } });
      if (error) {
        const context = (error as { context?: Response }).context;
        let code = "PROVIDER_REJECTED"; let message = t("Nie udało się przygotować propozycji AI.");
        if (context) {
          try { const payload = await context.clone().json() as { error?: { code?: string; message?: string } }; code = payload.error?.code ?? code; if (language === "pl") message = payload.error?.message ?? message; } catch { /* stabilny błąd */ }
        }
        throw new AIInboxTriageError(code, message);
      }
      return decodeAIInboxTriageProposal(data);
    },
    async submitInboxTriageFeedback(workspaceId, proposalId, rating: AIInboxTriageFeedbackRating) {
      const { error } = await getSupabase().rpc("set_ai_inbox_triage_feedback", { target_workspace_id: workspaceId, target_proposal_id: proposalId, target_rating: rating });
      if (error) throw new AIInboxTriageError("WORKSPACE_NOT_AVAILABLE", t("Nie udało się zapisać oceny propozycji."));
    }
  };
}

export async function loadKnowledgeActions(workspaceId: string, ids: string[]) {
  const actions: Pick<GoalAction, "id" | "title" | "areaId" | "goalId">[] = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await getSupabase().from("actions").select("id,title,area_id,goal_id")
      .eq("workspace_id", workspaceId).in("id", ids.slice(offset, offset + 100));
    if (error) throw error;
    for (const row of data) actions.push({ id: row.id, title: row.title, areaId: row.area_id ?? undefined, goalId: row.goal_id ?? undefined });
  }
  return actions;
}

export async function loadRecentKnowledge(workspaceId: string, ids: string[]) {
  const valid = ids.filter(id => id && isUuid(id));
  if (!valid.length) return [];
  const { data, error } = await getSupabase().from("entities").select("id,title,knowledge_items!inner(entity_id)")
    .eq("workspace_id", workspaceId).is("archived_at", null).is("trashed_at", null).in("id", valid);
  if (error) throw error;
  return data;
}
