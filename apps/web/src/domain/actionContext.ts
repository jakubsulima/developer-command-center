import { t } from "../i18n/language";
import type { AppState, GoalAction } from "./types";
import { routeForEntity } from "./routes";

export type ActionContextKind = "goal" | "project" | "standalone" | "missing-project";

export interface ActionContext {
  kind: ActionContextKind;
  label: string;
  name?: string;
  to: string;
}

export function resolveActionContext(action: GoalAction, state: AppState): ActionContext {
  if (action.goalId) {
    const goal = state.goals.find((candidate) => candidate.id === action.goalId);
    if (goal) return { kind: "goal", label: t("Działanie w grupie"), name: goal.title, to: routeForEntity({ type: "goal", id: goal.id }) };
  }

  if (action.areaId) {
    const project = state.areas.find((candidate) => candidate.id === action.areaId);
    if (project) return { kind: "project", label: t("Działanie w Projekcie"), name: project.name, to: `/projects/${encodeURIComponent(project.id)}` };
    return { kind: "missing-project", label: t("Projekt niedostępny"), name: t("Niedostępny Projekt"), to: "/" };
  }

  return { kind: "standalone", label: t("Samodzielne Działanie"), to: "/" };
}

export function describeActionContext(context: ActionContext) {
  return context.name ? `${context.label} · ${context.name}` : context.label;
}

export function describeCompactActionContext(context: ActionContext) {
  if (context.kind === "goal") return context.name ? t("Grupa działań · {0}", context.name) : t("Grupa działań");
  if (context.kind === "project") return context.name ? t("Projekt · {0}", context.name) : t("Projekt");
  if (context.kind === "missing-project") return t("Projekt niedostępny");
  return t("Samodzielne");
}
