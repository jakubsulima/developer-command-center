import { useState } from "react";
import { useStore } from "../app/useStore";
import { ProjectTypeManager } from "./ProjectTypeManager";
import { Button } from "./ui";
import { t } from "../i18n/language";
import type { ProjectCategory, ProjectPreset } from "../domain/types";
import { categoryPresetSuggestion, projectPresets, tabLabels } from "../domain/projectPresets";

export function ProjectPresetPicker({ value, projectTypeId, categories, categoryIds, onChange, disabled = false }: {
  value: ProjectPreset;
  projectTypeId?: string;
  categories: ProjectCategory[];
  categoryIds: string[];
  onChange: (preset: ProjectPreset, id?: string) => void;
  disabled?: boolean;
}) {
  const { state } = useStore();
  const [manage, setManage] = useState(false);
  const types = state.projectTypes ?? [];
  const selected = types.find(item => item.id === projectTypeId);
  const suggestion = categoryPresetSuggestion(categories, categoryIds);
  const suggestedLabel = projectPresets[suggestion.preset].label;
  return <div className="project-preset-field">
    <label className="field-label" htmlFor="project-preset">{t("Rodzaj projektu")}</label>
    <select id="project-preset" aria-describedby="project-preset-description" value={projectTypeId ?? value} disabled={disabled} onChange={event => {
      const type = types.find(item => item.id === event.target.value);
      if (type) onChange(type.preset, type.id);
      else onChange(event.target.value as ProjectPreset);
    }}>
      <optgroup label={t("Wbudowane")}>{Object.values(projectPresets).map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
      </optgroup>
      {projectTypeId && !selected && <option disabled value={projectTypeId}>{t("Rodzaj niedostępny")}</option>}
      {!!types.length && <optgroup label={t("Własne")}>{types.filter(type => !type.archived || type.id === projectTypeId).map(type =>
        <option key={type.id} value={type.id} disabled={type.archived}>{type.name}{type.archived ? " · " + t("Archiwum") : ""}</option>)}</optgroup>}
    </select>
    <Button type="button" disabled={disabled} variant="ghost" onClick={() => setManage(true)}>{t("Utwórz rodzaj")}</Button>
    {manage && <ProjectTypeManager onClose={() => setManage(false)} onSelect={type => { onChange(type.preset, type.id); setManage(false); }} />}
    <small id="project-preset-description" aria-live="polite">
      {selected ? t("Zakładka startowa: {0}", tabLabels[selected.defaultView]) : projectPresets[value].defaultView === "overview" ? t("Najpierw otworzy się Przegląd.") : t("Najpierw otworzy się Wiedza.")}
    </small>
    <details>
      <summary>{t("Jak wybrać rodzaj?")}</summary>
      <small>{selected?.description ?? projectPresets[value].description}</small>
      <small>{t("Kategoria opisuje temat. Rodzaj ustala układ Projektu. Zmiana układu zachowuje wpisy i powiązania.")}</small>
      {!suggestion.conflict && <small>{t("Sugerowany rodzaj: {0}. Możesz wybrać inny rodzaj.", suggestedLabel)}</small>}
    </details>
    {suggestion.conflict && <small role="status">{t("Różne kategorie sugerują różne rodzaje. Wybierz układ Projektu.")}</small>}
  </div>;
}
