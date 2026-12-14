import { Link } from "react-router-dom";
import { routeForEntity } from "../domain/routes";
import { t } from "../i18n/language";
import { useKnowledgeItem } from "../hooks/useKnowledgeItem";
import { Button } from "./ui";

/** Materials are explicit relationships, independent of Project or Goal. */
export function CreationMaterialsContext({ ids, disabled, onRemove }: { ids: string[]; disabled?: boolean; onRemove: (id: string) => void }) {
  return <>{ids.map(id => <Material key={id} id={id} disabled={disabled} onRemove={onRemove} />)}</>;
}

function Material({ id, disabled, onRemove }: { id: string; disabled?: boolean; onRemove: (id: string) => void }) {
  const { item, query } = useKnowledgeItem(id);
  const title = item?.title ?? (query.isFetching ? t("Ładowanie Wiedzy") : t("Niedostępny materiał"));
  return <p className="quick-add-context-summary"><strong>{t("Materiał:")}{" "}</strong>{item && !disabled ? <Link to={routeForEntity({ type: "knowledge", id })}>{title}</Link> : <span>{title}</span>} <Button type="button" variant="ghost" disabled={disabled} aria-label={t("Odłącz materiał: {0}", title)} onClick={() => onRemove(id)}>{t("Odłącz")}</Button></p>;
}
