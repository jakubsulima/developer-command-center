import { ActionDecisionMenu } from "../components/ActionDecisionMenu";
import { usePreviewHistory } from "../hooks/usePreviewHistory";
import { t } from "../i18n/language";
import { useAuth } from "../auth/useAuth";
import { ActionFilterControl } from "../components/ActionFilterControl";
import { SavedActionViews } from "../components/SavedActionViews";
import { useWorkspaceClock } from "../hooks/useWorkspaceClock";
import { Archive, CalendarDays, Check, Eye, Filter, ListTodo, Pin, PinOff, RefreshCw, SkipForward, X } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { ActionStatusDialog, type ActionStatusTarget, type ProjectActionStatus } from "../components/ActionStatusControls";
import { ActionListRow } from "../components/ActionListRow";
import { AddMenu } from "../components/AddMenu";
import { actionPriorityMenuItems, changeActionPriority } from "../components/actionPriorityMenu";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { completeActionWithUndo } from "../components/completeActionWithUndo";
import { ActionResultDialog } from "../components/ActionResultDialog";
import { Modal } from "../components/Modal";
import { useActionFeedback } from "../components/action-feedback-context";
import { setStartPinWithUndo } from "../components/setStartPinWithUndo";
import { Badge, Button, EmptyState, Panel } from "../components/ui";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useActionVisibility } from "../hooks/useActionVisibility";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { actionListSortDirection, actionListSortValue, actionListViewLabels, actionScheduleSection, actionScheduleSections, matchesActionListFilter, type ActionListFilter, type ActionListView } from "../domain/actionsList";
import { actionStatusLabels, formatCount } from "../domain/labels";
import { resolveActionContext } from "../domain/actionContext";
import { locationAddress, readNavigationRestore } from "../domain/navigation";
import { localDateForTimeZone } from "../domain/activity";
import { isOpenAction } from "../domain/weeklyReview";
import { describeMutationError } from "../lib/mutationError";
import type { GoalAction } from "../domain/types";
import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { describeActionOccurrence, resolveCompactRoutineTitle } from "../domain/actionPresentation";
import { ActionPreview } from "../components/ActionPreview";
import { savedActionFilters, savedActionParams } from "../domain/savedActionViews";
import { ActionArchivePage } from "./ActionArchivePage";
import { actionArchivePath } from "../domain/routes";
import { ActionsListHeader, ActionsLoading } from "../components/ActionsLoading";

const actionStatusViews = ["open", "ready", "in_progress", "testing", "waiting", "blocked", "completed", "cancelled", "skipped"] as const satisfies readonly ActionListView[];
const actionScheduleViews = ["open", "today", "overdue", "unscheduled"] as const satisfies readonly ActionListView[];
const actionQuickViews = ["open", "today", "overdue"] as const satisfies readonly ActionScheduleView[];
type ActionStatusView = typeof actionStatusViews[number];
type ActionScheduleView = typeof actionScheduleViews[number];

const actionScheduleViewLabels: Record<ActionScheduleView, string> = {
  open: t("Wszystkie"),
  today: t("Na dziś lub przypięte"),
  overdue: t("Zaległe"),
  unscheduled: t("Bez terminu"),
};

function isActionScheduleView(view: ActionListView): view is ActionScheduleView {
  return actionScheduleViews.includes(view as ActionScheduleView);
}

function readActionSelection(params: URLSearchParams) {
  const { view, priority, schedule, projectId, goalId } = savedActionFilters(params);
  const status: ActionStatusView = isActionScheduleView(view) ? "open" : view;
  const date: ActionScheduleView = schedule ?? (isActionScheduleView(view) ? view : "open");
  const count = Number(Boolean(priority)) + Number(status !== "open") + Number(date !== "open") + Number(Boolean(projectId)) + Number(Boolean(goalId));
  return { view, priority, status, date, projectId, goalId, count };
}

function setScheduleParam(params: URLSearchParams, schedule: ActionScheduleView) {
  if (isActionScheduleView(savedActionFilters(params).view)) params.delete("view");
  if (schedule === "open") params.delete("schedule"); else params.set("schedule", schedule);
}

function clearFilterParams(params: URLSearchParams) {
  for (const name of ["view", "priority", "schedule", "project", "goal"]) params.delete(name);
}

function restoreActionParams(params: URLSearchParams, key: string) {
  try {
    const stored = new URLSearchParams(localStorage.getItem(key) ?? "");
    const next = new URLSearchParams(params);
    savedActionParams(savedActionFilters(stored)).forEach((value, name) => next.set(name, value));
    return next;
  } catch {
    return params;
  }
}

function filterLabel(value: string, kind: "project" | "goal", state: ReturnType<typeof useStore>["state"]) {
  if (kind === "project") return state.areas.find((area) => area.id === value)?.name ?? t("Nieaktualny Projekt");
  return state.goals.find((goal) => goal.id === value)?.title ?? t("Nieaktualna grupa");
}

function compactContextLabel(context: ReturnType<typeof resolveActionContext>) {
  if (context.kind === "goal") return context.name ? t("Grupa: {0}", context.name) : t("Grupa działań");
  if (context.kind === "project") return context.name ? t("Projekt: {0}", context.name) : t("Projekt");
  if (context.kind === "missing-project") return t("Projekt niedostępny");
  return t("Samodzielne działanie");
}

function resultCountLabel(count: number, view: ActionListView) {
  if (view === "open") return formatCount(count, t("otwarte działanie"), t("otwarte działania"), t("otwartych działań"));
  if (view === "ready") return formatCount(count, t("działanie do zrobienia"), t("działania do zrobienia"), t("działań do zrobienia"));
  if (view === "in_progress") return formatCount(count, t("działanie w toku"), t("działania w toku"), t("działań w toku"));
  if (view === "testing") return formatCount(count, t("testowane działanie"), t("testowane działania"), t("testowanych działań"));
  if (view === "today") return formatCount(count, t("działanie na dziś"), t("działania na dziś"), t("działań na dziś"));
  if (view === "overdue") return formatCount(count, t("zaległe działanie"), t("zaległe działania"), t("zaległych działań"));
  if (view === "unscheduled") return formatCount(count, t("działanie bez terminu"), t("działania bez terminu"), t("działań bez terminu"));
  if (view === "blocked") return formatCount(count, t("zablokowane działanie"), t("zablokowane działania"), t("zablokowanych działań"));
  if (view === "waiting") return formatCount(count, t("blokada do sprawdzenia"), t("blokady do sprawdzenia"), t("blokad do sprawdzenia"));
  if (view === "completed") return formatCount(count, t("ukończone działanie"), t("ukończone działania"), t("ukończonych działań"));
  if (view === "cancelled") return formatCount(count, t("anulowane działanie"), t("anulowane działania"), t("anulowanych działań"));
  return formatCount(count, t("pominięte działanie"), t("pominięte działania"), t("pominiętych działań"));
}

type ActionsGroup = { key: string; label?: string; items: GoalAction[] };
type OverdueOperation = "reschedule" | "skip";
type OverdueSelection = { scope: string; ids: Set<string> };
type OverdueDialog = { operation: OverdueOperation; count: number; date: string; failures?: { succeeded: number; items: string[] } };

function canSkipOverdueOccurrence(action: GoalAction, today: string) {
  return Boolean(action.recurringTemplateId && action.occurrenceDate && action.occurrenceDate < today);
}

function groupOpenActions(items: GoalAction[], view: ActionListView, today: string): ActionsGroup[] {
  if (view !== "open") return [{ key: view, items }];
  const labels = {
    overdue: t("Zaległe"), today: t("Dzisiaj"), pinned: t("Przypięte do Startu"),
    upcoming: t("Nadchodzące"), unscheduled: t("Bez terminu")
  };
  return actionScheduleSections.map((key) => ({
    key, label: labels[key], items: items.filter((action) => actionScheduleSection(action, today) === key)
  })).filter((group) => group.items.length > 0);
}

// The last row in a section moves together with its heading.
function actionMoveTarget(row: HTMLElement) {
  return row.parentElement?.childElementCount === 1 ? row.closest(".actions-group") : row;
}

function animateActionList(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions = {}) {
  const animation = element.animate?.(frames, { duration: 260, easing: "ease-in-out", ...options });
  if (!animation) return;
  // WebKit can count time spent rendering the list against the animation before its first paint.
  animation.pause();
  animation.currentTime = 0;
  requestAnimationFrame(() => {
    if (element.isConnected) animation.play();
    else animation.cancel();
  });
}

function highlightNavigationCard(target: HTMLElement) {
  function clear() {
    window.clearTimeout(timeout);
    target.removeEventListener("blur", clear);
    target.classList.remove("navigation-card-highlight");
  }
  target.classList.add("navigation-card-highlight");
  target.addEventListener("blur", clear);
  const timeout = window.setTimeout(clear, 1400);
  return clear;
}

export function ActionsPage() {
  const [params] = useSearchParams();
  return params.get("view") === "archived" ? <ActionArchivePage /> : <ActiveActionsPage />;
}

function ActiveActionsPage() {
  const desktop = useDesktopLayout();
  const { user } = useAuth();
  const { state, mode, loading, updateAction, setActionStatus, undoActionCompletion } = useStore();
  const [createdItems, setCreatedItems] = useState<{ workspaceId: string | undefined; ids: string[] }>({ workspaceId: state.workspaceId, ids: [] });
  useEffect(() => {
    const receive = (event: Event) => {
      const { id, mode: createdMode } = (event as CustomEvent<{ id: string; mode: string }>).detail;
      if (createdMode === "action") setCreatedItems((current) => ({ workspaceId: state.workspaceId, ids: [...(current.workspaceId === state.workspaceId ? current.ids : []), id] }));
    };
    window.addEventListener("creation:succeeded", receive);
    return () => window.removeEventListener("creation:succeeded", receive);
  }, [state.workspaceId]);
  const [urlParams, setParams] = useSearchParams();
  const location = useLocation();
  const preferenceKey = user && (state.workspaceId || mode === "demo")
    ? `command-actions-filters:${user.id}:${state.workspaceId ?? "demo-workspace"}`
    : undefined;
  const restoreFilters = Boolean(preferenceKey) && !location.state?.actionsFiltersResolved
    && !["view", "priority", "schedule", "project", "goal", "highlight", "preview"].some((name) => urlParams.has(name));
  const params = useMemo(() => restoreFilters && preferenceKey ? restoreActionParams(urlParams, preferenceKey) : urlParams, [preferenceKey, restoreFilters, urlParams]);
  useEffect(() => {
    if (restoreFilters) setParams(params, { replace: true, state: { ...location.state, actionsFiltersResolved: true } });
  }, [location.state, params, restoreFilters, setParams]);
  const queryClient = useQueryClient();
  const { notifyActionStatus, notifyUndo, notifySuccess } = useActionFeedback();
  const mutation = useKeyedMutation();
  const visibility = useActionVisibility();
  const [scheduleTarget, setScheduleTarget] = useState<GoalAction>();
  const [statusTarget, setStatusTarget] = useState<ActionStatusTarget>();
  const [resultActionId, setResultActionId] = useState<string>();
  const [focusRequest, setFocusRequest] = useState<{ actionId: string; reveal?: boolean }>();
  const [selection, setSelection] = useState<OverdueSelection>();
  const [overdueDialog, setOverdueDialog] = useState<OverdueDialog>();
  const [savingOverdue, setSavingOverdue] = useState(false);
  const savingOverdueRef = useRef(false);
  const selectionToggleRef = useRef<HTMLButtonElement>(null);
  const clearHighlight = useRef<(() => void) | undefined>(undefined);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  // A workspace refresh can drop completed actions before the paged list catches up.
  // Ignore only pre-toggle versions so undo and later edits remain visible.
  const [hiddenVersions, setHiddenVersions] = useState(() => new Map<string, number>());
  const pendingRestore = useRef<string | null>(null);
  const pendingCollapse = useRef<{ container: Element; neighbor: Element; height: number; moving: boolean; edge: "marginTop" | "marginBottom" } | null>(null);
  useLayoutEffect(() => {
    const collapse = pendingCollapse.current;
    pendingCollapse.current = null;
    if (!collapse || !collapse.neighbor.isConnected) return;
    const { container, neighbor, height, edge } = collapse;
    const removedHeight = height - container.getBoundingClientRect().height;
    if (removedHeight <= 0) return;
    // Keep other gaps closing independently and carry momentum when a moving row disappears.
    const easing = collapse.moving ? "cubic-bezier(.33,.3,.45,1)" : "ease-in-out";
    animateActionList(neighbor,
      [{ [edge]: `${removedHeight}px` }, { [edge]: "0px" }],
      { id: "action-move", composite: "add", easing }
    );
  }, [hiddenVersions]);
  const focusAfterMutation = useRef<{ actionId: string; neighborIds: string[]; scope: string; mutationKey: string } | undefined>(undefined);
  const { view, priority, status: statusView, date: scheduleView, projectId, goalId, count: filterCount } = readActionSelection(params);
  const [filterDraft, setFilterDraft] = useState<{ baseQuery: string; params: URLSearchParams }>();
  const query = params.toString();
  const draft = filterDraft?.baseQuery === query ? filterDraft.params : undefined;
  const draftSelection = readActionSelection(draft ?? params);
  const now = useWorkspaceClock();
  const today = localDateForTimeZone(now, state.workspaceTimezone);
  const selectionScope = JSON.stringify([user?.id, state.workspaceId, view, priority, scheduleView, projectId, goalId, today]);
  const actionFilter = useMemo<ActionListFilter>(() => ({ view, priority, schedule: scheduleView === "open" ? undefined : scheduleView, projectId, goalId, today }), [goalId, priority, projectId, today, view, scheduleView]);
  const actionsPage = useWorkspaceInfinitePage<GoalAction>("actions", 30, { actionFilter });
  const highlightId = params.get("highlight") || undefined;
  const highlightQuery = useQuery({
    queryKey: ["actions-highlight", mode, state.workspaceId, highlightId],
    enabled: !loading && Boolean(highlightId && (mode === "demo" || state.workspaceId)),
    queryFn: async () => mode === "demo" ? state.actions.find((action) => action.id === highlightId) : createSupabaseWorkspaceRepository().loadAction(highlightId!, state.workspaceId),
  });
  const highlightedAction = highlightId ? state.actions.find((action) => action.id === highlightId) ?? highlightQuery.data : undefined;
  const pageItems = actionsPage.data?.items ?? [];
  const justCreated = createdItems.workspaceId === state.workspaceId ? state.actions.filter((action) => createdItems.ids.includes(action.id)) : [];
  const pagedIds = new Set(pageItems.map((action) => action.id));
  const extraItems = [highlightedAction, ...justCreated].filter((action): action is GoalAction => Boolean(action && !pagedIds.has(action.id)));
  const items = [...new Map([...extraItems, ...pageItems].map((action) => [action.id, action])).values()]
    .map((item) => {
      const current = state.actions.find((action) => action.id === item.id);
      return current && current.version >= item.version ? current : item;
    })
    .filter((item) => item.version > (hiddenVersions.get(item.id) ?? -1) && matchesActionListFilter(state, item, actionFilter));
  if (extraItems.length && actionListSortDirection(view) === "asc") {
    const sortFilter = { ...actionFilter, today };
    items.sort((left, right) => actionListSortValue(left, sortFilter).localeCompare(actionListSortValue(right, sortFilter)));
  }
  const hasFilters = filterCount > 0;
  const listView = view === "open" ? scheduleView : view;
  const groupView = scheduleView === "today" ? listView : view;
  const groupedItems = groupOpenActions(items, groupView, today);
  const pending = !items.length && (loading || actionsPage.isPending);
  const orderedItems = groupedItems.flatMap((group) => group.items);
  useLayoutEffect(() => {
    const id = pendingRestore.current;
    const row = id && rowRefs.current.get(id);
    if (!row) return;
    pendingRestore.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const restored = actionMoveTarget(row);
    const container = restored?.parentElement;
    if (!restored || !container) return;
    const height = restored.getBoundingClientRect().height;
    // A grid track cannot shrink below zero, so close the gap on its neighbor.
    const neighbor = restored.nextElementSibling ?? restored.previousElementSibling;
    const gap = parseFloat(getComputedStyle(container).rowGap);
    if (neighbor && gap) {
      const edge = restored.nextElementSibling ? "marginTop" : "marginBottom";
      animateActionList(neighbor, [{ [edge]: `-${gap}px` }, { [edge]: "0px" }], { composite: "add" });
    }
    animateActionList(restored, [
      { marginBottom: `-${height}px`, clipPath: "inset(0 0 100%)", opacity: 0 },
      { marginBottom: "0px", clipPath: "inset(0)", opacity: 1 }
    ]);
  }, [orderedItems]);
  const overdueItems = scheduleView === "overdue" ? items.filter(isOpenAction) : [];
  const activeSelection = selection?.scope === selectionScope ? selection : undefined;
  const selectedItems = overdueItems.filter((action) => action.status !== "blocked" && activeSelection?.ids.has(action.id));
  const selectedOccurrences = selectedItems.filter((action) => canSkipOverdueOccurrence(action, today));
  const selectedItemsBusy = selectedItems.some((action) => mutation.isBusy(`actions-status:${action.id}`) || mutation.isBusy(`actions-pin:${action.id}`) || mutation.isBusy(`action-priority:${action.id}`));
  const dialog = activeSelection ? overdueDialog : undefined;
  const previewId = params.get("preview");
  const previewAction = items.find((action) => action.id === previewId)
    ?? state.actions.find((action) => action.id === previewId && matchesActionListFilter(state, action, actionFilter));
  const { openPreview, closePreview } = usePreviewHistory(id =>
    rowRefs.current.get(id)?.querySelector<HTMLElement>(".action-list-row-title"));

  const restoringList = useEffectEvent(() =>
    Boolean(location.state?.navigationRestore || readNavigationRestore(locationAddress(location))));

  useEffect(() => {
    if (!highlightId || restoringList()) return;
    setFocusRequest({ actionId: highlightId, reveal: true });
    return () => clearHighlight.current?.();
  }, [highlightId]);

  useEffect(() => {
    setSelection((current) => current?.scope === selectionScope ? current : undefined);
    setOverdueDialog(undefined);
  }, [selectionScope]);

  useEffect(() => {
    const pending = focusAfterMutation.current;
    if (!pending || statusTarget || actionsPage.isPending) return;
    if (pending.scope !== selectionScope) {
      focusAfterMutation.current = undefined;
      return;
    }
    if (orderedItems.some((item) => item.id === pending.actionId)) {
      if (!mutation.isBusy(pending.mutationKey) && !visibility.isBusy(pending.mutationKey)) focusAfterMutation.current = undefined;
      return;
    }
    focusAfterMutation.current = undefined;
    if (pending.actionId === previewId) closePreview();
    if (document.activeElement !== document.body) return;
    const neighbor = pending.neighborIds.map((id) => rowRefs.current.get(id)).find(Boolean);
    const target = neighbor ?? document.querySelector<HTMLElement>("[data-actions-empty]");
    target?.focus({ preventScroll: true });
  }, [actionsPage.isPending, closePreview, mutation, orderedItems, previewId, selectionScope, statusTarget, visibility]);

  useEffect(() => {
    const row = focusRequest && rowRefs.current.get(focusRequest.actionId);
    if (!row) return;
    setFocusRequest(undefined);
    requestAnimationFrame(() => {
      if (!row.isConnected) return;
      row.focus({ preventScroll: true });
      if (focusRequest.reveal) {
        row.scrollIntoView?.({ block: "nearest" });
        clearHighlight.current = highlightNavigationCard(row);
      }
    });
  }, [focusRequest, orderedItems]);

  const applyFilters = (next: URLSearchParams) => {
    try {
      if (preferenceKey) localStorage.setItem(preferenceKey, savedActionParams(savedActionFilters(next)).toString());
    } catch { /* The current URL still tracks the filters. */ }
    setParams(next, { state: { ...location.state, actionsFiltersResolved: true } });
  };

  const updateDraft = (update: (next: URLSearchParams) => void) => setFilterDraft((current) => {
    if (!current) return current;
    const next = new URLSearchParams(current.params);
    update(next);
    return { ...current, params: next };
  });

  const setContextFilter = (name: "project" | "goal", value: string) => updateDraft((next) => {
    if (value) next.set(name, value); else next.delete(name);
  });

  const setStatusView = (nextView: ActionStatusView) => updateDraft((next) => {
    const schedule = readActionSelection(next).date;
    if (schedule !== "open") next.set("schedule", schedule);
    if (nextView === "open") next.delete("view"); else next.set("view", nextView);
  });

  const setScheduleView = (nextView: ActionScheduleView) => {
    const next = new URLSearchParams(params);
    setScheduleParam(next, nextView);
    applyFilters(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams(params);
    clearFilterParams(next);
    applyFilters(next);
  };

  const showOpenActions = () => {
    const next = new URLSearchParams(params);
    next.delete("view");
    next.delete("schedule");
    applyFilters(next);
  };

  const refreshActions = () => queryClient.invalidateQueries({ queryKey: ["workspace-page", "actions"] });
  const rememberFocus = (action: GoalAction, mutationKey: string) => {
    const index = orderedItems.findIndex((item) => item.id === action.id);
    if (index < 0) return;
    const neighborIds = [orderedItems[index + 1], orderedItems[index - 1]].flatMap((neighbor) => neighbor ? [neighbor.id] : []);
    focusAfterMutation.current = { actionId: action.id, neighborIds, scope: selectionScope, mutationKey };
  };

  const restoreAction = async (id: string, undo: () => Promise<void>) => {
    if (!rowRefs.current.has(id)) pendingRestore.current = id;
    try {
      await undo();
    } catch (error) {
      if (pendingRestore.current === id) pendingRestore.current = null;
      throw error;
    }
  };

  const changeActionStatus = async (action: GoalAction, status: ProjectActionStatus, blocker?: string, reviewOn?: string | null) => {
    if (status === "completed") return completeAction(action);
    const previous = { status: action.status, blocker: action.blocker, reviewOn: action.reviewOn };
    const key = `actions-status:${action.id}`;
    return mutation.run(key, async () => {
      rememberFocus(action, key);
      await setActionStatus(action.id, status, blocker, action.version, reviewOn);
      await refreshActions();
      notifyActionStatus({ status, message: t("Status zmieniono na „{0}”.", actionStatusLabels[status]), undo: async () => {
        await restoreAction(action.id, () => setActionStatus(action.id, previous.status, previous.blocker, action.version + 1, previous.reviewOn ?? null));
        await refreshActions();
        setFocusRequest({ actionId: action.id });
      }});
    });
  };
  const completeAction = (action: GoalAction) => {
    const key = `actions-status:${action.id}`;
    return mutation.run(key, () => {
      rememberFocus(action, key);
      return completeActionWithUndo({
        action,
        setActionStatus,
        undoActionCompletion: input => restoreAction(action.id, () => undoActionCompletion(input)),
        notifyActionStatus,
        hasResult: state.knowledgeLinks.some((link) => link.actionId === action.id && link.meaning === "result"),
        onAddResult: () => setResultActionId(action.id),
      });
    });
  };

  const toggleCompletion = async (action: GoalAction) => {
    const row = rowRefs.current.get(action.id);
    if (row && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const removed = actionMoveTarget(row);
      const container = removed?.parentElement;
      const neighbor = removed?.nextElementSibling ?? removed?.previousElementSibling;
      if (container && neighbor) {
        pendingCollapse.current = {
          container, neighbor, height: container.getBoundingClientRect().height,
          moving: removed.getAnimations?.({ subtree: true }).some(animation => animation.id === "action-move") ?? false,
          edge: removed.nextElementSibling ? "marginTop" : "marginBottom"
        };
      }
    }
    setHiddenVersions(previous => new Map(previous).set(action.id, action.version));
    const saved = action.status === "completed" ? await changeActionStatus(action, "ready") : await completeAction(action);
    if (!saved) {
      setHiddenVersions(previous => {
        const next = new Map(previous);
        next.delete(action.id);
        return next;
      });
    }
  };

  const changePin = async (action: GoalAction, trigger: HTMLButtonElement) => {
    const restoreFocus = document.activeElement === trigger;
    const pinned = !action.pinnedToToday;
    const staysInList = matchesActionListFilter(state, { ...action, pinnedToToday: pinned }, actionFilter);
    const key = `actions-pin:${action.id}`;
    await mutation.run(key, async () => {
      if (!staysInList) rememberFocus(action, key);
      await setStartPinWithUndo(action, pinned, async (...args) => {
        try {
          await updateAction(...args);
        } finally {
          await refreshActions();
        }
      }, notifyUndo);
    });
    if (restoreFocus && staysInList) requestAnimationFrame(() => {
      if (document.activeElement !== document.body && document.activeElement !== trigger) return;
      rowRefs.current.get(action.id)?.querySelector<HTMLButtonElement>(".actions-row-pin")?.focus();
    });
  };

  const toggleSelection = () => {
    setSelection(activeSelection ? undefined : { scope: selectionScope, ids: new Set() });
  };

  const toggleSelectedAction = (actionId: string) => {
    setSelection((current) => {
      if (!current || current.scope !== selectionScope) return current;
      const ids = new Set(current.ids);
      if (ids.has(actionId)) ids.delete(actionId); else ids.add(actionId);
      return { ...current, ids };
    });
  };

  const openOverdueDialog = (operation: OverdueOperation) => {
    setOverdueDialog({ operation, count: operation === "skip" ? selectedOccurrences.length : selectedItems.length, date: today });
  };

  const saveOverdue = async () => {
    if (!dialog || savingOverdueRef.current || selectedItemsBusy) return;
    const { operation, date } = dialog;
    const targets = operation === "skip" ? selectedOccurrences : selectedItems;
    if (!targets.length || (operation === "reschedule" && (!date || date < today))) return;

    savingOverdueRef.current = true;
    setSavingOverdue(true);
    const succeeded = new Set<string>();
    const failures: string[] = [];
    try {
      for (const action of targets) {
        try {
          if (operation === "skip") await setActionStatus(action.id, "skipped", undefined, action.version);
          else await updateAction(action.id, { scheduledFor: date }, action.version);
          succeeded.add(action.id);
        } catch (error) {
          failures.push(`${action.title} — ${describeMutationError(error)}`);
        }
      }
      await refreshActions();
      setSelection((current) => current?.scope === selectionScope
        ? { ...current, ids: new Set([...current.ids].filter((id) => !succeeded.has(id))) }
        : current);
      if (failures.length) {
        setOverdueDialog((current) => current === dialog
          ? { ...dialog, count: failures.length, failures: { succeeded: succeeded.size, items: failures } }
          : current);
      } else {
        if (operation === "skip") {
          notifyActionStatus({
            status: "skipped",
            event: "saved",
            message: t("Pominięto {0}.", formatCount(succeeded.size, t("wystąpienie rutyny"), t("wystąpienia rutyn"), t("wystąpień rutyn"))),
          });
        } else {
          notifySuccess(t("Zmieniono termin dla {0}.", formatCount(succeeded.size, t("działania"), t("działań"), t("działań"))));
        }
        setOverdueDialog((current) => current === dialog ? undefined : current);
        requestAnimationFrame(() => {
          const target = selectionToggleRef.current ?? document.querySelector<HTMLElement>("[data-actions-empty]");
          target?.focus({ preventScroll: true });
        });
      }
    } finally {
      savingOverdueRef.current = false;
      setSavingOverdue(false);
    }
  };

  const retry = () => void actionsPage.refetch();
  const listAddress = locationAddress(location);
  const rowNavigation = { breadcrumbs: [{ label: t("Działania"), to: listAddress }], returnTo: listAddress, returnLabel: t("Wszystkie Działania") };

  return (
    <AppShell addAction={{ label: t("Dodaj Działanie"), shortLabel: t("Działanie"), ariaLabel: t("Dodaj nowe Działanie"), quickAdd: { mode: "action", pinnedToToday: false, draftKey: "actions-list" } }}>
      <PageHeading mobileTitle={t("Działania")} title={t("Działania")} className="actions-page-heading" action={
        <Link className="button button-ghost actions-archive-link" aria-label={t("Archiwum Działań")} to={actionArchivePath}><Archive aria-hidden="true" /><span>{t("Archiwum")}</span></Link>
      } />
      <section className="actions-toolbar" aria-label={t("Filtry Działań")}>
        <div className="actions-toolbar-topline">
          <div className="actions-view-tabs" role="group" aria-label={t("Szybkie widoki Działań")}>
            {actionQuickViews.map((option) => (
              <button key={option} type="button" aria-pressed={scheduleView === option} onClick={() => setScheduleView(option)}>
                {option === "open" && statusView === "open" ? t("Otwarte") : actionScheduleViewLabels[option]}
              </button>
            ))}
          </div>
          <ActionFilterControl inline ariaLabel={hasFilters ? t("Filtry Działań, aktywne: {0}", filterCount) : t("Filtry Działań")} active={hasFilters} open={Boolean(draft)}
            onOpenChange={(open) => setFilterDraft(open ? { baseQuery: query, params } : undefined)}
            footer={<>
              <Button variant="ghost" disabled={!draftSelection.count} onClick={() => updateDraft(clearFilterParams)}>{t("Wyczyść")}</Button>
              <Button variant="primary" onClick={() => { if (draft && draft.toString() !== query) applyFilters(draft); setFilterDraft(undefined); }}>{t("Pokaż wyniki")}</Button>
            </>}>
            <label className="actions-filter-field">
              <span>Status</span>
              <select aria-label={t("Status Działań")} value={draftSelection.status} onChange={(event) => setStatusView(event.target.value as ActionStatusView)}>
                {actionStatusViews.map((option) => <option key={option} value={option}>{actionListViewLabels[option]}</option>)}
              </select>
            </label>
            <div className="action-filter-group" role="group" aria-label={t("Termin Działań")}>
              <h3>{t("Termin i przypięcie do Startu")}</h3>
              <div className="action-filter-options">
                {actionScheduleViews.map((option) => <button key={option} className="action-filter-option" type="button" aria-pressed={draftSelection.date === option} onClick={() => updateDraft((next) => setScheduleParam(next, option))}>
                  <span className="action-filter-option-icon" aria-hidden="true">{draftSelection.date === option ? <Check /> : null}</span>
                  <span>{actionScheduleViewLabels[option]}</span>
                </button>)}
              </div>
            </div>
            <button type="button" className="action-filter-option" aria-pressed={Boolean(draftSelection.priority)}
              onClick={() => updateDraft(next => draftSelection.priority ? next.delete("priority") : next.set("priority", "high"))}>
              <span className="action-filter-option-icon" aria-hidden="true">{draftSelection.priority && <Check />}</span>
              {t("Tylko wysoki priorytet")}
            </button>
            <div className="actions-filter-context">
              <label className="actions-filter-field"><span>{t("Projekt")}</span><select aria-label={t("Filtr Projektu")} value={draftSelection.projectId ?? ""} onChange={(event) => setContextFilter("project", event.target.value)}>
                <option value="">{t("Wszystkie projekty")}</option>{state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
              </select></label>
              <label className="actions-filter-field"><span>{t("Grupa działań")}</span><select aria-label={t("Filtr grupy")} value={draftSelection.goalId ?? ""} onChange={(event) => setContextFilter("goal", event.target.value)}>
                <option value="">{t("Wszystkie grupy")}</option>{state.goals.filter((goal) => goal.visibility === "active").map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
              </select></label>
            </div>
            <SavedActionViews params={draft ?? params} onApply={(next) => {
              applyFilters(next);
              setFilterDraft(undefined);
            }} />
          </ActionFilterControl>
        </div>
        {hasFilters ? <div className="actions-active-filters" aria-label={t("Aktywne filtry")}><Filter />{priority && <Badge>{t("Tylko wysoki priorytet")}</Badge>}{view !== "open" ? <Badge>{actionListViewLabels[view]}</Badge> : null}{scheduleView !== "open" && scheduleView !== view ? <Badge>{actionScheduleViewLabels[scheduleView]}</Badge> : null}{projectId ? <Badge>{filterLabel(projectId, "project", state)}</Badge> : null}{goalId ? <Badge>{filterLabel(goalId, "goal", state)}</Badge> : null}<Button variant="ghost" onClick={clearFilters}><X />{t("Wyczyść filtry")}</Button></div> : null}
        <div className="actions-results-summary" aria-live="polite"><span>{pending ? t("Ładowanie Działań…") : resultCountLabel(items.length, listView)}</span>{projectId && goalId ? <small>{t("Projekt i grupa muszą pasować jednocześnie.")}</small> : null}</div>
      </section>

      <div className={`actions-workspace${previewAction ? " has-preview" : ""}${activeSelection ? " actions-selecting" : ""}`} onKeyDown={(event) => {
        if (event.key === "Escape" && previewAction && !document.querySelector('[aria-modal="true"]')) {
          event.preventDefault();
          closePreview();
        }
      }}>
      <div className="actions-collection">
      {overdueItems.length || savingOverdue ? <div className="actions-overdue-toolbar" role="group" aria-label={t("Operacje na zaległych działaniach")}>
        <button className="button button-ghost" ref={selectionToggleRef} type="button" aria-pressed={Boolean(activeSelection)} disabled={savingOverdue} onClick={toggleSelection}>{t("Zaznacz działania")}</button>
        {activeSelection ? <>
          <span className="actions-selection-count" aria-live="polite">{t("Zaznaczono")}{" "}{selectedItems.length}</span>
          <Button type="button" disabled={savingOverdue || !selectedItems.length || selectedItemsBusy} onClick={() => openOverdueDialog("reschedule")}><CalendarDays aria-hidden="true" />{t("Zmień termin")}</Button>
          {selectedOccurrences.length ? <Button type="button" disabled={savingOverdue || selectedItemsBusy} onClick={() => openOverdueDialog("skip")}><SkipForward aria-hidden="true" />{t("Pomiń wystąpienia")}</Button> : null}
          {overdueItems.some((action) => action.status === "blocked") ? <small className="actions-selection-help">{t("Działania z blokadą można zaznaczyć po odblokowaniu.")}</small> : null}
        </> : null}
      </div> : null}
      {items.length ? <ActionsListHeader /> : null}
      {pending && <ActionsLoading grouped={groupView === "open"} overdue={scheduleView === "overdue"} />}
      {actionsPage.isError ? <Panel className="actions-error" role="alert"><RefreshCw /><div><strong>{t("Nie udało się pobrać Działań.")}</strong><p>{t("Spróbuj ponownie; bieżące filtry pozostaną zachowane.")}</p></div><Button onClick={retry}>{t("Spróbuj ponownie")}</Button></Panel> : null}
      {!pending && !actionsPage.isError && items.length === 0 ? <div data-actions-empty tabIndex={-1}><EmptyState icon={<ListTodo />} title={view === "waiting" ? t("Nic nie wymaga dziś sprawdzenia") : listView === "overdue" ? t("Brak zaległych Działań") : statusView !== "open" ? t("Brak Działań: {0}", actionListViewLabels[statusView]) : hasFilters ? t("Brak Działań dla tych filtrów") : t("Brak otwartych Działań")} detail={view === "waiting" ? t("Zablokowane Działania bez daty nadal znajdziesz w widoku Zablokowane.") : hasFilters ? t("Zmień termin, projekt lub grupę działań albo wyczyść filtry.") : statusView === "open" ? t("Dodaj pierwszy konkretny krok, aby pojawił się na tej liście.") : t("Wybierz inny status Działań.")} action={statusView !== "open" ? <Button onClick={showOpenActions}>{t("Przejdź do otwartych")}</Button> : hasFilters ? <Button onClick={clearFilters}><X />{t("Wyczyść filtry")}</Button> : undefined} /></div> : null}
      {items.length ? <div className="actions-groups" aria-label={t("Lista: {0}", actionListViewLabels[listView])}>
        {groupedItems.map((group) => <section className="actions-group" key={group.key} data-schedule-group={group.label ? group.key : undefined} aria-label={group.label}>{group.label ? <h2><span>{group.label}</span><small>{group.items.length}</small></h2> : null}<div className="actions-list workspace-list" role="list">
        {group.items.map((action) => {
          const context = resolveActionContext(action, state);
          const statusKey = `actions-status:${action.id}`;
          const pinKey = `actions-pin:${action.id}`;
          const priorityKey = `action-priority:${action.id}`;
          const pinError = mutation.error(pinKey);
          const priorityError = mutation.error(priorityKey);
          const archiveError = visibility.error(action.id);
          const error = archiveError ?? priorityError ?? pinError ?? mutation.error(statusKey);
          const busy = savingOverdue || mutation.isBusy(statusKey) || mutation.isBusy(pinKey) || mutation.isBusy(priorityKey) || visibility.isBusy(action.id);
          const pinnable = (isOpenAction(action) && action.status !== "blocked") || action.pinnedToToday;
          const selectable = Boolean(activeSelection && isOpenAction(action));
          const occurrence = selectable ? describeActionOccurrence(action) : undefined;
          const selectionLabel = t("Zaznacz: {0}{1}", action.title, occurrence ? `, ${occurrence}` : "");
          const pinLabel = action.pinnedToToday ? t("Odepnij od Startu") : t("Przypnij do Startu");
          const openStatus = () => setStatusTarget({ action, menu: true });
          return <ActionListRow as="section" role="listitem" key={action.id} action={action} navigation={rowNavigation}
            ref={(node) => { if (node) rowRefs.current.set(action.id, node); else rowRefs.current.delete(action.id); }}
            className="actions-list-row"
            data-preview-selected={previewAction?.id === action.id || undefined}
            timeZone={state.workspaceTimezone} today={today} routineTitle={resolveCompactRoutineTitle(action, state.recurringActionTemplates)}
            showUnscheduled={!desktop || group.key !== "unscheduled"} showPin={!group.label || group.key !== "pinned"} showPriority
            busy={busy} onOpenStatus={openStatus}
            onToggleComplete={() => void toggleCompletion(action)}
            tools={<>
              {selectable ? <label className="actions-row-checkbox">
                <input type="checkbox" aria-label={selectionLabel} checked={action.status !== "blocked" && (activeSelection?.ids.has(action.id) ?? false)} disabled={busy || action.status === "blocked"} onChange={() => toggleSelectedAction(action.id)} />
              </label> : null}
              <button type="button" className="icon-button action-preview-trigger" aria-label={t("Podejrzyj działanie: {0}", action.title)}
                aria-expanded={previewAction?.id === action.id} title={t("Podgląd")} onClick={event => openPreview(action, event.currentTarget)}>
                <Eye aria-hidden="true" />
              </button>
              {pinnable ? <button className="icon-button actions-row-pin" type="button" aria-label={`${pinLabel}: ${action.title}`} title={pinLabel} data-pinned={action.pinnedToToday || undefined} disabled={busy} onClick={(event) => void changePin(action, event.currentTarget)}>
                {action.pinnedToToday ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
              </button> : null}
              <AddMenu iconOnly label={t("Opcje działania")} ariaLabel={t("Opcje działania: {0}", action.title)} disabled={busy}
                items={[
                  { label: t("Zmień status"), icon: <RefreshCw aria-hidden="true" />, onClick: openStatus },
                  ...(isOpenAction(action) ? [{ label: t("Zmień termin"), icon: <CalendarDays aria-hidden="true" />, onClick: () => setScheduleTarget(action) }] : []),
                  ...actionPriorityMenuItems(action, (value) => void changeActionPriority(action, value, async (...args) => {
                    if (priority) rememberFocus(action, priorityKey);
                    await updateAction(...args);
                    await refreshActions();
                  }, mutation.run)),
                  { label: t("Archiwizuj"), icon: <Archive aria-hidden="true" />, onClick: () => void visibility.change(action, "archived", () => rememberFocus(action, action.id)) }
                ]} />
            </>}
            context={context.kind === "standalone" ? undefined : { label: compactContextLabel(context), to: context.to === "/" ? undefined : context.to }}>
            {error ? <span className="inline-mutation-error" role="alert">{error} <button type="button" disabled={busy} onClick={(event) => {
              if (archiveError) void visibility.retry(action, () => rememberFocus(action, action.id));
              else if (!priorityError && pinError) void changePin(action, event.currentTarget);
              else void mutation.retry(priorityError ? priorityKey : statusKey)?.();
            }}>{t("Spróbuj ponownie")}</button></span> : null}
          </ActionListRow>;
        })}
      </div></section>)}</div> : null}
      {items.length && actionsPage.hasNextPage ? <div className="list-pagination"><Button loading={actionsPage.isFetchingNextPage} onClick={() => void actionsPage.fetchNextPage()}>{t("Pokaż więcej")}</Button></div> : null}
      {items.length && actionsPage.data && !actionsPage.hasNextPage ? <p className="muted-copy list-end">{t("To wszystkie Działania w tym widoku.")}</p> : null}
      </div>
      {previewAction ? <ActionPreview action={previewAction} today={today} returnTo={listAddress} busy={savingOverdue || mutation.isBusy(`actions-status:${previewAction.id}`) || mutation.isBusy(`actions-pin:${previewAction.id}`)} error={mutation.error(`actions-status:${previewAction.id}`)} onClose={closePreview} onOpenStatus={() => setStatusTarget({ action: previewAction })} onReopen={() => void changeActionStatus(previewAction, "ready")} onRetry={() => void mutation.retry(`actions-status:${previewAction.id}`)?.()} /> : null}
      </div>
      <Modal open={Boolean(dialog)} title={dialog?.operation === "skip" ? t("Pomiń zaległe wystąpienia rutyn") : t("Zmień termin zaległych działań")} initialFocus="input" closeDisabled={savingOverdue} onClose={() => setOverdueDialog(undefined)}>
        {dialog ? <form className="actions-overdue-form" onSubmit={(event) => { event.preventDefault(); void saveOverdue(); }}>
          {dialog.operation === "reschedule" ? <label className="actions-filter-field">
            <span>{t("Nowy termin")}</span>
            <input type="date" min={today} required value={dialog.date} disabled={savingOverdue} onChange={(event) => setOverdueDialog({ ...dialog, date: event.target.value })} />
          </label> : <p>{t("Pominięcie obejmie wybrane zaległe wystąpienia. Przyszłe wystąpienia zachowają swoje terminy.")}</p>}
          {dialog.failures ? <div className="actions-batch-error" role="alert">
            <strong>{t("Udało się zapisać")}{" "}{dialog.failures.succeeded} {t("z")}{" "}{dialog.failures.succeeded + dialog.failures.items.length} {t("zmian.")}</strong>
            <ul>{dialog.failures.items.map((message, index) => <li key={index}>{message}</li>)}</ul>
          </div> : <p>{t("Zaznaczono")}{" "}{dialog.operation === "skip"
            ? formatCount(dialog.count, t("wystąpienie rutyny"), t("wystąpienia rutyn"), t("wystąpień rutyn"))
            : formatCount(dialog.count, t("działanie"), t("działania"), t("działań"))}.</p>}
          <div className="modal-actions">
            <Button type="button" disabled={savingOverdue} onClick={() => setOverdueDialog(undefined)}>{dialog.failures ? t("Zamknij") : t("Anuluj")}</Button>
            <Button type="submit" variant="primary" loading={savingOverdue} disabled={selectedItemsBusy || (dialog.operation === "skip" ? !selectedOccurrences.length : !selectedItems.length || !dialog.date || dialog.date < today)}>{dialog.operation === "skip" ? t("Pomiń wystąpienia") : t("Zapisz termin")}</Button>
          </div>
        </form> : null}
      </Modal>
      {(() => { const action = items.find((candidate) => candidate.id === statusTarget?.action.id) ?? statusTarget?.action; const statusKey = action ? `actions-status:${action.id}` : ""; return <ActionStatusDialog action={action} open={Boolean(action)} menu={statusTarget?.menu} compact busy={Boolean(statusKey && mutation.isBusy(statusKey))} error={statusKey ? mutation.error(statusKey) : undefined} onClose={() => setStatusTarget(undefined)} onChange={(status, blocker, reviewOn) => action ? changeActionStatus(action, status, blocker, reviewOn) : false} />; })()}
      {scheduleTarget && <ActionDecisionMenu action={scheduleTarget} today={today} onClose={() => setScheduleTarget(undefined)} />}
      <ActionResultDialog action={state.actions.find((candidate) => candidate.id === resultActionId)} open={Boolean(resultActionId)} onClose={() => setResultActionId(undefined)} />
    </AppShell>
  );
}
