import { Check, Circle, Flag } from "lucide-react";
import { t } from "../i18n/language";
import type { ActionPriority, GoalAction } from "../domain/types";
import type { useStore } from "../app/useStore";
import type { useKeyedMutation } from "../hooks/useKeyedMutation";

const priorities = ["normal", "high"] as const;

export function actionPriorityMenuItems(action: GoalAction, onChange: (priority: ActionPriority) => void) {
  return priorities.map((priority) => {
    const checked = (action.priority ?? "normal") === priority;
    const Icon = checked ? Check : priority === "high" ? Flag : Circle;
    return {
      label: priority === "high" ? t("Priorytet: Wysoki") : t("Priorytet: Normalny"),
      icon: <Icon aria-hidden="true" />,
      checked,
      onClick: () => { if (!checked) onChange(priority); }
    };
  });
}

export function changeActionPriority(
  action: GoalAction,
  priority: ActionPriority,
  updateAction: ReturnType<typeof useStore>["updateAction"],
  run: ReturnType<typeof useKeyedMutation>["run"],
) {
  let version: number | undefined = action.version;
  return run(`action-priority:${action.id}`, () => {
    const expectedVersion = version;
    version = undefined;
    return updateAction(action.id, { priority }, expectedVersion);
  });
}
