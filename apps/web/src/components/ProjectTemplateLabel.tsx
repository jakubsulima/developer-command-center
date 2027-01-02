import { BookOpen, FolderKanban, GraduationCap, Library } from "lucide-react";
import { projectPresets } from "../domain/projectPresets";
import type { ProjectPreset, ProjectType } from "../domain/types";
import { t } from "../i18n/language";
import "./project-types.css";

const icons = { standard: FolderKanban, reading: BookOpen, study: GraduationCap, knowledge: Library };

export function ProjectTemplateLabel({ preset, custom, children }: { preset: ProjectPreset; custom?: ProjectType; children?: string }) {
  const Icon = icons[preset];
  const name = custom ? custom.name + (custom.archived ? " · " + t("Szablon w archiwum") : "") : projectPresets[preset].label;
  return <span className="project-template-label" data-preset={preset}>
    <Icon aria-hidden="true" />
    <span>{children ?? name}</span>
  </span>;
}
