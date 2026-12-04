import { t } from "../i18n/language";
import type { ProjectCategory, ProjectPreset } from "./types";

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
  standard: {
    id: "standard",
    label: t("Standardowy"),
    description: t("Grupy działań, Działania i Wiedza we wspólnym kontekście."),
    defaultView: "overview",
    sectionOrder: ["overview", "goals", "actions", "knowledge"],
    mainActionLabel: t("Dodaj w Projekcie"),
    emptyState: {
      title: t("Utwórz pierwszą grupę działań"),
      description: t("Dodaj kategorię pracy lub zadanie nadrzędne, a pod nim konkretne Działania.")
    }
  },
  reading: {
    id: "reading",
    label: t("Czytelnia"),
    description: t("Biblioteka Materiałów z własnym kontekstem czytania."),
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
    description: t("Zacznij od materiałów i notatek. Grupy działań porządkują tematy do opanowania."),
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
