import { t } from "../i18n/language";
import { actionStatusLabels, knowledgeKindLabels } from "./labels";
import type { ProjectLayout, ProjectPrimary, ProjectActionFilter, ProjectCategory, ProjectPreset, ProjectType, ProjectTab } from "./types";

export interface ProjectPresetDefinition {
  id: ProjectPreset;
  label: string;
  description: string;
  defaultView: "overview" | "knowledge";
  sectionOrder: readonly ("overview" | "goals" | "actions" | "knowledge")[];
  primary: ProjectPrimary;
  emptyState: { title: string; description: string };
}

export const projectPresets: Record<ProjectPreset, ProjectPresetDefinition> = {
  knowledge: {
    id: "knowledge",
    label: t("Baza wiedzy"),
    description: t("Dokumentacja, notatki i decyzje."),
    defaultView: "knowledge",
    sectionOrder: ["knowledge", "overview", "actions", "goals"],
    primary: "note",
    emptyState: { title: t("Dodaj pierwszą Notatkę"), description: t("Zapisz wniosek lub połącz wpis z Biblioteki.") }
  },
  standard: {
    id: "standard",
    label: t("Standardowy"),
    description: t("Działania projektowe, np. przygotowanie wydania."),
    defaultView: "overview",
    sectionOrder: ["overview", "goals", "actions", "knowledge"],
    primary: "action",
    emptyState: {
      title: t("Dodaj Działanie"),
      description: t("Możesz zacząć od jednego kroku bez grupy.")
    }
  },
  reading: {
    id: "reading",
    label: t("Czytelnia"),
    description: t("Lektury ze statusem czytania, np. książki techniczne."),
    defaultView: "knowledge",
    sectionOrder: ["knowledge", "overview", "goals", "actions"],
    primary: "book",
    emptyState: {
      title: t("Czytelnia jest gotowa"),
      description: t("Zachowaj tu Materiały, po które chcesz sięgnąć.")
    }
  },
  study: {
    id: "study",
    label: t("Nauka"),
    description: t("Kursy i notatki, np. nauka języka."),
    defaultView: "knowledge",
    sectionOrder: ["knowledge", "goals", "actions", "overview"],
    primary: "resource",
    emptyState: {
      title: t("Dodaj pierwszy materiał do nauki"),
      description: t("Zapisz kurs, artykuł lub notatkę w Wiedzy Projektu.")
    }
  }
};

export function isProjectPreset(value: unknown): value is ProjectPreset {
  return typeof value === "string" && Object.hasOwn(projectPresets, value);
}

export function normalizeProjectPreset(value: unknown): ProjectPreset {
  return isProjectPreset(value) ? value : "standard";
}

export function categoryPresetSuggestion(categories: ProjectCategory[], categoryIds: string[]) {
  const presets = [...new Set(categories
    .filter((category) => categoryIds.includes(category.id) && category.defaultPreset)
    .map((category) => category.defaultPreset!))];
  return {
    preset: presets.length === 1 ? presets[0]! : "standard" as const,
    conflict: presets.length > 1
  };
}

export const tabLabels = { overview: t("Przegląd"), goals: t("Grupy działań"), actions: t("Działania"), knowledge: t("Wiedza") };
export const primaryLabels = { action: t("Dodaj Działanie"), goal: t("Utwórz grupę działań"), note: t("Dodaj Notatkę"), resource: t("Dodaj Materiał"), decision: t("Dodaj Decyzję"), book: t("Dodaj książkę") };
export function isProjectTab(value: unknown): value is ProjectTab {
  return typeof value === "string" && Object.hasOwn(tabLabels, value);
}

export function validProjectType(type: ProjectType) {
  return isProjectPreset(type.preset) && isProjectTab(type.defaultView) && Array.isArray(type.sectionOrder)
    && type.sectionOrder.length === 4 && new Set(type.sectionOrder).size === 4 && type.sectionOrder.every(isProjectTab)
    && Object.hasOwn(primaryLabels, type.primary) && (type.primary !== "book" || (type.layout?.books ?? type.preset === "reading"))
    && validLayout(type.layout) && !type.layout?.sectionOrder && !type.layout?.primary
    && typeof type.archived === "boolean" && typeof type.description === "string"
    && typeof type.name === "string" && type.name.trim().length > 0 && type.name.trim().length <= 100
    && !["standardowy", "standard", "czytelnia", "reading room", "nauka", "learning", "baza wiedzy", "knowledge base"].includes(type.name.trim().toLowerCase());
}

export const projectActionFilterLabels: Record<ProjectActionFilter, string> = {
  open: t("Otwarte"),
  ready: actionStatusLabels.ready,
  in_progress: actionStatusLabels.in_progress,
  testing: actionStatusLabels.testing,
  blocked: actionStatusLabels.blocked,
  waiting: t("Oczekujące"),
  completed: actionStatusLabels.completed,
  skipped: actionStatusLabels.skipped,
  cancelled: actionStatusLabels.cancelled,
  today: t("Na dziś lub przypięte"),
  overdue: t("Zaległe"),
  unscheduled: t("Bez terminu"),
  history: t("Historia")
};

export const overviewLabels = {
  next: t("Następne działanie"), goals: t("Bieżące grupy"),
  knowledge: t("Ostatnia Wiedza"), blocked: t("Blokady")
};

function uniqueList(value: unknown, labels: object, min: number, max: number) {
  return Array.isArray(value) && value.length >= min && value.length <= max
    && new Set(value).size === value.length && value.every(key => typeof key === "string" && Object.hasOwn(labels, key));
}

export function validLayout(value: unknown): value is ProjectLayout | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, field]) => {
    switch (key) {
      case "sectionOrder": return uniqueList(field, tabLabels, 4, 4);
      case "hidden": return uniqueList(field, tabLabels, 0, 3);
      case "overview": return uniqueList(field, overviewLabels, 1, 4);
      case "shortcuts": return uniqueList(field, primaryLabels, 0, 6);
      case "books": case "grouped": return typeof field === "boolean";
      case "primary": return typeof field === "string" && Object.hasOwn(primaryLabels, field);
      case "knowledgeKind": return field === "all" || typeof field === "string" && Object.hasOwn(knowledgeKindLabels, field);
      case "actionFilter": return typeof field === "string" && Object.hasOwn(projectActionFilterLabels, field);
      default: return false;
    }
  });
}

export function resolveLayout(preset: ProjectPreset, type?: ProjectType, changes?: ProjectLayout) {
  const base = type ?? projectPresets[preset];
  const options = { ...type?.layout, ...changes };
  const sectionOrder = [...(options.sectionOrder ?? base.sectionOrder)];
  const hidden = options.hidden ?? [];
  const visible = sectionOrder.filter(tab => !hidden.includes(tab));
  const defaultView = !changes?.sectionOrder && visible.includes(base.defaultView) ? base.defaultView : visible[0]!;
  const books = options.books ?? preset === "reading";
  const primary = options.primary ?? base.primary;
  return {
    sectionOrder, hidden, visible, defaultView, books,
    primary: primary === "book" && !books ? "resource" as const : primary,
    overview: options.overview ?? (["next", "goals", "knowledge"] as const),
    grouped: options.grouped ?? false,
    knowledgeKind: options.knowledgeKind ?? "all" as const,
    actionFilter: options.actionFilter ?? "open" as const,
    shortcuts: options.shortcuts ?? Object.keys(primaryLabels) as ProjectPrimary[]
  };
}
