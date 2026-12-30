import { createContext } from "react";
import type { ActionChanges, GoalAction, SetActionVisibilityInput } from "../domain/types";
import type { ActionGroupType, ActionResultInput, ActionStatus, AppState, CommitmentStatus, CreateKnowledgeInput, GoalKind, InboxItem, InboxKind, InboxStatus, KnowledgeKind, KnowledgeRelationMeaning, KnowledgeRelationTarget, MissedOccurrencePolicy, NewLearningGoalInput, NewProjectInput, ProjectPreset, ReadingStatus, RecurrenceRule, WeeklyReviewSnapshot } from "../domain/types";
import type { AuthMode } from "../auth/auth-context";
import type { SyncState } from "./workspaceMutationCoordinator";
import type { WorkspaceFreshnessState } from "./workspaceDataFreshness";
import type { SearchResult } from "../data/workspaceRepository";
import type { AIGoalReview, AIGoalReviewFeedbackRating, AIGoalReviewFreshness } from "../domain/aiGoalReview";
import type { AIInboxTriageFeedbackRating, AIInboxTriageProposal } from "../domain/aiInboxTriage";
import type { AIReviewSettings } from "../domain/aiReviewSettings";

export interface CreatedProjectReference {
  projectId: string;
  workItemId: string;
}

export interface NewGoalInput {
  groupType?: ActionGroupType;
  title: string;
  outcome: string;
  firstActionTitle?: string;
  firstActionDetail?: string;
  kind?: GoalKind;
  areaId?: string;
  templateId?: string;
  criteria?: string[];
  materialKnowledgeIds?: string[];
}

export interface NewActionInput {
  weeklyNext?: boolean;
  title: string;
  detail?: string;
  goalId?: string;
  areaId?: string;
  scheduledFor?: string;
  pinnedToToday?: boolean;
  materialKnowledgeIds?: string[];
}

export interface NewRecurringActionInput {
  title: string;
  detail?: string;
  goalId?: string;
  areaId?: string;
  timezone?: string;
  startsOn: string;
  rule: RecurrenceRule;
  missedPolicy?: MissedOccurrencePolicy;
  checklist?: string[];
}

export interface WeeklyReviewSaveMetadata {
  periodStart: string;
  periodEndExclusive: string;
  workspaceTimezone: string;
  snapshot: WeeklyReviewSnapshot;
}

export type NewInboxTriageIntent =
  | { kind: "goal"; title: string; outcome: string; firstActionTitle?: string; areaId?: string; targetDate?: string; goalKind?: GoalKind; groupType?: ActionGroupType; templateId?: string; criteria?: string[] }
  | { kind: "action"; complete?: boolean; title: string; detail?: string; goalId?: string; areaId?: string; pinnedToToday?: boolean; targetDate?: string }
  | { kind: "knowledge"; knowledgeKind: KnowledgeKind; title: string; detail: string; goalId?: string; projectId?: string; sourceUrl?: string; resourceFormat?: "book"; resourceAuthor?: string; readingStatus?: ReadingStatus; sourceBookId?: string };

export interface AppStore {
  state: AppState;
  mode: AuthMode;
  loading: boolean;
  syncState: SyncState;
  dataFreshness: WorkspaceFreshnessState;
  aiGoalReview?: AIGoalReview;
  aiGoalReviewStatus: "idle" | "loading" | "refreshing" | "ready" | "error";
  aiGoalReviewError?: { code: string; message: string };
  aiGoalReviewFreshness: AIGoalReviewFreshness;
  aiGoalReviewCheckedAt?: string;
  aiGoalReviewReadStatus: "idle" | "checking" | "checked" | "error";
  aiGoalReviewReadError?: string;
  refreshLatestGoalReview: () => Promise<void>;
  saveAIReviewSettings: (settings: AIReviewSettings) => Promise<void>;
  requestGoalReview: (forceRefresh?: boolean) => Promise<void>;
  submitGoalReviewFeedback: (recommendationId: string | null, rating: AIGoalReviewFeedbackRating) => Promise<void>;
  requestInboxTriageProposal: (inboxItemId: string, forceRefresh?: boolean) => Promise<AIInboxTriageProposal>;
  submitInboxTriageFeedback: (proposalId: string, rating: AIInboxTriageFeedbackRating) => Promise<void>;
  search: (query: string, limit?: number) => Promise<SearchResult[]>;
  createGoal: (input: NewGoalInput) => Promise<string>;
  updateGoal: (goalId: string, changes: { groupType?: ActionGroupType; title?: string; outcome?: string; areaId?: string | null; priority?: "low" | "normal" | "high"; targetDate?: string | null; criteria?: Array<{ id: string; title: string; completed: boolean }> }, expectedVersion?: number) => Promise<void>;
  createAction: (input: NewActionInput, idempotencyKey?: string) => Promise<string>;
  updateAction: (actionId: string, changes: ActionChanges, expectedVersion?: number) => Promise<void>;
  setActionVisibility: (input: SetActionVisibilityInput) => Promise<GoalAction>;
  setActionStatus: (actionId: string, status: ActionStatus, blocker?: string, expectedVersion?: number, reviewOn?: string | null) => Promise<void>;
  undoActionCompletion: (input: { actionId: string; goalId?: string; expectedVersion: number; restoreStatus: ActionStatus; restoreBlocker?: string; restoreReviewOn?: string | null; restoreIsNext: boolean; commandId: string }) => Promise<void>;
  setNextAction: (goalId: string, actionId: string, onlyIfEmpty?: boolean) => Promise<void>;
  addProgress: (goalId: string, kind: "note" | "decision" | "result" | "evidence" | "blocker", content: string, actionId?: string, knowledgeItemId?: string, idempotencyKey?: string) => Promise<void>;
  saveProjectType: (value: import("../domain/types").ProjectType) => Promise<void>;
  saveProjectCategory: (id: string | undefined, name: string, color: string, defaultPreset?: ProjectPreset) => Promise<string>;
  deleteProjectCategory: (id: string) => Promise<void>;
  createArea: (name: string, description?: string, parentProjectId?: string, categoryIds?: string[], preset?: ProjectPreset, projectTypeId?: string, layout?: import("../domain/types").ProjectLayout) => Promise<string>;
  updateArea: (areaId: string, changes: { name?: string; description?: string; parentProjectId?: string | null; categoryIds?: string[]; preset?: ProjectPreset; projectTypeId?: string | null; layout?: import("../domain/types").ProjectLayout | null }) => Promise<void>;
  createGoalTemplate: (name: string, kind: GoalKind, defaultActions?: Array<{ title: string; detail?: string }>) => Promise<string>;
  updateGoalTemplate: (templateId: string, changes: { name?: string; kind?: GoalKind; defaultActions?: Array<{ title: string; detail?: string }> }) => Promise<void>;
  setGoalStatus: (goalId: string, status: "active" | "paused" | "achieved" | "abandoned", reason?: string) => Promise<void>;
  setGoalVisibility: (goalId: string, visibility: "active" | "archived" | "trashed") => Promise<void>;
  setAreaVisibility: (areaId: string, visibility: "active" | "archived" | "trashed") => Promise<void>;
  setGoalTemplateVisibility: (templateId: string, visibility: "active" | "archived" | "trashed") => Promise<void>;
  setRecurringStatus: (templateId: string, status: "active" | "paused" | "archived") => Promise<void>;
  createRecurringAction: (input: NewRecurringActionInput) => Promise<string>;
  updateRecurringAction: (templateId: string, changes: Partial<NewRecurringActionInput>, updateFutureActions?: boolean) => Promise<void>;
  materializeRecurring: (today?: string) => Promise<void>;
  linkKnowledge: (knowledgeItemId: string, target: KnowledgeRelationTarget, meaning?: KnowledgeRelationMeaning, requireOpenAction?: boolean) => Promise<string>;
  triageExistingKnowledge: (inboxId: string, knowledgeId: string, goalId?: string, projectId?: string) => Promise<void>;
  unlinkKnowledge: (linkId: string) => Promise<void>;
  triageInboxIntent: (inboxItemId: string, intent: NewInboxTriageIntent) => Promise<void>;
  createProject: (input: NewProjectInput) => Promise<CreatedProjectReference>;
  setCommitmentStatus: (projectId: string, status: CommitmentStatus) => Promise<void>;
  setPrimaryCommitment: (projectId: string) => void;
  createLearningGoal: (input: NewLearningGoalInput) => Promise<void>;
  setLearningGoalStatus: (goalId: string, status: "draft" | "shaped" | "achieved" | "abandoned", reason?: string) => Promise<void>;
  capture: (content: string, kind?: InboxKind, idempotencyKey?: string) => Promise<InboxItem>;
  undoCapture: (id: string) => Promise<void>;
  resolveInbox: (id: string) => Promise<void>;
  triageInbox: (id: string, target: KnowledgeKind, title: string, detail: string, projectId?: string) => void;
  mergeInboxAction: (id:string, actionId:string, version:number, detail:string) => Promise<void>;
  setInboxStatus: (id: string, status: InboxStatus, snoozedUntil?: string, linkedActionId?: string) => Promise<void>;
  releaseDueInbox: (now?: Date) => Promise<void>;
  createKnowledge: (input: CreateKnowledgeInput) => Promise<string>;
  recordActionResult: (actionId: string, result: ActionResultInput) => Promise<string>;
  saveActionView: (view: import("../domain/savedActionViews").SavedActionView, expectedVersion: number) => Promise<void>;
  deleteActionView: (id: string, expectedVersion: number) => Promise<void>;
  updateKnowledge: (knowledgeId: string, changes: import("../domain/readingProgress").ReadingChanges & { kind?: KnowledgeKind; title?: string; detail?: string; sourceUrl?: string | null; resourceFormat?: "book" | null; resourceAuthor?: string | null; readingStatus?: ReadingStatus | null; goalIds?: string[]; removeLinkIds?: string[] }, expectedVersion?: number) => Promise<void>;
  setVisibility: (entityType: "project" | "knowledge", entityId: string, visibility: "active" | "archived" | "trashed") => Promise<void>;
  setAIProposal: (status: AppState["aiProposal"]) => Promise<void>;
  completeReview: (summary?: string, type?: "daily" | "weekly", answers?: Record<string, string | string[]>, templateVersion?: number, idempotencyKey?: string, metadata?: WeeklyReviewSaveMetadata) => Promise<boolean>;
  exportData: () => Promise<unknown>;
  reload: () => Promise<void>;
  resetDemo: () => void;
}

export const StoreContext = createContext<AppStore | null>(null);
