import { t } from "../i18n/language";
import { useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "../app/useStore";
import type { ProjectPreset } from "../domain/types";
import { CreationBody, CreationDialog, CreationFooter } from "./CreationForm";
import { Button } from "./ui";
import { projectPresets } from "../domain/projectPresets";
import { categoryColors } from "../domain/projectCategories";
import "./ProjectCategories.css";

export function ProjectCategoryManager({ onClose }: { onClose: () => void }) {
  const { state, saveProjectCategory, deleteProjectCategory } = useStore();
  const [form, setForm] = useState<{ id: string; name: string; color: string; defaultPreset?: ProjectPreset }>({ id: "", name: "", color: categoryColors[0] });
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const run = async (operation: () => Promise<unknown>) => {
    if (locked.current) return;
    locked.current = true;
    setSaving(true); setError("");
    try { await operation(); setForm({ id: "", name: "", color: categoryColors[0] }); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t("Nie udało się zapisać kategorii.")); }
    finally { locked.current = false; setSaving(false); }
  };
  return <CreationDialog open title={t("Kategorie projektów")} onClose={() => { if (!locked.current) onClose(); }} closeDisabled={saving}><div className="quick-add"><CreationBody>
    <p className="modal-intro">{t("Porządkuj projekty po swojemu. Usunięcie kategorii zachowuje wszystkie projekty.")}</p>
    <ul className="category-manager-list">{(state.projectCategories ?? []).map((category) => <li key={category.id}><span className="category-dot" style={{ backgroundColor: category.color }} /><strong>{category.name}</strong><small>{category.defaultPreset ? projectPresets[category.defaultPreset].label : t("Bez propozycji")}</small><small>{state.areas.filter((area) => area.categoryIds?.includes(category.id)).length}</small><Button disabled={saving} variant="ghost" aria-label={t("Edytuj kategorię {0}", category.name)} onClick={() => setForm(category)}><Pencil /></Button><Button disabled={saving} variant="ghost" aria-label={t("Usuń kategorię {0}", category.name)} onClick={() => void run(() => deleteProjectCategory(category.id))}><Trash2 /></Button></li>)}</ul>
    <form id="category-create-form" className="project-create-form" onSubmit={(event) => { event.preventDefault(); const snapshot = { ...form }; void run(() => saveProjectCategory(snapshot.id || undefined, snapshot.name, snapshot.color, snapshot.defaultPreset)); }}><fieldset className="creation-fields" disabled={saving}>
      <label className="field-label" htmlFor="category-name">{form.id ? t("Zmień nazwę kategorii") : t("Nowa kategoria")}</label>
      <input id="category-name" required maxLength={100} value={form.name} placeholder={t("Np. Pomysły na produkty")} onChange={(event) => setForm({ ...form, name: event.target.value })} />
      <label className="field-label" htmlFor="category-default-preset">{t("Proponowany szablon Projektu")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label>
      <select id="category-default-preset" value={form.defaultPreset ?? ""} onChange={(event) => setForm({ ...form, defaultPreset: event.target.value ? event.target.value as ProjectPreset : undefined })}><option value="">{t("Bez propozycji")}</option>{Object.values(projectPresets).map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}</select>
      <div className="category-color-options" role="group" aria-label={t("Kolor kategorii")}>{categoryColors.map((color, i) => <button key={color} type="button" aria-label={t("Kolor {0}", i + 1)} aria-pressed={form.color === color} style={{ backgroundColor: color }} onClick={() => setForm({ ...form, color })} />)}</div>
      {error ? <p role="alert" className="auth-message error">{error}</p> : null}
    </fieldset></form></CreationBody>
      <CreationFooter><Button type="button" disabled={saving} onClick={onClose}>{t("Zamknij")}</Button><Button type="submit" form="category-create-form" loading={saving} disabled={!form.name.trim()} variant="primary"><Plus />{form.id ? t("Zapisz kategorię") : t("Dodaj kategorię")}</Button></CreationFooter>
    </div></CreationDialog>;
}
