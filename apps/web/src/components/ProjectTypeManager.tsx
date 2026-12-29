import { useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useStore } from "../app/useStore";
import { primaryLabels, projectPresets, tabLabels, validProjectType } from "../domain/projectPresets";
import type { ProjectPreset, ProjectType } from "../domain/types";
import { t } from "../i18n/language";
import { Modal } from "./Modal";
import { Button } from "./ui";
import "./project-types.css";

function fresh(preset: ProjectPreset = "standard"): ProjectType {
  const base = projectPresets[preset];
  return { id: crypto.randomUUID(), name: "", description: "", preset, archived: false,
    primary: preset === "reading" ? "book" : preset === "knowledge" ? "note" : "action",
    defaultView: base.defaultView, sectionOrder: [...base.sectionOrder] };
}

export function ProjectTypeManager({ onClose, onSelect }: { onClose: () => void; onSelect?: (type: ProjectType) => void }) {
  const { state, saveProjectType } = useStore();
  const types = state.projectTypes ?? [];
  const [draft, setDraft] = useState<ProjectType | null>(null);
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
      if (onSelect && !value.archived && draft) onSelect(value);
      else start(null);
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  const move = (index: number, offset: number) => {
    if (!draft) return;
    const sectionOrder = [...draft.sectionOrder];
    sectionOrder.splice(index + offset, 0, ...sectionOrder.splice(index, 1));
    setDraft({ ...draft, sectionOrder });
  };
  return <Modal open title={draft ? editing ? t("Edytuj rodzaj") : t("Utwórz rodzaj") : t("Rodzaje projektów")}
    onClose={onClose} closeDisabled={busy}>
    {error && <p role="alert">{t("Nie udało się zapisać rodzaju. Sprawdź nazwę i spróbuj ponownie.")}</p>}
    {draft ? <form className="project-type-editor" onSubmit={event => {
      event.preventDefault(); event.stopPropagation();
      if (!invalid) void save(draft);
    }}>
      <fieldset disabled={busy}>
        <label>{t("Nazwa rodzaju")}<input autoFocus required maxLength={100} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
        {invalid && draft.name && <small role="alert">{t("Wybierz inną, niepowtarzalną nazwę.")}</small>}
        <label>{t("Opis")}<input value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></label>
        <label>{t("Zakładka startowa")}<select value={draft.defaultView} onChange={event => setDraft({ ...draft, defaultView: event.target.value as ProjectType["defaultView"] })}>
          {draft.sectionOrder.map(tab => <option value={tab} key={tab}>{tabLabels[tab]}</option>)}
        </select></label>
        <label>{t("Główna akcja")}<select value={draft.primary} onChange={event => setDraft({ ...draft, primary: event.target.value as ProjectType["primary"] })}>
          {Object.entries(primaryLabels).filter(([id]) => id !== "book" || draft.preset === "reading").map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select></label>
        <strong>{t("Kolejność zakładek")}</strong>
        <ol>{draft.sectionOrder.map((tab, index) => <li key={tab} className="project-type-row">
          <span>{tabLabels[tab]}</span>
          <Button type="button" variant="ghost" disabled={!index} aria-label={t("W górę — {0}", tabLabels[tab])} onClick={() => move(index, -1)}><ArrowUp /></Button>
          <Button type="button" variant="ghost" disabled={index === 3} aria-label={t("W dół — {0}", tabLabels[tab])} onClick={() => move(index, 1)}><ArrowDown /></Button>
        </li>)}</ol>
        {editing && <small>{t("Zmiana obejmie projekty (także archiwalne): {0}", count(draft.id))}</small>}
        <div className="project-type-actions">
          <Button variant="primary" type="submit" disabled={!!invalid} loading={busy}>{editing ? t("Zastosuj do wszystkich") : onSelect ? t("Zapisz i wybierz") : t("Zapisz")}</Button>
          {editing && <Button type="button" onClick={() => copy(draft)}>{t("Zapisz jako nowy rodzaj")}</Button>}
          <Button type="button" variant="ghost" onClick={() => start(null)}>{t("Wróć")}</Button>
        </div>
      </fieldset>
    </form> : <div className="project-type-editor">
      <Button type="button" variant="primary" disabled={busy} onClick={() => start(fresh())}><Plus />{t("Utwórz od zera")}</Button>
      <strong>{t("Wbudowane")}</strong>
      {Object.values(projectPresets).map(base => <div key={base.id} className="project-type-row">
        <span>{base.label}</span><Button variant="ghost" disabled={busy} onClick={() => start(fresh(base.id))}>{t("Utwórz kopię")}</Button>
      </div>)}
      {!!types.length && <strong>{t("Własne")}</strong>}
      {types.map(type => <div key={type.id}>
        <strong>{type.name}</strong> · {t("Projekty")} ({count(type.id)}) {type.archived && t("Archiwum")}
        <div className="project-type-actions">
          {!type.archived && <Button disabled={busy} onClick={() => start(type)}>{t("Edytuj")}</Button>}
          <Button disabled={busy} variant="ghost" onClick={() => copy(type)}>{t("Utwórz kopię")}</Button>
          <Button disabled={busy} variant="ghost" onClick={() => void save({ ...type, archived: !type.archived })}>{type.archived ? t("Przywróć") : t("Archiwizuj")}</Button>
        </div>
      </div>)}
    </div>}
  </Modal>;
}
