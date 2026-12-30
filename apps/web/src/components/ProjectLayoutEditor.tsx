import { ArrowDown, ArrowUp } from "lucide-react";
import { t } from "../i18n/language";
import { knowledgeKindLabels } from "../domain/labels";
import { overviewLabels, primaryLabels, projectActionFilterLabels, resolveLayout, tabLabels } from "../domain/projectPresets";
import type { ProjectLayout, ProjectPreset, ProjectType } from "../domain/types";
import { Button } from "./ui";

function OrderedChoices<K extends string>({ labels, order, selected, onMove, onSelect, moveSelectedOnly = false, allowEmpty = false }: {
  labels: Record<K, string>;
  order: readonly K[];
  selected: readonly K[];
  onMove: (order: K[]) => void;
  onSelect: (selection: K[]) => void;
  allowEmpty?: boolean;
  moveSelectedOnly?: boolean;
}) {
  const move = (index: number, offset: number) => {
    const next = [...order];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    onMove(next);
  };
  return <ol>{order.map((key, index) => {
    const checked = selected.includes(key);
    return <li className="project-type-row" key={key}>
      <label><input type="checkbox" checked={checked} disabled={!allowEmpty && checked && selected.length === 1}
        onChange={() => onSelect(order.filter(item => item === key ? !checked : selected.includes(item)))} />{labels[key]}</label>
      <Button type="button" variant="ghost" disabled={!index || moveSelectedOnly && !checked} aria-label={t("W górę — {0}", labels[key])} onClick={() => move(index, -1)}><ArrowUp /></Button>
      <Button type="button" variant="ghost" disabled={index === order.length - 1 || moveSelectedOnly && index >= selected.length - 1} aria-label={t("W dół — {0}", labels[key])} onClick={() => move(index, 1)}><ArrowDown /></Button>
    </li>;
  })}</ol>;
}

function OptionalChoices<K extends string>({ labels, selected, onChange, allowEmpty }: {
  labels: Record<K, string>; selected: readonly K[]; onChange: (selection: K[]) => void; allowEmpty?: boolean;
}) {
  const rest = (Object.keys(labels) as K[]).filter(key => !selected.includes(key));
  return <OrderedChoices moveSelectedOnly labels={labels} order={[...selected, ...rest]} selected={selected} allowEmpty={allowEmpty}
    onSelect={onChange} onMove={order => onChange(order.filter(key => selected.includes(key)))} />;
}

export function ProjectLayoutEditor({ preset, type, value, onChange, template = false }: {
  preset: ProjectPreset; type?: ProjectType; value?: ProjectLayout; onChange: (value: ProjectLayout) => void; template?: boolean;
}) {
  const base = resolveLayout(preset, type);
  const layout = resolveLayout(preset, type, value);
  const change = (patch: ProjectLayout) => {
    const next = { ...value, ...patch };
    for (const key of Object.keys(patch) as (keyof ProjectLayout)[]) {
      if (JSON.stringify(next[key]) === JSON.stringify(base[key])) delete next[key];
    }
    onChange(next);
  };
  const reset = (key: keyof ProjectLayout, label: string) => !template && value?.[key] !== undefined &&
    <Button type="button" variant="ghost" onClick={() => { const next = { ...value }; delete next[key]; onChange(next); }}>{label}</Button>;
  return <div className="layout-editor">
    <strong>{t("Kolejność i widoczność zakładek")}</strong>
    <OrderedChoices labels={tabLabels} order={layout.sectionOrder} selected={layout.visible}
      onMove={sectionOrder => change({ sectionOrder })}
      onSelect={tabs => change({ hidden: layout.sectionOrder.filter(tab => !tabs.includes(tab)) })} />
    {layout.visible.length === 1 && <small>{t("Zostaw co najmniej jedną zakładkę. Ukrycie zachowuje dane.")}</small>}
    {reset("sectionOrder", t("Przywróć kolejność"))}
    {reset("hidden", t("Przywróć widoczność"))}
    <label>{t("Główna akcja")}<select value={layout.primary} onChange={event => change({ primary: event.target.value as ProjectLayout["primary"] })}>
      {Object.entries(primaryLabels).filter(([id]) => id !== "book" || layout.books).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
    </select></label>
    {reset("primary", t("Przywróć akcję"))}
    {!layout.books && (value?.primary ?? base.primary) === "book" && <small>{t("Bez obsługi książek przycisk dodaje Materiał.")}</small>}
    <details><summary>{t("Zawartość Przeglądu")}</summary>
      <OptionalChoices labels={overviewLabels} selected={layout.overview} onChange={overview => change({ overview })} />
      {reset("overview", t("Przywróć Przegląd"))}
    </details>
    <details><summary>{t("Wiedza i filtry")}</summary>
      <label><input type="checkbox" checked={layout.books} onChange={e => change({ books: e.target.checked })} />{t("Obsługa książek")}</label>
      <label><input type="checkbox" checked={layout.grouped} onChange={e => change({ grouped: e.target.checked })} />{t("Grupuj Wiedzę według typu")}</label>
      <label>{t("Domyślny typ Wiedzy")}<select value={layout.knowledgeKind} onChange={e => change({ knowledgeKind: e.target.value as ProjectLayout["knowledgeKind"] })}>
        <option value="all">{t("Wszystkie")}</option>
        {Object.entries(knowledgeKindLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      <label>{t("Domyślny filtr Działań")}<select value={layout.actionFilter} onChange={e => change({ actionFilter: e.target.value as ProjectLayout["actionFilter"] })}>
        {Object.entries(projectActionFilterLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      {reset("books", t("Przywróć obsługę książek"))}
      {reset("grouped", t("Przywróć grupowanie"))}
      {reset("knowledgeKind", t("Przywróć typ Wiedzy"))}
      {reset("actionFilter", t("Przywróć filtr Działań"))}
    </details>
    <details><summary>{t("Skróty dodawania")}</summary>
      <OptionalChoices labels={primaryLabels} selected={layout.shortcuts} allowEmpty onChange={shortcuts => change({ shortcuts })} />
      {reset("shortcuts", t("Przywróć skróty"))}
    </details>
  </div>;
}
