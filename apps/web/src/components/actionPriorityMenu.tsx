import { Circle, Flag } from "lucide-react";
import { t } from "../i18n/language";
import type { ActionPriority, GoalAction } from "../domain/types";
import type { useStore } from "../app/useStore";
import type { useKeyedMutation } from "../hooks/useKeyedMutation";

export function actionPriorityMenuItems(action: GoalAction, onChange: (priority: ActionPriority) => void) {
  const high = action.priority === "high";
  return [{
    label: high ? t("Przywróć normalny priorytet") : t("Ustaw wysoki priorytet"),
    icon: high ? <Circle aria-hidden="true" /> : <Flag aria-hidden="true" />,
    onClick: () => onChange(high ? "normal" : "high")
  }];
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
