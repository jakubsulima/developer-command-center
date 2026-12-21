import { t } from "../i18n/language";
import type { ReactNode } from "react";
import { Button } from "./ui";

export function KnowledgeRelationPicker({ label, placeholder, options, value, onChange, submitLabel, icon, onSubmit, saving, loading, loadMore, retry, loadingMore, actions, beforeSubmit, hideSubmitUntilSelected }: {
  actions?: boolean;
  hideSubmitUntilSelected?: boolean;
  beforeSubmit?: ReactNode;
  label: string;
  placeholder: string;
  options: { id: string; label: string; disabled?: boolean }[];
  value: string;
  onChange: (id: string) => void;
  submitLabel: string;
  icon: ReactNode;
  onSubmit: () => void;
  saving: boolean;
  loading: boolean;
  loadMore?: () => void;
  retry?: () => void;
  loadingMore: boolean;
}) {
  const selected = options.some((option) => option.id === value && !option.disabled) ? value : "";
  return <>
    <div className="inline-link">
      <select aria-label={label} value={selected} disabled={saving} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => <option disabled={option.disabled} key={option.id} value={option.id}>{option.label}</option>)}
      </select>
      {beforeSubmit}
      {(!hideSubmitUntilSelected || selected) && <Button loading={saving} disabled={!selected} onClick={onSubmit}>{icon}{submitLabel}</Button>}
    </div>
    {loading ? <p className="muted-copy" role="status">{actions ? t("Ładowanie Działań") : t("Ładowanie Wiedzy")}</p> : null}
    {loadMore && !retry ? <Button variant="ghost" loading={loadingMore} onClick={loadMore}>{t("Wczytaj więcej")}</Button> : null}
    {retry ? <p className="inline-mutation-error" role="alert">{actions ? t("Nie udało się wczytać Działań") : t("Nie udało się wczytać Wiedzy")}{" "}<button type="button" onClick={retry}>{t("Spróbuj ponownie")}</button></p> : null}
  </>;
}
