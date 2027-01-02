import { ProjectTemplateLabel } from "./ProjectTemplateLabel";
import { ProjectLayoutEditor } from "./ProjectLayoutEditor";
import { useState } from "react";

import { useStore } from "../app/useStore";
import { projectPresets, primaryLabels, tabLabels, resolveLayout, validProjectType } from "../domain/projectPresets";
import type { ProjectLayout, ProjectPreset, ProjectType } from "../domain/types";
import { t } from "../i18n/language";
import { Modal } from "./Modal";
import { Button } from "./ui";
import "./project-types.css";

function fresh(preset: ProjectPreset, source?: ProjectType, changes?: ProjectLayout): ProjectType {
  const { primary, defaultView, sectionOrder, ...rest } = resolveLayout(preset, source, changes);
  const layout = { hidden: rest.hidden, overview: [...rest.overview], shortcuts: rest.shortcuts,
    grouped: rest.grouped, books: rest.books, knowledgeKind: rest.knowledgeKind, actionFilter: rest.actionFilter };
  return { id: crypto.randomUUID(), name: "", description: "", preset, archived: false, primary, defaultView, sectionOrder, layout };
}

export function ProjectTypeManager({ onClose, fromProject }: {
  onClose: () => void;
  fromProject?: { preset: ProjectPreset; source?: ProjectType; changes?: ProjectLayout };
}) {
  const { state, saveProjectType } = useStore();
  const types = state.projectTypes ?? [];
  const [draft, setDraft] = useState<ProjectType | null>(() => fromProject ? fresh(fromProject.preset, fromProject.source, fromProject.changes) : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const count = (id: string) => state.areas.filter(area => area.projectTypeId === id).length;
  const editing = draft && types.some(item => item.id === draft.id);
  const invalid = draft && (!validProjectType(draft) || types.some(item => item.id !== draft.id && item.name.toLowerCase() === draft.name.trim().toLowerCase()));
  const start = (value: ProjectType | null) => { setError(false); setDraft(value); };
  const copy = (type: ProjectType) => start({ ...type, id: crypto.randomUUID(), archived: false, name: "" });
  const save = async (value: ProjectType) => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await saveProjectType({ ...value, name: value.name.trim(), description: value.description.trim() });
      if (fromProject) onClose();
      else start(null);
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  const previous = types.find(type => type.id === draft?.id);
  const affected = state.areas.filter(area => area.projectTypeId === draft?.id && draft && previous &&
    (previous.name !== draft.name || previous.description !== draft.description ||
      JSON.stringify(resolveLayout(previous.preset, previous, area.layout)) !== JSON.stringify(resolveLayout(draft.preset, draft, area.layout))));
  const changedFields = draft && previous ? [
    previous.name !== draft.name && t("Nazwa"),
    previous.description !== draft.description && t("Opis"),
    previous.primary !== draft.primary && t("Główna akcja"),
    JSON.stringify(previous.sectionOrder) !== JSON.stringify(draft.sectionOrder) && t("Kolejność zakładek"),
    ...Object.entries({ hidden: t("Widoczność"), overview: t("Przegląd"), grouped: t("Grupowanie"), books: t("Książki"),
      knowledgeKind: t("Typ Wiedzy"), actionFilter: t("Filtr Działań"), shortcuts: t("Skróty dodawania") })
      .filter(([key]) => JSON.stringify(previous.layout?.[key as keyof ProjectLayout]) !== JSON.stringify(draft.layout?.[key as keyof ProjectLayout])).map(([,label]) => label)
  ].filter(Boolean) : [];
  return <Modal open title={draft ? editing ? t("Edytuj szablon") : t("Utwórz szablon") : t("Szablony projektów")}
    onClose={onClose} closeDisabled={busy}>
    {error && <p role="alert">{t("Nie udało się zapisać szablonu. Sprawdź nazwę i spróbuj ponownie.")}</p>}
    {state.layoutUnavailable ? <p>{t("Dostosowanie układu wymaga aktualizacji bazy danych.")}</p> : draft ? <form className="project-type-editor" onSubmit={event => {
      event.preventDefault(); event.stopPropagation();
      if (!invalid) void save(draft);
    }}>
      <fieldset disabled={busy}>
        <label>{t("Nazwa szablonu")}<input autoFocus required maxLength={100} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
        {invalid && draft.name && <small role="alert">{t("Wybierz inną, niepowtarzalną nazwę.")}</small>}
        <label>{t("Opis")}<input value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></label>
        <ProjectLayoutEditor preset={draft.preset} template value={{ ...draft.layout, primary: draft.primary, sectionOrder: draft.sectionOrder }}
          onChange={value => {
            const { sectionOrder, primary, ...layout } = value;
            const resolved = resolveLayout(draft.preset, undefined, { ...layout, sectionOrder, primary });
            const moved = JSON.stringify(draft.sectionOrder) !== JSON.stringify(resolved.sectionOrder);
            setDraft({ ...draft, layout, primary: resolved.primary, sectionOrder: resolved.sectionOrder,
              defaultView: !moved && resolved.visible.includes(draft.defaultView) ? draft.defaultView : resolved.visible[0]! });
          }} />
        {editing && changedFields.length > 0 && <small role="status">{changedFields.join(", ")} · {t("Projekty objęte zmianą: {0}, w tym archiwalne: {1}", affected.length, affected.filter(area => area.visibility === "archived").length)}</small>}
        {fromProject && <small>{t("Zapiszesz sam układ. Projekt pozostanie bez zmian.")}</small>}
        <div className="project-type-actions">
          {editing && <Button type="button" onClick={() => copy(draft)}>{t("Zapisz jako nowy szablon")}</Button>}
          <Button type="button" variant="ghost" onClick={() => fromProject ? onClose() : start(null)}>{t("Anuluj")}</Button>
          <Button variant="primary" type="submit" disabled={!!invalid} loading={busy}>{editing ? t("Zastosuj do wszystkich") : t("Zapisz")}</Button>
        </div>
      </fieldset>
    </form> : <div className="project-type-editor">
      <strong>{t("Utwórz własny szablon na podstawie wbudowanego")}</strong>
      <small>{t("Szablon wybierzesz podczas tworzenia lub edycji projektu.")}</small>
      {Object.values(projectPresets).map(base => <div key={base.id} className="project-type-row">
        <span className="project-template-summary">
          <ProjectTemplateLabel preset={base.id} />
          <small>{base.description}</small>
          <small>{tabLabels[base.defaultView]} · {primaryLabels[base.primary]}</small>
        </span>
        <Button variant="ghost" disabled={busy} onClick={() => start(fresh(base.id))}>{t("Utwórz kopię")}</Button>
      </div>)}
      {!!types.length && <strong>{t("Własne")}</strong>}
      {types.map(type => <div key={type.id}>
        <ProjectTemplateLabel preset={type.preset} custom={type} /> · {t("Projekty")} ({count(type.id)})
        <div className="project-type-actions">
          {!type.archived && <Button disabled={busy} onClick={() => start(type)}>{t("Edytuj")}</Button>}
          <Button disabled={busy} variant="ghost" onClick={() => copy(type)}>{t("Utwórz kopię")}</Button>
          <Button disabled={busy} variant="ghost" onClick={() => void save({ ...type, archived: !type.archived })}>{type.archived ? t("Przywróć") : t("Archiwizuj")}</Button>
        </div>
      </div>)}
    </div>}
  </Modal>;
}
