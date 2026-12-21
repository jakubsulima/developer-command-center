import { t } from "../i18n/language";
import type { ProjectCategory, ProjectPreset } from "../domain/types";
import { categoryPresetSuggestion, projectPresets } from "../domain/projectPresets";

export function ProjectPresetPicker({ value, categories, categoryIds, onChange, disabled = false }: {
  value: ProjectPreset;
  categories: ProjectCategory[];
  categoryIds: string[];
  onChange: (preset: ProjectPreset) => void;
  disabled?: boolean;
}) {
  const suggestion = categoryPresetSuggestion(categories, categoryIds);
  const suggestedLabel = projectPresets[suggestion.preset].label;
  return <div className="project-preset-field">
    <label className="field-label" htmlFor="project-preset">{t("Szablon Projektu")}</label>
    <select id="project-preset" aria-describedby="project-preset-description" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as ProjectPreset)}>
      {Object.values(projectPresets).map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
    </select>
    <small id="project-preset-description" aria-live="polite">
      {projectPresets[value].defaultView === "overview" ? t("Najpierw otworzy się Przegląd.") : t("Najpierw otworzy się Wiedza.")}
    </small>
    <details>
      <summary>{t("Jak wybrać szablon?")}</summary>
      <small>{projectPresets[value].description}</small>
      <small>{t("Kategoria opisuje temat. Szablon ustala układ Projektu. Zmiana układu zachowuje wpisy i powiązania.")}</small>
      {!suggestion.conflict && <small>{t("Sugerowany szablon: {0}. Możesz wybrać inny szablon.", suggestedLabel)}</small>}
    </details>
    {suggestion.conflict && <small role="status">{t("Różne kategorie sugerują różne szablony. Wybierz układ Projektu.")}</small>}
  </div>;
}
