import { t } from "../i18n/language";
import type { ProjectCategory, ProjectPreset, ProjectType, ProjectTab } from "./types";

export interface ProjectPresetDefinition {
  id: ProjectPreset;
  label: string;
  description: string;
  defaultView: "overview" | "knowledge";
  sectionOrder: readonly ("overview" | "goals" | "actions" | "knowledge")[];
  mainActionLabel: string;
  emptyState: { title: string; description: string };
}

export const projectPresets: Record<ProjectPreset, ProjectPresetDefinition> = {
  knowledge: {
    id: "knowledge",
    label: t("Baza wiedzy"),
    description: t("Dokumentacja, notatki i decyzje."),
    defaultView: "knowledge",
    sectionOrder: ["knowledge", "overview", "actions", "goals"],
    mainActionLabel: t("Dodaj Notatkę"),
    emptyState: { title: t("Dodaj pierwszą Notatkę"), description: t("Zapisz wniosek lub połącz wpis z Biblioteki.") }
  },
  standard: {
    id: "standard",
    label: t("Standardowy"),
    description: t("Działania projektowe, np. przygotowanie wydania."),
    defaultView: "overview",
    sectionOrder: ["overview", "goals", "actions", "knowledge"],
    mainActionLabel: t("Dodaj w Projekcie"),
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
    mainActionLabel: t("Dodaj książkę"),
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
    mainActionLabel: t("Dodaj w Projekcie"),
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
    && Object.hasOwn(primaryLabels, type.primary) && (type.primary !== "book" || type.preset === "reading")
    && typeof type.archived === "boolean" && typeof type.description === "string"
    && typeof type.name === "string" && type.name.trim().length > 0 && type.name.trim().length <= 100
    && !["standardowy", "standard", "czytelnia", "reading room", "nauka", "learning", "baza wiedzy", "knowledge base"].includes(type.name.trim().toLowerCase());
}
