import { useRef } from "react";
import { useStore } from "../app/useStore";
import { useActionFeedback } from "../components/action-feedback-context";
import { actionContextVisibility } from "../domain/actionArchive";
import type { GoalAction, SetActionVisibilityInput } from "../domain/types";
import { t } from "../i18n/language";
import { describeMutationError } from "../lib/mutationError";
import { useKeyedMutation } from "./useKeyedMutation";

export function useActionVisibility() {
  const { state, setActionVisibility, reload } = useStore();
  const { notifySuccess, notifyError } = useActionFeedback();
  const mutation = useKeyedMutation();
  const conflicts = useRef(new Map<string, SetActionVisibilityInput>());

  function change(action: GoalAction, visibility: SetActionVisibilityInput["visibility"], beforeChange?: () => void) {
    const input: SetActionVisibilityInput = { actionId: action.id, expectedVersion: action.version, visibility, commandId: crypto.randomUUID() };
    return mutation.run(action.id, async () => {
      conflicts.current.delete(action.id);
      if (Boolean(action.archivedAt) === (visibility === "archived")) return;
      beforeChange?.();
      let current: GoalAction;
      try {
        current = await setActionVisibility(input);
      } catch (error) {
        if (error instanceof Error && /\baction_version_conflict\b/.test(error.message)) conflicts.current.set(action.id, input);
        throw error;
      }
      if (Boolean(current.archivedAt) !== (visibility === "archived")) return;
      if (visibility === "archived") notifySuccess(t("Zarchiwizowano Działanie."));
      else if (actionContextVisibility(state, current) === "archived") {
        notifySuccess(t("Działanie przywrócono. Pozostaje ukryte, ponieważ jego Projekt lub grupa są w Archiwum."));
      } else notifySuccess(t("Przywrócono Działanie."));
    });
  }

  function retry(action: GoalAction, beforeChange?: () => void) {
    const conflict = conflicts.current.get(action.id);
    if (!conflict) return mutation.retry(action.id)?.();
    if (action.version <= conflict.expectedVersion) return reload().catch((error: unknown) => notifyError(describeMutationError(error)));
    return change(action, conflict.visibility, beforeChange);
  }

  return { ...mutation, change, retry };
}
