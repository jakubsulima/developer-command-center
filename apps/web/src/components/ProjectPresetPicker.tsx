import { ProjectLayoutEditor } from "./ProjectLayoutEditor";
import { useState } from "react";
import { useStore } from "../app/useStore";
import { ProjectTypeManager } from "./ProjectTypeManager";
import { Button } from "./ui";
import { t } from "../i18n/language";
import type { ProjectCategory, ProjectPreset, ProjectLayout, ProjectTab } from "../domain/types";
import { categoryPresetSuggestion, projectPresets, tabLabels, resolveLayout, primaryLabels } from "../domain/projectPresets";

export function ProjectPresetPicker({ value, projectTypeId, categories, categoryIds, layout, onLayout, start, onChange, disabled = false }: {
  value: ProjectPreset;
  layout?: ProjectLayout;
  onLayout: (value: ProjectLayout | undefined) => void;
  start?: string;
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
  const preview = resolveLayout(value, selected, layout);
  const first = start && preview.visible.includes(start as ProjectTab) ? start as ProjectTab : preview.defaultView;
  return <div className="project-preset-field">
    <label className="field-label" htmlFor="project-preset">{t("Szablon projektu")}</label>
    <select id="project-preset" aria-describedby="project-preset-description" value={projectTypeId ?? value} disabled={disabled} onChange={event => {
      const type = types.find(item => item.id === event.target.value);
      if (type) onChange(type.preset, type.id);
      else onChange(event.target.value as ProjectPreset);
    }}>
      <optgroup label={t("Wbudowane")}>{Object.values(projectPresets).map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
      </optgroup>
      {projectTypeId && !selected && <option disabled value={projectTypeId}>{t("Szablon niedostępny")}</option>}
      {!!types.length && <optgroup label={t("Własne")}>{types.filter(type => !type.archived || type.id === projectTypeId).map(type =>
        <option key={type.id} value={type.id} disabled={type.archived}>{type.name}{type.archived ? " · " + t("Archiwum") : ""}</option>)}</optgroup>}
    </select>
    <small id="project-preset-description" aria-live="polite">
      <span className="project-tab-preview">{preview.visible.map(tab => tabLabels[tab]).join(" · ")}<br /></span>
      {t("Start: {0}", tabLabels[first])} · {primaryLabels[preview.primary]}
    </small>
    {suggestion.conflict && <small role="status">{t("Kategorie sugerują różne szablony. Wybierz układ projektu.")}</small>}
    {state.layoutUnavailable ? <small>{t("Dostosowanie układu wymaga aktualizacji bazy danych.")}</small> :
      (!projectTypeId || selected) && <details>
        <summary>{t("Dostosuj układ")}</summary>
        <fieldset disabled={disabled}>
          <ProjectLayoutEditor preset={value} type={selected} value={layout}
            onChange={next => onLayout(Object.keys(next).length ? next : undefined)} />
          {layout && <Button type="button" variant="ghost" onClick={() => onLayout(undefined)}>{t("Przywróć ustawienia szablonu")}</Button>}
          <Button type="button" onClick={() => setManage(true)}>{t("Zapisz jako szablon")}</Button>
        </fieldset>
      </details>}
    {manage && <ProjectTypeManager onClose={() => setManage(false)} fromProject={{ preset: value, source: selected, changes: layout }} />}
  </div>;
}
