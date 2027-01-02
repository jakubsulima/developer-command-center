import type { ComponentProps } from "react";
import { projectPresets } from "../domain/projectPresets";
import type { ProjectType } from "../domain/types";
import { t } from "../i18n/language";

type Props = Omit<ComponentProps<"select">, "children" | "value"> & {
  mode: "filter" | "project" | "category";
  types?: ProjectType[];
  value: string;
};

export function ProjectTemplateSelect({ mode, types = [], value, ...props }: Props) {
  const available = mode === "category" ? [] : types.filter(type => mode === "filter" || !type.archived || type.id === value);
  const missing = mode === "project" && !Object.hasOwn(projectPresets, value) && !available.some(type => type.id === value);
  const builtIn = Object.values(projectPresets).map(preset =>
    <option key={preset.id} value={preset.id}>{preset.label}</option>);

  return <select {...props} value={value}>
    {mode === "filter" && <option value="">{t("Wszystkie szablony")}</option>}
    {mode === "category" && <option value="">{t("Bez propozycji")}</option>}
    {available.length ? <optgroup label={t("Wbudowane")}>{builtIn}</optgroup> : builtIn}
    {missing && <option disabled value={value}>{t("Szablon niedostępny")}</option>}
    {available.length > 0 && <optgroup label={t("Własne")}>
      {available.map(type => <option key={type.id} value={type.id} disabled={mode !== "filter" && type.archived}>
        {type.name}{type.archived && " · " + t("Archiwum")}
      </option>)}
    </optgroup>}
  </select>;
}
