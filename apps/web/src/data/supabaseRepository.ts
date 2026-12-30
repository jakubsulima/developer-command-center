export { saveProjectTypeRemote } from "./projectTypes";
import { loadProjectFields, loadProjectTypes } from "./projectTypes";
import { t } from "../i18n/language";
import { loadSavedActionViews } from "./savedActionViewsRepository";
import type { ActionResultInput, ActionStatus, AppState, CreateKnowledgeInput, GoalKind, InboxItem, InboxKind, KnowledgeKind, KnowledgeRelationInput, NewLearningGoalInput, NewProjectInput, LegacyProjectRecord, ProjectPreset, ProjectStatus, RecurringActionTemplate, WeeklyReviewSnapshot } from "../domain/types";
import type { NewActionInput, NewGoalInput, NewRecurringActionInput } from "../app/store-context";
import type { InboxTriageIntent } from "../domain/commands";
import { isProjectPreset, normalizeProjectPreset } from "../domain/projectPresets";
import { migrateLegacyWorkspaceState } from "../domain/goals";
import { getSupabase } from "../lib/supabase";
import { OperationResponseError } from "../lib/operationFailure";
import { emptyState } from "./empty";
import { createSupabaseWorkspaceRepository } from "./supabaseWorkspaceRepository";
import type { WorkspacePageItem } from "./workspaceRepository";
import type { ActionChanges, ActionPriority, GoalAction, SetActionVisibilityInput } from "../domain/types";

interface EntityRow { id: string; type: string; title: string; version: number; archived_at: string | null; trashed_at: string | null }
interface ProjectRow { entity_id: string; outcome: string; constraints_md: string; status: string }
interface RequirementRow { entity_id: string; project_id: string; description: string; status: string }
interface CommitmentRow { id: string; target_entity_id: string; status: string; is_primary: boolean; effort_budget_minutes: number | null }
interface WorkItemRow { entity_id: string; primary_context_entity_id: string; description: string; status: string; blocker: string | null }
interface InboxRow { reviewed_at?: string; capture_source?: string; id: string; kind: InboxKind; raw_content: string; status: InboxItem["status"]; resolved_to_ids?: string[]; created_at: string; snoozed_until?: string | null; discarded_at?: string | null }
interface SessionRow { id: string; work_item_id: string; started_at: string; ended_at: string | null; end_reason: "paused" | "work_item_completed" | "stopped" | "interrupted" | null; scratchpad: string }
interface CheckpointRow { id: string; work_item_id: string; current_state: string; next_action: string; branch: string | null; file_path: string | null; created_at: string }
interface EvidenceRow { entity_id: string; result: "supports" | "reveals_gap" | "inconclusive"; feedback: string; criterion: string; created_at: string }
interface LearningGoalRow { entity_id: string; demonstration_criterion: string; status: "draft" | "shaped" | "achieved" | "abandoned" }
interface SkillRow { entity_id: string }
interface GoalSkillRow { learning_goal_id: string; skill_id: string }
interface ProposalRow { id: string; status: "pending" | "approved" | "rejected"; created_at: string }
interface ReviewRow { completed_at: string }
interface GoalRow { group_type?: "category" | "task"; id: string; version: number; title: string; outcome: string; kind: AppState["goals"][number]["kind"]; status: AppState["goals"][number]["status"]; priority: AppState["goals"][number]["priority"]; area_id: string | null; template_id: string | null; target_date: string | null; archived_at: string | null; trashed_at: string | null; legacy_source: "project" | "learning_goal" | null; created_at: string; updated_at: string }
interface AreaRow { category_ids?: string[]; parent_project_id?: string | null; preset?: ProjectPreset | null; id: string; name: string; description: string; color: string | null; archived_at: string | null; trashed_at: string | null; created_at: string; updated_at: string }
interface GoalTemplateRow { id: string; name: string; kind: AppState["goalTemplates"][number]["kind"]; outcome_prompt: string; criterion_prompt: string | null; default_actions: Array<{ title: string; detail?: string }>; is_system: boolean; archived_at: string | null; trashed_at: string | null; created_at: string; updated_at: string }
interface GoalCriterionRow { id: string; goal_id: string; title: string; completed: boolean; legacy_source_id: string | null }
interface ActionRow { id: string; version: number; goal_id: string | null; area_id: string | null; title: string; detail: string; status: ActionStatus; priority?: ActionPriority; archived_at?: string | null; trashed_at?: string | null; review_on?: string | null; blocker: string | null; position: number; is_next: boolean; pinned_to_today: boolean; scheduled_for: string | null; completed_at: string | null; skipped_at: string | null; cancelled_at: string | null; recurring_template_id: string | null; occurrence_date: string | null; checklist: AppState["actions"][number]["checklist"]; legacy_source_id: string | null; created_at: string; updated_at: string }
interface ProgressRow { id: string; goal_id: string; action_id: string | null; knowledge_entity_id: string | null; kind: AppState["progressEntries"][number]["kind"]; content: string; legacy_source: "learning_evidence" | "checkpoint" | null; legacy_source_id: string | null; created_at: string }
interface RecurringRow { id: string; title: string; detail: string; goal_id: string | null; area_id: string | null; timezone: string; starts_on: string; recurrence_rule: RecurringActionTemplate["rule"]; missed_policy: RecurringActionTemplate["missedPolicy"]; status: RecurringActionTemplate["status"]; checklist: RecurringActionTemplate["checklist"]; last_materialized_on: string | null; skipped_occurrence_count: number; created_at: string; updated_at: string }
interface KnowledgeLinkRow { id: string; knowledge_entity_id: string; target_knowledge_entity_id: string | null; area_id: string | null; goal_id: string | null; action_id: string | null; recurring_template_id: string | null; meaning: AppState["knowledgeLinks"][number]["meaning"]; created_at: string }
interface KnowledgeContentRow { entity_id: string; detail: string; source_url: string | null; source_inbox_item_id: string | null; resource_format?: "book" | null; resource_author?: string | null; reading_status?: AppState["knowledge"][number]["readingStatus"] | null; created_at: string; updated_at: string }

function dataOrThrow<T>(result: { data: T | null; error: { message: string; code?: string } | null }, label: string): T {
  if (result.error) {
    const message = `${label}: ${t(result.error.message)}`;
    throw new OperationResponseError(message, result.error.code);
  }
  if (result.data === null) throw new Error(t("{0}: brak danych", label));
  return result.data;
}

function isMissingInboxLifecycleColumn(error: { code?: string; message: string } | null) {
  return error?.code === "42703"
    && /(?:snoozed_until|discarded_at)/i.test(error.message)
    || /column inbox_items\.(?:snoozed_until|discarded_at) does not exist/i.test(error?.message ?? "");
}

async function loadInboxRows(client: ReturnType<typeof getSupabase>) {
  const currentSchema = await client
    .from("inbox_items")
    .select("id,kind,raw_content,status,created_at,snoozed_until,discarded_at,resolved_to_ids,reviewed_at,capture_source")
    .order("created_at", { ascending: false })
    .limit(100);

  if (currentSchema.error?.code === "42703" && /reviewed_at|capture_source/.test(currentSchema.error.message)) {
    return client.from("inbox_items").select("id,kind,raw_content,status,created_at,snoozed_until,discarded_at,resolved_to_ids")
      .order("created_at", { ascending: false }).limit(100);
  }
  if (!isMissingInboxLifecycleColumn(currentSchema.error)) return currentSchema;

  // Keep Workspace readable while a deployment is briefly behind the application.
  return client
    .from("inbox_items")
    .select("id,kind,raw_content,status,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
}

function initials(title: string) {
  return title.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function projectStatus(project: ProjectRow, commitment: CommitmentRow | undefined, blocker?: string): ProjectStatus {
  if (blocker) return "Zagrożony";
  if (!commitment || commitment.status === "paused" || project.status === "draft") return "Gotowy do decyzji";
  return "W trakcie";
}

function constraintTechnology(value: string) {
  const match = value.match(/(?:stack|technologie):\s*([^\n]+)/i);
  return match?.[1]?.trim() || t("Projekt developerski");
}

async function loadSupabaseStateLegacy(userId: string): Promise<AppState> {
  const client = getSupabase();
  const membership = dataOrThrow(
    await client.from("workspace_members").select("workspace_id").eq("user_id", userId).limit(1).maybeSingle(),
    t("Nie udało się odczytać przestrzeni pracy")
  ) as { workspace_id: string } | null;
  if (!membership) throw new Error(t("Użytkownik nie ma przypisanej przestrzeni pracy."));
  const workspaceId = membership.workspace_id;
  const workspace = dataOrThrow(
    await client.from("workspaces").select("timezone").eq("id", workspaceId).single(),
    t("Nie udało się odczytać ustawień przestrzeni pracy")
  ) as { timezone: string | null };

  const [entitiesResult, projectsResult, requirementsResult, commitmentsResult, workItemsResult, inboxResult, sessionsResult, checkpointsResult, evidenceResult, goalsResult, skillsResult, goalSkillsResult, proposalsResult, reviewsResult, unifiedGoalsResult, areasResult, templatesResult, criteriaResult, actionsResult, progressResult, recurringResult, knowledgeLinksResult, knowledgeContentsResult] = await Promise.all([
    client.from("entities").select("id,type,title,version,archived_at,trashed_at"),
    client.from("projects").select("entity_id,outcome,constraints_md,status"),
    client.from("requirements").select("entity_id,project_id,description,status"),
    client.from("commitments").select("id,target_entity_id,status,is_primary,effort_budget_minutes"),
    client.from("work_items").select("entity_id,primary_context_entity_id,description,status,blocker"),
    loadInboxRows(client),
    client.from("focus_sessions").select("id,work_item_id,started_at,ended_at,end_reason,scratchpad").order("started_at", { ascending: false }).limit(200),
    client.from("context_checkpoints").select("id,work_item_id,current_state,next_action,branch,file_path,created_at").order("created_at", { ascending: false }).limit(100),
    client.from("learning_evidence").select("entity_id,result,feedback,criterion,created_at").order("created_at", { ascending: false }).limit(100),
    client.from("learning_goals").select("entity_id,demonstration_criterion,status"),
    client.from("skills").select("entity_id"),
    client.from("learning_goal_skills").select("learning_goal_id,skill_id"),
    client.from("ai_proposals").select("id,status,created_at").in("status", ["pending", "approved", "rejected"]).order("created_at", { ascending: false }).limit(1),
    client.from("reviews").select("completed_at").order("completed_at", { ascending: false }).limit(1),
    client.from("goals").select("id,version,title,outcome,group_type,kind,status,priority,area_id,template_id,target_date,archived_at,trashed_at,legacy_source,created_at,updated_at"),
    client.from("areas").select("id,name,description,parent_project_id,category_ids,color,archived_at,trashed_at,created_at,updated_at"),
    client.from("goal_templates").select("id,name,kind,outcome_prompt,criterion_prompt,default_actions,is_system,archived_at,trashed_at,created_at,updated_at"),
    client.from("goal_criteria").select("id,goal_id,title,completed,legacy_source_id").order("position"),
    client.from("actions").select().eq("workspace_id", workspaceId).order("position"),
    client.from("progress_entries").select("id,goal_id,action_id,knowledge_entity_id,kind,content,legacy_source,legacy_source_id,created_at").order("created_at", { ascending: false }).limit(500),
    client.from("recurring_action_templates").select("id,title,detail,goal_id,area_id,timezone,starts_on,recurrence_rule,missed_policy,status,checklist,last_materialized_on,skipped_occurrence_count,created_at,updated_at"),
    client.from("knowledge_links").select("id,knowledge_entity_id,target_knowledge_entity_id,area_id,goal_id,action_id,recurring_template_id,meaning,created_at"),
    client.from("knowledge_items").select("entity_id,detail,source_url,source_inbox_item_id,created_at,updated_at")
  ]);

  const entities = dataOrThrow(entitiesResult, "Encje") as EntityRow[];
  const projectRows = dataOrThrow(projectsResult, t("Projekty")) as ProjectRow[];
  const requirements = dataOrThrow(requirementsResult, t("Wymagania")) as RequirementRow[];
  const commitments = dataOrThrow(commitmentsResult, "Commitments") as CommitmentRow[];
  const workItems = dataOrThrow(workItemsResult, "Work items") as WorkItemRow[];
  const inboxRows = dataOrThrow(inboxResult, "Inbox") as InboxRow[];
  const sessions = dataOrThrow(sessionsResult, "Focus sessions") as SessionRow[];
  const checkpointRows = dataOrThrow(checkpointsResult, t("Checkpointy")) as CheckpointRow[];
  const evidenceRows = dataOrThrow(evidenceResult, "Learning evidence") as EvidenceRow[];
  const goalRows = dataOrThrow(goalsResult, "Learning goals") as LearningGoalRow[];
  const skillRows = dataOrThrow(skillsResult, "Skills") as SkillRow[];
  const goalSkillRows = dataOrThrow(goalSkillsResult, "Learning goal skills") as GoalSkillRow[];
  const proposals = dataOrThrow(proposalsResult, "AI proposals") as ProposalRow[];
  const reviews = dataOrThrow(reviewsResult, "Reviews") as ReviewRow[];
  const unifiedGoals = dataOrThrow(unifiedGoalsResult, t("Grupy działań")) as GoalRow[];
  const areas = dataOrThrow(areasResult, t("Projekty")) as AreaRow[];
  const templates = dataOrThrow(templatesResult, t("Szablony zadań")) as GoalTemplateRow[];
  const criteria = dataOrThrow(criteriaResult, t("Kryteria grup działań")) as GoalCriterionRow[];
  const actionRows = dataOrThrow(actionsResult, t("Działania")) as ActionRow[];
  const progressRows = dataOrThrow(progressResult, t("Postęp grup działań")) as ProgressRow[];
  const recurringRows = dataOrThrow(recurringResult, t("Działania cykliczne")) as RecurringRow[];
  const knowledgeLinkRows = dataOrThrow(knowledgeLinksResult, t("Powiązania Wiedzy")) as KnowledgeLinkRow[];
  const knowledgeContents = dataOrThrow(knowledgeContentsResult, t("Treść Wiedzy")) as KnowledgeContentRow[];
  const [projectTypes, projectPresetsResult, categoryPresetsResult, knowledgeMetadataResult] = await Promise.all([
    loadProjectTypes(workspaceId),
    loadProjectFields(workspaceId),
    client.from("project_categories").select("id,default_preset").eq("workspace_id", workspaceId),
    client.from("knowledge_items").select("entity_id,resource_format,resource_author,reading_status").eq("workspace_id", workspaceId)
  ]);
  for (const [result, label] of [[projectPresetsResult, t("Presety projektów")], [categoryPresetsResult, t("Domyślne presety kategorii")], [knowledgeMetadataResult, t("Metadane książek")]] as const) {
    if (result.error && result.error.code !== "42703") throw new Error(`${label}: ${result.error.message}`);
  }
  const projectPresetById = new Map((projectPresetsResult.data ?? []).map((item) => [item.id, item]));
  const categoryPresetById = new Map((categoryPresetsResult.data ?? []).map((item) => [item.id, isProjectPreset(item.default_preset) ? item.default_preset : undefined]));
  const knowledgeMetadataById = new Map((knowledgeMetadataResult.data ?? []).map((item) => [item.entity_id, item]));
  for (const item of knowledgeContents) {
    const metadata = knowledgeMetadataById.get(item.entity_id);
    if (metadata) Object.assign(item, metadata);
  }
  const knowledgeContentMap = new Map(knowledgeContents.map((item) => [item.entity_id, item]));
  const entityMap = new Map(entities.map((entity) => [entity.id, entity]));
  const workItemMap = new Map(workItems.map((item) => [item.entity_id, item]));
  const colors: LegacyProjectRecord["color"][] = ["violet", "orange", "amber"];

  const projects: LegacyProjectRecord[] = projectRows.map((project, index) => {
    const entity = entityMap.get(project.entity_id);
    const commitment = commitments.find((item) => item.target_entity_id === project.entity_id);
    const projectWork = workItems.filter((item) => item.primary_context_entity_id === project.entity_id);
    const next = projectWork.find((item) => item.status === "in_progress") ?? projectWork.find((item) => item.status === "open" || item.status === "blocked");
    const blocker = projectWork.find((item) => item.blocker)?.blocker ?? undefined;
    const usedMinutes = sessions.reduce((total, session) => {
      const sessionItem = workItemMap.get(session.work_item_id);
      if (sessionItem?.primary_context_entity_id !== project.entity_id || !session.ended_at) return total;
      return total + Math.max(0, Math.round((new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()) / 60000));
    }, 0);
    return {
      id: project.entity_id,
      name: entity?.title ?? t("Projekt bez nazwy"),
      initials: initials(entity?.title ?? t("Projekt")),
      color: colors[index % colors.length] ?? "violet",
      technology: constraintTechnology(project.constraints_md),
      outcome: project.outcome,
      status: projectStatus(project, commitment, blocker),
      commitmentStatus: commitment?.status as LegacyProjectRecord["commitmentStatus"],
      nextStep: next ? entityMap.get(next.entity_id)?.title ?? next.description : t("Zdefiniuj następny fizyczny krok"),
      blocker,
      primary: commitment?.is_primary ?? false,
      effortBudgetMinutes: commitment?.effort_budget_minutes ?? undefined,
      usedMinutes,
      archivedAt: entity?.archived_at ?? undefined,
      trashedAt: entity?.trashed_at ?? undefined,
      requirements: requirements
        .filter((item) => item.project_id === project.entity_id && ["accepted", "validated", "proposed"].includes(item.status))
        .map((item) => ({ id: item.entity_id, title: entityMap.get(item.entity_id)?.title ?? item.description, status: item.status as "accepted" | "validated" | "proposed" })),
      workItems: projectWork.map((item) => ({
        id: item.entity_id,
        title: entityMap.get(item.entity_id)?.title ?? "Work item",
        detail: item.description,
        completed: item.status === "completed"
      }))
    };
  });

  const runningSession = sessions.find((session) => !session.ended_at);
  const primaryProject = projects.find((project) => project.primary) ?? projects[0];
  const selectedWorkItem = runningSession ? workItemMap.get(runningSession.work_item_id) : workItems.find((item) => item.primary_context_entity_id === primaryProject?.id && ["open", "in_progress"].includes(item.status));
  const selectedProjectId = selectedWorkItem?.primary_context_entity_id ?? primaryProject?.id ?? "";
  const proposal = proposals[0];

  return migrateLegacyWorkspaceState({
    ...emptyState,
    workspaceId,
    workspaceTimezone: workspace.timezone || "Europe/Warsaw",
    projectTypes,
    layoutUnavailable: projectPresetsResult.layoutUnavailable,
    projectCategories: (dataOrThrow(await client.from("project_categories").select("id,name,color"), t("Kategorie projektów")) as Array<{ id: string; name: string; color: string }>).map((category) => ({ ...category, defaultPreset: categoryPresetById.get(category.id) })),
    areas: areas.map((area) => ({ id: area.id, categoryIds: area.category_ids ?? [], parentProjectId: area.parent_project_id ?? undefined, preset: normalizeProjectPreset(projectPresetById.get(area.id)?.preset), layout: projectPresetById.get(area.id)?.project_layout ?? undefined, projectTypeId: projectPresetById.get(area.id)?.project_type_id ?? undefined, name: area.name, description: area.description, color: area.color ?? undefined, visibility: area.trashed_at ? "trashed" : area.archived_at ? "archived" : "active", createdAt: area.created_at, updatedAt: area.updated_at })),
    goalTemplates: templates.map((template) => ({ id: template.id, name: template.name, kind: template.kind, outcomePrompt: template.outcome_prompt, criterionPrompt: template.criterion_prompt ?? undefined, defaultActions: template.default_actions, system: template.is_system, visibility: template.trashed_at ? "trashed" : template.archived_at ? "archived" : "active", createdAt: template.created_at, updatedAt: template.updated_at })),
    goals: unifiedGoals.map((goal) => ({ id: goal.id, version: goal.version, title: goal.title, outcome: goal.outcome, groupType: goal.group_type ?? "task", kind: goal.kind, status: goal.status, priority: goal.priority, areaId: goal.area_id ?? undefined, templateId: goal.template_id ?? undefined, targetDate: goal.target_date ?? undefined, visibility: goal.trashed_at ? "trashed" : goal.archived_at ? "archived" : "active", legacySource: goal.legacy_source ?? undefined, createdAt: goal.created_at, updatedAt: goal.updated_at })),
    goalCriteria: criteria.map((criterion) => ({ id: criterion.id, goalId: criterion.goal_id, title: criterion.title, completed: criterion.completed, legacySourceId: criterion.legacy_source_id ?? undefined })),
    actions: actionRows.map((action) => ({ id: action.id, version: action.version, goalId: action.goal_id ?? undefined, areaId: action.area_id ?? undefined, title: action.title, detail: action.detail, status: action.status, priority: action.priority, archivedAt: action.archived_at ?? undefined, trashedAt: action.trashed_at ?? undefined, reviewOn: action.review_on ?? undefined, blocker: action.blocker ?? undefined, position: action.position, isNext: action.is_next, pinnedToToday: action.pinned_to_today, scheduledFor: action.scheduled_for ?? undefined, completedAt: action.completed_at ?? undefined, skippedAt: action.skipped_at ?? undefined, cancelledAt: action.cancelled_at ?? undefined, recurringTemplateId: action.recurring_template_id ?? undefined, occurrenceDate: action.occurrence_date ?? undefined, checklist: action.checklist, legacySourceId: action.legacy_source_id ?? undefined, createdAt: action.created_at, updatedAt: action.updated_at })),
    progressEntries: progressRows.map((entry) => ({ id: entry.id, goalId: entry.goal_id, actionId: entry.action_id ?? undefined, knowledgeItemId: entry.knowledge_entity_id ?? undefined, kind: entry.kind, content: entry.content, legacySource: entry.legacy_source ?? undefined, legacySourceId: entry.legacy_source_id ?? undefined, createdAt: entry.created_at })),
    recurringActionTemplates: recurringRows.map((template) => ({ id: template.id, title: template.title, detail: template.detail, goalId: template.goal_id ?? undefined, areaId: template.area_id ?? undefined, timezone: template.timezone, startsOn: template.starts_on, rule: template.recurrence_rule, missedPolicy: template.missed_policy, status: template.status, checklist: template.checklist, lastMaterializedOn: template.last_materialized_on ?? undefined, skippedOccurrenceCount: template.skipped_occurrence_count, createdAt: template.created_at, updatedAt: template.updated_at })),
    knowledgeLinks: knowledgeLinkRows.map((link) => ({ id: link.id, knowledgeItemId: link.knowledge_entity_id, targetKnowledgeItemId: link.target_knowledge_entity_id ?? undefined, areaId: link.area_id ?? undefined, goalId: link.goal_id ?? undefined, actionId: link.action_id ?? undefined, recurringTemplateId: link.recurring_template_id ?? undefined, meaning: link.meaning, createdAt: link.created_at })),
    projects,
    inbox: inboxRows.map((item) => ({ reviewedAt: item.reviewed_at ?? undefined, source: item.capture_source ?? undefined, resolvedToIds: item.resolved_to_ids ?? undefined, id: item.id, kind: item.kind, content: item.raw_content, createdAt: item.created_at, status: item.status as InboxItem["status"], snoozedUntil: item.snoozed_until ?? undefined, discardedAt: item.discarded_at ?? undefined })),
    checkpoints: checkpointRows.map((item) => {
      const workItem = workItemMap.get(item.work_item_id);
      return {
        id: item.id,
        projectId: workItem?.primary_context_entity_id ?? "",
        title: `Checkpoint: ${entityMap.get(item.work_item_id)?.title ?? "praca"}`,
        currentState: item.current_state,
        nextAction: item.next_action,
        branch: item.branch ?? undefined,
        file: item.file_path ?? undefined,
        createdAt: item.created_at
      };
    }),
    evidence: evidenceRows.map((item) => ({
      id: item.entity_id,
      title: entityMap.get(item.entity_id)?.title ?? t("Dowód nauki"),
      detail: item.feedback || item.criterion,
      result: item.result,
      createdAt: item.created_at
    })),
    learningGoals: goalRows.map((goal) => ({
      id: goal.entity_id,
      title: entityMap.get(goal.entity_id)?.title ?? "Learning Goal",
      criterion: goal.demonstration_criterion,
      status: goal.status,
      skills: goalSkillRows.filter((link) => link.learning_goal_id === goal.entity_id && skillRows.some((skill) => skill.entity_id === link.skill_id)).map((link) => entityMap.get(link.skill_id)?.title ?? "Skill")
    })),
    knowledge: entities
      .filter((item): item is EntityRow & { type: KnowledgeKind } => ["note", "resource", "decision", "artifact", "investigation"].includes(item.type))
      .map((item) => { const content = knowledgeContentMap.get(item.id); return { id: item.id, version: item.version, type: item.type, title: item.title, detail: content?.detail ?? "", sourceUrl: content?.source_url ?? undefined, sourceInboxItemId: content?.source_inbox_item_id ?? undefined, resourceFormat: content?.resource_format ?? undefined, resourceAuthor: content?.resource_author ?? undefined, readingStatus: content?.reading_status ?? undefined, archivedAt: item.archived_at ?? undefined, trashedAt: item.trashed_at ?? undefined, createdAt: content?.created_at, updatedAt: content?.updated_at }; }),
    focusSessions: sessions.map((session) => ({
      id: session.id,
      projectId: workItemMap.get(session.work_item_id)?.primary_context_entity_id ?? "",
      workItemId: session.work_item_id,
      startedAt: session.started_at,
      endedAt: session.ended_at ?? undefined,
      endReason: session.end_reason ?? undefined,
      scratchpad: session.scratchpad
    })),
    focus: {
      sessionId: runningSession?.id,
      running: Boolean(runningSession),
      startedAt: runningSession ? new Date(runningSession.started_at).getTime() : undefined,
      elapsedBeforeStart: 0,
      projectId: selectedProjectId,
      workItemId: runningSession?.work_item_id ?? selectedWorkItem?.entity_id ?? "",
      scratchpad: runningSession?.scratchpad ?? ""
    },
    aiProposal: proposal?.status ?? "rejected",
    aiProposalId: proposal?.id,
    aiProposals: proposal ? [{ id: proposal.id, command: "remote_command", preview: t("Propozycja zapisana w przestrzeni pracy"), sources: [], risk: "low", expectedVersions: {}, expiresAt: "2099-01-01T00:00:00.000Z", status: proposal.status }] : [],
    aiExecutions: [],
    reviews: reviews.map((review, index) => ({ id: `remote-review-${index}-${review.completed_at}`, type: "weekly", templateVersion: 1, answers: {}, summary: "", completedAt: review.completed_at })),
    reviewCompletedAt: reviews[0]?.completed_at
  });
}

function isMissingWorkspaceReadModel(error: unknown) {
  const candidate = error as { code?: string; message?: string } | null;
  return candidate?.code === "42883" || /(?:get_workspace_core|get_.*_page).*does not exist|PGRST202|WorkspaceCore\./i.test(candidate?.message ?? "");
}

/**
 * Reads the active model through the RPC read adapter. Legacy fan-out remains
 * a one-deployment compatibility path while the additive RPC migration rolls
 * through environments; it is never used for a successful new deployment.
 */
/** Resolve ownership before capture without fetching unrelated collections. */
export async function loadCaptureWorkspace(userId: string): Promise<AppState> {
  const membership = dataOrThrow(await getSupabase().from("workspace_members").select("workspace_id").eq("user_id", userId).limit(1).single(), "CaptureWorkspace") as { workspace_id: string } | null;
  if (!membership) throw new Error(t("Użytkownik nie ma przypisanej przestrzeni pracy."));
  const workspace = dataOrThrow(await getSupabase().from("workspaces").select("timezone").eq("id", membership.workspace_id).single(), "CaptureTimezone") as { timezone: string };
  return { ...structuredClone(emptyState), workspaceId: membership.workspace_id, workspaceTimezone: workspace.timezone };
}

export async function loadSupabaseState(userId: string): Promise<AppState> {
  try {
    const repository = createSupabaseWorkspaceRepository();
    const core = await repository.loadCore(userId);
    const workspaceId = core.workspaceId;
    if (!workspaceId) throw new Error(t("Użytkownik nie ma przypisanej przestrzeni pracy."));
    const [inbox, knowledge, progress, completedActions, savedActionViews] = await Promise.all([
      repository.loadPage({ workspaceId, collection: "inbox", pageSize: 50 }),
      repository.loadPage({ workspaceId, collection: "knowledge", pageSize: 50 }),
      repository.loadPage({ workspaceId, collection: "goal-progress", pageSize: 25 }),
      repository.loadPage({ workspaceId, collection: "completed-actions", pageSize: 50 }),
      loadSavedActionViews(workspaceId)
    ]);
    const typed = (items: WorkspacePageItem[]) => items;
    return migrateLegacyWorkspaceState({
      ...structuredClone(emptyState),
      workspaceId,
      savedActionViews,
      workspaceTimezone: core.workspaceTimezone,
      aiReviewSettings: core.aiReviewSettings,
      areas: core.areas,
      projectTypes: core.projectTypes,
      layoutUnavailable: core.layoutUnavailable,
      projectCategories: core.projectCategories ?? [],
      goalTemplates: core.goalTemplates,
      goals: core.goals,
      goalCriteria: core.goalCriteria,
      actions: [...core.actions, ...(typed(completedActions.items) as AppState["actions"])],
      projects: core.legacyProjects,
      recurringActionTemplates: core.recurringActionTemplates,
      knowledgeLinks: core.knowledgeLinks,
      inbox: typed(inbox.items) as AppState["inbox"],
      knowledge: typed(knowledge.items) as AppState["knowledge"],
      progressEntries: typed(progress.items) as AppState["progressEntries"],
      reviews: core.weeklySummary.recentReviews,
      weeklySummary: {
        periodStart: core.weeklySummary.periodStart,
        periodEnd: core.weeklySummary.periodEnd,
        completedActions: core.weeklySummary.completedActions,
        focusMinutes: core.weeklySummary.focusMinutes,
        knowledgeAdded: core.weeklySummary.knowledgeAdded,
        progressUpdates: core.weeklySummary.progressUpdates
      }
    });
  } catch (error) {
    if (isMissingWorkspaceReadModel(error)) return loadSupabaseStateLegacy(userId);
    throw error;
  }
}

export async function captureRemote(workspaceId: string, content: string, kind: InboxKind, idempotencyKey: string): Promise<InboxItem> {
  const result = await getSupabase().rpc("capture_item", {
    target_workspace_id: workspaceId,
    capture_content: content,
    capture_kind: kind,
    command_idempotency_key: idempotencyKey
  });
  const row = dataOrThrow(result, "Capture") as unknown as InboxRow;
  return { id: row.id, kind: row.kind, content: row.raw_content, createdAt: row.created_at, status: row.status, snoozedUntil: row.snoozed_until ?? undefined, discardedAt: row.discarded_at ?? undefined, resolvedToIds: row.resolved_to_ids ?? undefined };
}

export async function resolveInboxRemote(id: string) {
  dataOrThrow(await getSupabase().rpc("resolve_inbox_item", { target_inbox_item_id: id, command_idempotency_key: crypto.randomUUID() }), "Triage Inbox");
}

export async function startFocusRemote(workspaceId: string, workItemId: string, idempotencyKey: string) {
  const data = dataOrThrow(await getSupabase().rpc("start_focus_session", {
    target_workspace_id: workspaceId,
    target_work_item_id: workItemId,
    command_idempotency_key: idempotencyKey
  }), "Start Focus Session") as unknown as SessionRow;
  return { id: data.id, startedAt: new Date(data.started_at).getTime() };
}

export async function endFocusRemote(sessionId: string, reason: "paused" | "work_item_completed" | "stopped" | "interrupted", currentState: string, nextAction: string) {
  dataOrThrow(await getSupabase().rpc("end_focus_session", {
    target_session_id: sessionId,
    reason,
    checkpoint_current_state: currentState,
    checkpoint_next_action: nextAction
  }), "End Focus Session");
}

export async function recordLearningEvidenceRemote(workspaceId: string, sessionId: string, evidence: { learningGoalId: string; title: string; result: "supports" | "reveals_gap" | "inconclusive"; feedback: string }) {
  dataOrThrow(await getSupabase().rpc("record_learning_evidence", {
    target_workspace_id: workspaceId,
    target_learning_goal_id: evidence.learningGoalId,
    target_focus_session_id: sessionId,
    evidence_title: evidence.title,
    evidence_result: evidence.result,
    evidence_feedback: evidence.feedback,
    command_idempotency_key: crypto.randomUUID()
  }), t("Zapis Learning Evidence"));
}

export async function updateScratchpadRemote(sessionId: string, scratchpad: string) {
  dataOrThrow(await getSupabase().from("focus_sessions").update({ scratchpad }).eq("id", sessionId).select("id").single(), t("Zapis scratchpadu"));
}

export async function decideAIProposalRemote(proposalId: string, status: AppState["aiProposal"]) {
  if (status === "approved") {
    dataOrThrow(await getSupabase().rpc("approve_ai_proposal", { target_proposal_id: proposalId, command_idempotency_key: crypto.randomUUID() }), t("Zatwierdzenie AI Proposal"));
    return;
  }
  dataOrThrow(await getSupabase().rpc("reject_ai_proposal", { target_proposal_id: proposalId, command_idempotency_key: crypto.randomUUID() }), t("Odrzucenie AI Proposal"));
}

export async function completeReviewRemote(
  workspaceId: string,
  summary: string,
  answers: Record<string, string | string[]> = {},
  templateVersion = 1,
  idempotencyKey?: string,
  metadata?: { periodStart: string; periodEndExclusive: string; workspaceTimezone: string; snapshot: WeeklyReviewSnapshot }
) {
  if (templateVersion >= 3) {
    if (!idempotencyKey || !metadata) throw new Error("weekly_review_contract_required");
    return dataOrThrow(await getSupabase().rpc("complete_weekly_review_v3", {
      target_workspace_id: workspaceId,
      target_review_id: idempotencyKey,
      review_summary: summary,
      review_answers: answers,
      selected_goal_ids: Array.isArray(answers.selectedGoalIds) ? answers.selectedGoalIds : [],
      period_start: metadata.periodStart,
      period_end_exclusive: metadata.periodEndExclusive,
      review_timezone: metadata.workspaceTimezone,
      review_snapshot: metadata.snapshot,
      command_idempotency_key: idempotencyKey
    }), t("Zapis Review"));
  }
  if (templateVersion === 1) {
    dataOrThrow(await getSupabase().rpc("complete_weekly_review", {
      target_workspace_id: workspaceId,
      review_summary: summary,
      command_idempotency_key: idempotencyKey ?? crypto.randomUUID()
    }), t("Zapis Review"));
    return;
  }
  dataOrThrow(await getSupabase().rpc("complete_weekly_review_v2", {
    target_workspace_id: workspaceId,
    review_summary: summary,
    review_answers: answers,
    selected_goal_ids: Array.isArray(answers.selectedGoalIds) ? answers.selectedGoalIds : [],
    command_idempotency_key: idempotencyKey ?? crypto.randomUUID()
  }), t("Zapis Review"));
}

export async function createProjectRemote(workspaceId: string, input: NewProjectInput, idempotencyKey: string) {
  const projectId = dataOrThrow(await getSupabase().rpc("create_shaped_project", {
    target_workspace_id: workspaceId,
    project_title: input.title,
    project_outcome: input.outcome,
    project_technology: input.technology,
    first_work_item_title: input.firstWorkItemTitle,
    first_work_item_description: input.firstWorkItemDescription,
    effort_budget_minutes: input.effortBudgetMinutes ?? null,
    command_idempotency_key: idempotencyKey
  }), t("Utworzenie projektu"));
  return projectId as unknown as string;
}

export async function createGoalRemote(workspaceId: string, goalId: string, actionId: string | undefined, input: NewGoalInput, criteria: Array<{ id: string; title: string; completed: boolean }>, idempotencyKey: string, materialLinks: Array<{ id: string; knowledgeItemId: string }> = []) {
  return dataOrThrow(await getSupabase().rpc("create_action_group", {
    target_workspace_id: workspaceId,
    target_goal_id: goalId,
    target_action_id: actionId ?? null,
    goal_title: input.title,
    goal_outcome: input.outcome,
    goal_group_type: input.groupType ?? "task",
    goal_kind: input.kind ?? "custom",
    target_area_id: input.areaId ?? null,
    first_action_title: input.firstActionTitle ?? null,
    first_action_detail: input.firstActionDetail ?? null,
    goal_criteria: criteria,
    command_idempotency_key: idempotencyKey,
    ...(materialLinks.length ? { goal_material_links: materialLinks } : {})
  }), t("Utworzenie grupy"));
}

export async function updateGoalRemote(goalId: string, expectedVersion: number, changes: { groupType?: "category" | "task"; title?: string; outcome?: string; areaId?: string | null; priority?: "low" | "normal" | "high"; targetDate?: string | null; criteria?: Array<{ id: string; title: string; completed: boolean }> }) {
  dataOrThrow(await getSupabase().rpc("update_goal_details_checked", { target_goal_id: goalId, expected_version: expectedVersion, goal_changes: changes, command_idempotency_key: crypto.randomUUID() }), t("Edycja grupy"));
}

export async function createActionRemote(workspaceId: string, id: string, input: NewActionInput, materialLinks: Array<{ id: string; knowledgeItemId: string }> = []) {
  if (input.weeklyNext && input.goalId) {
    dataOrThrow(await getSupabase().rpc("choose_weekly_action", {
      target_goal_id: input.goalId, target_action_id: id, action_title: input.title,
      action_detail: input.detail ?? "", action_scheduled_for: input.scheduledFor,
      action_pinned_to_today: input.pinnedToToday ?? false
    }), t("Utworzenie Działania"));
    return;
  }
  dataOrThrow(await getSupabase().rpc("create_action_item", {
    target_workspace_id: workspaceId,
    target_action_id: id,
    target_goal_id: input.goalId ?? null,
    target_area_id: input.areaId ?? null,
    action_title: input.title,
    action_detail: input.detail ?? "",
    action_scheduled_for: input.scheduledFor ?? null,
    action_pinned_to_today: input.pinnedToToday ?? false,
    command_idempotency_key: id,
    ...(materialLinks.length ? { action_material_links: materialLinks } : {})
  }), t("Utworzenie Działania"));
}

export async function setActionVisibilityRemote(workspaceId: string, input: SetActionVisibilityInput) {
  const result = await getSupabase().rpc("set_action_visibility_checked", {
    target_workspace_id: workspaceId,
    target_action_id: input.actionId,
    expected_version: input.expectedVersion,
    target_visibility: input.visibility,
    command_idempotency_key: input.commandId
  });
  if (result.error?.code === "PGRST202") {
    throw new OperationResponseError(t("Archiwum Działań wymaga aktualizacji bazy danych."), result.error.code);
  }
  return dataOrThrow(result, t("Zmiana widoczności Działania")) as unknown as GoalAction;
}

export async function updateActionRemote(actionId: string, expectedVersion: number, changes: ActionChanges) {
  const updatesPriority = changes.priority !== undefined;
  const command = updatesPriority ? "update_action_with_priority_checked" : "update_action_checked";
  const result = await getSupabase().rpc(command, {
    target_action_id: actionId,
    expected_version: expectedVersion,
    action_changes: changes,
    command_idempotency_key: crypto.randomUUID()
  });
  if (updatesPriority && result.error?.code === "PGRST202") {
    throw new OperationResponseError(t("Priorytet Działania wymaga aktualizacji bazy danych."), result.error.code);
  }
  dataOrThrow(result, t("Edycja Działania"));
}

export async function setActionStatusRemote(actionId: string, expectedVersion: number, status: ActionStatus, blocker?: string, reviewOn?: string | null) {
  if (reviewOn !== undefined) {
    dataOrThrow(await getSupabase().rpc("set_action_status_review_checked", {
      target_action_id: actionId,
      expected_version: expectedVersion,
      target_status: status,
      target_blocker: blocker?.trim() ?? null,
      target_review_on: reviewOn,
      command_idempotency_key: crypto.randomUUID()
    }), t("Zmiana stanu Działania"));
    return;
  }
  dataOrThrow(await getSupabase().rpc("set_action_status_checked", {
    target_action_id: actionId,
    expected_version: expectedVersion,
    target_status: status,
    target_blocker: blocker?.trim() ?? null,
    command_idempotency_key: crypto.randomUUID()
  }), t("Zmiana stanu Działania"));
}

export async function undoActionCompletionRemote(input: {
  actionId: string;
  goalId?: string;
  expectedVersion: number;
  restoreStatus: ActionStatus;
  restoreBlocker?: string;
  restoreReviewOn?: string | null;
  restoreIsNext: boolean;
  commandId: string;
}) {
  dataOrThrow(await getSupabase().rpc("undo_action_completion_checked", {
    target_action_id: input.actionId,
    target_goal_id: input.goalId ?? null,
    expected_version: input.expectedVersion,
    restore_status: input.restoreStatus,
    restore_blocker: input.restoreBlocker?.trim() ?? null,
    restore_review_on: input.restoreReviewOn ?? null,
    restore_is_next: input.restoreIsNext,
    command_idempotency_key: input.commandId
  }), t("Cofnięcie ukończenia Działania"));
}

export async function setNextActionRemote(goalId: string, actionId: string, onlyIfEmpty = false) {
  if (onlyIfEmpty) {
    dataOrThrow(await getSupabase().rpc("choose_weekly_action", {
      target_goal_id: goalId, target_action_id: actionId
    }), t("Wybór następnego Działania"));
    return;
  }
  dataOrThrow(await getSupabase().rpc("set_next_action_checked", {
    target_goal_id: goalId,
    target_action_id: actionId,
    command_idempotency_key: crypto.randomUUID()
  }), t("Wybór następnego Działania"));
}

export async function addProgressRemote(workspaceId: string, id: string, goalId: string, kind: string, content: string, actionId?: string, knowledgeItemId?: string) {
  dataOrThrow(await getSupabase().rpc("add_progress_checked", {
    target_workspace_id: workspaceId,
    target_progress_id: id,
    target_goal_id: goalId,
    progress_kind: kind,
    progress_content: content.trim(),
    target_action_id: actionId ?? null,
    target_knowledge_id: knowledgeItemId ?? null,
    command_idempotency_key: id
  }), t("Aktualizacja postępu"));
}

export async function createAreaRemote(workspaceId: string, id: string, name: string, description?: string, parentProjectId?: string, categoryIds?: string[], preset: ProjectPreset = "standard", projectTypeId?: string, layout?: import("../domain/types").ProjectLayout) {
  dataOrThrow(await getSupabase().from("areas").insert({ id, workspace_id: workspaceId, category_ids: categoryIds ?? [], parent_project_id: parentProjectId ?? null, project_type_id: projectTypeId, project_layout: layout, preset, name: name.trim(), description: description?.trim() ?? "" }).select("id").single(), t("Utworzenie Projektu"));
}

export async function updateAreaRemote(areaId: string, changes: { name?: string; description?: string; parentProjectId?: string | null; categoryIds?: string[]; preset?: ProjectPreset; projectTypeId?: string | null; layout?: import("../domain/types").ProjectLayout | null }) {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (changes.name !== undefined) payload.name = changes.name.trim();
  if (changes.description !== undefined) payload.description = changes.description.trim();
  if (changes.categoryIds !== undefined) payload.category_ids = changes.categoryIds;
  if (changes.parentProjectId !== undefined) payload.parent_project_id = changes.parentProjectId || null;
  if (changes.layout !== undefined) payload.project_layout = changes.layout;
  if (changes.projectTypeId !== undefined) payload.project_type_id = changes.projectTypeId;
  if (changes.preset !== undefined) payload.preset = changes.preset;
  dataOrThrow(await getSupabase().from("areas").update(payload).eq("id", areaId).select("id").single(), t("Edycja Projektu"));
}

export async function createGoalTemplateRemote(workspaceId: string, id: string, name: string, kind: GoalKind, defaultActions?: Array<{ title: string; detail?: string }>) {
  dataOrThrow(await getSupabase().from("goal_templates").insert({
    id, workspace_id: workspaceId, name: name.trim(), kind, default_actions: defaultActions ?? [], is_system: false
  }).select("id").single(), t("Utworzenie szablonu grupy"));
}

export async function updateGoalTemplateRemote(templateId: string, changes: { name?: string; kind?: GoalKind; defaultActions?: Array<{ title: string; detail?: string }> }) {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (changes.name !== undefined) payload.name = changes.name.trim();
  if (changes.kind !== undefined) payload.kind = changes.kind;
  if (changes.defaultActions !== undefined) payload.default_actions = changes.defaultActions;
  dataOrThrow(await getSupabase().from("goal_templates").update(payload).eq("id", templateId).eq("is_system", false).select("id").single(), t("Edycja szablonu grupy"));
}

export async function setGoalStatusRemote(goalId: string, status: "active" | "paused" | "achieved" | "abandoned", reason: string | undefined, progressId: string, progressContent: string) {
  dataOrThrow(await getSupabase().rpc("set_goal_outcome_status", { target_goal_id: goalId, target_status: status, change_reason: reason ?? null, target_progress_id: progressId, target_progress_content: progressContent, command_idempotency_key: crypto.randomUUID() }), t("Zmiana stanu grupy"));
}

export async function setGoalVisibilityRemote(goalId: string, visibility: "active" | "archived" | "trashed") {
  dataOrThrow(await getSupabase().rpc("set_goal_visibility_checked", {
    target_goal_id: goalId,
    target_visibility: visibility,
    command_idempotency_key: crypto.randomUUID()
  }), t("Zmiana widoczności grupy"));
}

export async function setAreaVisibilityRemote(areaId: string, visibility: "active" | "archived" | "trashed") {
  dataOrThrow(await getSupabase().from("areas").update({ archived_at: visibility === "archived" ? new Date().toISOString() : null, trashed_at: visibility === "trashed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", areaId).select("id").single(), t("Zmiana widoczności Projektu"));
}

export async function setGoalTemplateVisibilityRemote(templateId: string, visibility: "active" | "archived" | "trashed") {
  dataOrThrow(await getSupabase().from("goal_templates").update({ archived_at: visibility === "archived" ? new Date().toISOString() : null, trashed_at: visibility === "trashed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", templateId).eq("is_system", false).select("id").single(), t("Zmiana widoczności szablonu"));
}

export async function setRecurringStatusRemote(templateId: string, status: "active" | "paused" | "archived") {
  dataOrThrow(await getSupabase().rpc("set_recurring_action_template_status", {
    target_template_id: templateId,
    target_status: status,
    command_idempotency_key: crypto.randomUUID()
  }), t("Zmiana stanu serii"));
}

export async function createRecurringTemplateRemote(workspaceId: string, template: RecurringActionTemplate) {
  dataOrThrow(await getSupabase().rpc("create_recurring_action_template", {
    target_workspace_id: workspaceId,
    target_template_id: template.id,
    template_data: {
      title: template.title, detail: template.detail, goalId: template.goalId ?? null,
      areaId: template.areaId ?? null, timezone: template.timezone, startsOn: template.startsOn,
      rule: template.rule, missedPolicy: template.missedPolicy, checklist: template.checklist
    },
    command_idempotency_key: crypto.randomUUID()
  }), t("Utworzenie serii cyklicznej"));
}

export async function updateRecurringTemplateRemote(templateId: string, changes: Partial<NewRecurringActionInput>, updateFutureActions: boolean, effectiveFrom: string) {
  const payload: Record<string, unknown> = {};
  if (changes.title !== undefined) payload.title = changes.title.trim();
  if (changes.detail !== undefined) payload.detail = changes.detail.trim();
  if (changes.goalId !== undefined) payload.goalId = changes.goalId ?? null;
  if (changes.areaId !== undefined) payload.areaId = changes.areaId ?? null;
  if (changes.timezone !== undefined) payload.timezone = changes.timezone;
  if (changes.startsOn !== undefined) payload.startsOn = changes.startsOn;
  if (changes.rule !== undefined) payload.rule = changes.rule;
  if (changes.missedPolicy !== undefined) payload.missedPolicy = changes.missedPolicy;
  if (changes.checklist !== undefined) payload.checklist = changes.checklist.map((title) => ({ title }));
  dataOrThrow(await getSupabase().rpc("update_recurring_action_template", {
    target_template_id: templateId,
    template_changes: payload,
    update_future_actions: updateFutureActions,
    effective_from: effectiveFrom,
    command_idempotency_key: crypto.randomUUID()
  }), t("Edycja serii cyklicznej"));
}

export async function materializeRecurringOccurrenceRemote(workspaceId: string, templateId: string, actionId: string, occurrenceDate: string, idempotencyKey: string) {
  return dataOrThrow(await getSupabase().rpc("materialize_recurring_occurrence", {
    target_workspace_id: workspaceId,
    target_template_id: templateId,
    target_action_id: actionId,
    target_occurrence_date: occurrenceDate,
    command_idempotency_key: idempotencyKey
  }), t("Utworzenie wystąpienia cyklicznego"));
}

export async function linkOpenActionRemote(workspaceId: string, id: string, knowledgeId: string, actionId: string, meaning: string) {
  return dataOrThrow(await getSupabase().rpc("link_open_action", {
    target_workspace_id: workspaceId, target_knowledge_id: knowledgeId, target_action_id: actionId,
    target_link_id: id, target_meaning: meaning
  }), t("Powiązanie Wiedzy"));
}

export async function linkKnowledgeRemote(workspaceId: string, id: string, knowledgeItemId: string, target: { targetKnowledgeItemId?: string; areaId?: string; goalId?: string; actionId?: string; recurringTemplateId?: string }, meaning: string) {
  dataOrThrow(await getSupabase().from("knowledge_links").insert({
    id, workspace_id: workspaceId, knowledge_entity_id: knowledgeItemId,
    target_knowledge_entity_id: target.targetKnowledgeItemId ?? null,
    area_id: target.areaId ?? null, goal_id: target.goalId ?? null, action_id: target.actionId ?? null,
    recurring_template_id: target.recurringTemplateId ?? null, meaning
  }).select("id").single(), t("Powiązanie Wiedzy"));
}

export async function unlinkKnowledgeRemote(linkId: string) {
  const result = await getSupabase().from("knowledge_links").delete().eq("id", linkId);
  if (result.error) throw new Error(t("Odłączenie Wiedzy: {0}", result.error.message));
}

export async function createKnowledgeRemote(workspaceId: string, id: string, input: CreateKnowledgeInput, relations: Array<KnowledgeRelationInput & { id: string }>) {
  return dataOrThrow(await getSupabase().rpc("create_knowledge_with_relations", {
    target_workspace_id: workspaceId,
    target_knowledge_id: id,
    knowledge_kind: input.kind,
    knowledge_title: input.title,
    knowledge_detail: input.detail,
    knowledge_source_url: input.sourceUrl ?? null,
    knowledge_project_id: input.projectId ?? null,
    knowledge_source_inbox_id: input.sourceInboxItemId ?? null,
    relations,
    command_idempotency_key: id,
    knowledge_resource_format: input.resourceFormat ?? null,
    knowledge_resource_author: input.resourceAuthor ?? null,
    knowledge_reading_status: input.readingStatus ?? null
  }), t("Utworzenie elementu Wiedzy"));
}

export async function recordActionResultRemote(workspaceId: string, actionId: string, result: ActionResultInput, knowledgeId: string, linkId: string, progressId?: string) {
  return dataOrThrow(await getSupabase().rpc("record_action_result", {
    target_workspace_id: workspaceId,
    target_action_id: actionId,
    result_input: result,
    target_knowledge_id: knowledgeId,
    target_link_id: linkId,
    target_progress_id: progressId ?? null,
    command_idempotency_key: linkId
  }), t("Zapis rezultatu Działania"));
}

export async function updateKnowledgeRemote(knowledgeId: string, expectedVersion: number, changes: import("../domain/readingProgress").ReadingChanges & { kind?: KnowledgeKind; title?: string; detail?: string; sourceUrl?: string | null; resourceFormat?: "book" | null; resourceAuthor?: string | null; readingStatus?: import("../domain/types").ReadingStatus | null }, goalLinks?: Array<{ id: string; goalId: string }>, removeLinkIds?: string[]) {
  const client = getSupabase();
  const args = {
    target_knowledge_id: knowledgeId,
    expected_version: expectedVersion,
    knowledge_changes: changes,
    goal_links: goalLinks ?? null,
    command_idempotency_key: crypto.randomUUID()
  };
  const result = removeLinkIds?.length
    ? await client.rpc("update_knowledge_item_with_link_removals_checked", { ...args, remove_link_ids: removeLinkIds })
    : await client.rpc("update_knowledge_item_checked", args);
  dataOrThrow(result, t("Edycja Wiedzy"));
}

export async function triageInboxIntentRemote(workspaceId: string, inboxItemId: string, intent: InboxTriageIntent, idempotencyKey: string) {
  return dataOrThrow(await getSupabase().rpc("triage_inbox_intent", {
    target_workspace_id: workspaceId,
    target_inbox_item_id: inboxItemId,
    target_intent: intent,
    command_idempotency_key: idempotencyKey
  }), t("Przetworzenie Inboxu"));
}

export async function createLearningGoalRemote(workspaceId: string, input: NewLearningGoalInput, idempotencyKey: string) {
  return dataOrThrow(await getSupabase().rpc("create_learning_goal", {
    target_workspace_id: workspaceId,
    goal_title: input.title,
    goal_criterion: input.criterion,
    skill_title: input.skill,
    command_idempotency_key: idempotencyKey
  }), t("Utworzenie Learning Goal"));
}

export async function setEntityVisibilityRemote(entityId: string, visibility: "active" | "archived" | "trashed") {
  dataOrThrow(await getSupabase().rpc("set_entity_visibility", { target_entity_id: entityId, target_visibility: visibility, command_idempotency_key: crypto.randomUUID() }), t("Zmiana widoczności"));
}

export async function mergeInboxActionRemote(id:string, actionId:string, version:number, detail:string) {
  const {error} = await getSupabase().rpc("merge_inbox_action", {
    source_id:id, action_id:actionId, expected_version:version, merged_detail:detail
  });
  if (error) throw error;
}

export async function setInboxStatusRemote(id: string, status: InboxItem["status"], snoozedUntil?: string, linkedActionId?: string) {
  if (linkedActionId) {
    const { error } = await getSupabase().rpc("change_inbox_action", {source_id:id, action_id:linkedActionId, detach:status === "unprocessed"});
    if (error) throw error;
    return;
  }
  dataOrThrow(await getSupabase().rpc("set_inbox_item_status", { target_inbox_item_id: id, target_status: status, target_snoozed_until: snoozedUntil ?? null, command_idempotency_key: crypto.randomUUID() }), t("Zmiana statusu Inbox Itemu"));
}

export async function releaseDueInboxItemsRemote(workspaceId: string) {
  dataOrThrow(await getSupabase().rpc("release_due_inbox_items", { target_workspace_id: workspaceId, command_idempotency_key: crypto.randomUUID() }), t("Przywrócenie odłożonych elementów Inboxu"));
}

export async function setCommitmentStatusRemote(projectId: string, status: "active" | "paused" | "released" | "fulfilled") {
  dataOrThrow(await getSupabase().rpc("set_commitment_status", { target_project_id: projectId, target_status: status, command_idempotency_key: crypto.randomUUID() }), t("Zmiana Commitmentu"));
}

export async function setLearningGoalStatusRemote(goalId: string, status: "draft" | "shaped" | "achieved" | "abandoned", reason?: string) {
  dataOrThrow(await getSupabase().rpc("set_learning_goal_status", { target_goal_id: goalId, target_status: status, change_reason: reason ?? null, command_idempotency_key: crypto.randomUUID() }), t("Zmiana Learning Goalu"));
}

const exportTables = [
  "saved_action_views", "return_reminders",
  "areas", "goal_templates", "goals", "goal_criteria", "actions", "progress_entries",
  "recurring_action_templates", "knowledge_links", "knowledge_items",
  "workspace_members", "entities", "projects", "requirements", "commitments", "work_items",
  "inbox_items", "focus_sessions", "context_checkpoints", "skills", "learning_goals",
  "learning_goal_skills", "learning_evidence", "entity_links", "reviews", "ai_proposals",
  "ai_executions", "ai_runs", "ai_goal_reviews", "ai_goal_review_feedback", "ai_inbox_triage_proposals", "ai_inbox_triage_feedback", "activity_events"
] as const;

export async function exportWorkspaceRemote(workspaceId: string) {
  const client = getSupabase();
  const workspaceResult = await client.from("workspaces").select("*").eq("id", workspaceId).single();
  const workspace = dataOrThrow(workspaceResult, t("Eksport przestrzeni pracy"));
  const results = await Promise.all(exportTables.map(async (table) => {
    const result = await client.from(table).select(table === "return_reminders" ? "workspace_id,user_id,enabled,weekdays,local_time,timezone,destination,updated_at" : "*").eq("workspace_id", workspaceId);
    if (["saved_action_views", "return_reminders"].includes(table) && ["42P01", "PGRST205"].includes(result.error?.code ?? "")) return [table, []] as const;
    return [table, dataOrThrow(result, t("Eksport {0}", table))] as const;
  }));
  return {
    format: "developer-command-center/export",
    version: 1,
    exportedAt: new Date().toISOString(),
    workspace,
    tables: Object.fromEntries(results)
  };
}

export async function saveProjectCategoryRemote(workspaceId: string, id: string, name: string, color: string, defaultPreset?: ProjectPreset) {
  dataOrThrow(await getSupabase().from("project_categories").upsert({ id, workspace_id: workspaceId, name: name.trim(), color, default_preset: defaultPreset ?? null }).select("id").single(), t("Zapis kategorii"));
}
export async function deleteProjectCategoryRemote(id: string) {
  dataOrThrow(await getSupabase().from("project_categories").delete().eq("id", id).select("id").single(), t("Usunięcie kategorii"));
}
