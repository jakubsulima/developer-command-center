import { useEffect, useState } from "react";
import { Link2 } from "lucide-react";
import { useStore } from "../app/useStore";
import { matchesActionListFilter } from "../domain/actionsList";
import { knowledgeSearchText } from "../domain/knowledgeFilters";
import { actionStatusLabels, knowledgeDefaultRelationMeaning } from "../domain/labels";
import type { GoalAction, KnowledgeItem } from "../domain/types";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { t } from "../i18n/language";
import { KnowledgeRelationPicker } from "./KnowledgeRelationPicker";

export function KnowledgeActionPicker({ item, projectId }: { item: KnowledgeItem; projectId: string }) {
  const { state, linkKnowledge } = useStore();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<string>();
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState("");
  const mutation = useKeyedMutation();
  const filter = { view: "open" as const, projectId: (scope ?? projectId) || undefined };
  const page = useWorkspaceInfinitePage<GoalAction>("actions", 30, { actionFilter: filter }, open);
  const meaning = item.type === "note" ? "material" : knowledgeDefaultRelationMeaning(item.type);
  const query = knowledgeSearchText(term.trim());
  const options = (page.data?.items ?? []).filter(action => matchesActionListFilter(state, action, filter)).map(action => {
    const areaId = action.areaId ?? state.goals.find(goal => goal.id === action.goalId)?.areaId;
    const project = state.areas.find(area => area.id === areaId)?.name ?? t("Bez Projektu");
    const disabled = state.knowledgeLinks.some(link => link.actionId === action.id && link.meaning === meaning
      && (link.knowledgeItemId === item.id || meaning === "result"));
    return { id: action.id, label: [project, actionStatusLabels[action.status], action.title].join(" · "), disabled };
  }).filter(option => knowledgeSearchText(option.label).includes(query));
  const { fetchNextPage, hasNextPage, isFetching, isError } = page;
  useEffect(() => {
    if (open && query && hasNextPage && !isFetching && !isError && options.length < 30) void fetchNextPage();
  }, [open, query, hasNextPage, isFetching, isError, options.length, fetchNextPage]);
  const saving = mutation.isBusy(item.id);
  return <details className="detail-connect-disclosure" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t("Połącz z Działaniem")}</summary>
    <div className="knowledge-detail-option-content">
      <select aria-label={t("Projekt")} disabled={saving} value={scope ?? projectId} onChange={event => { setScope(event.target.value); setSelected(""); }}>
        <option value="">{t("Wszystkie Projekty")}</option>
        {state.areas.filter(area => area.visibility === "active").map(area => <option key={area.id} value={area.id}>{area.name}</option>)}
      </select>
      <input type="search" aria-label={t("Szukaj Działania")} placeholder={t("Szukaj Działania")} disabled={saving} value={term} onChange={event => { setTerm(event.target.value); setSelected(""); }} />
      <KnowledgeRelationPicker actions label={t("Działanie")} placeholder={t("Wybierz Działanie…")} options={options} value={selected}
        onChange={setSelected} submitLabel={t("Połącz")} icon={<Link2 />} saving={saving} loading={page.isPending}
        loadingMore={page.isFetchingNextPage} loadMore={hasNextPage ? () => void fetchNextPage() : undefined}
        retry={isError ? () => void page.refetch() : undefined}
        onSubmit={() => void mutation.run(item.id, async () => {
          await linkKnowledge(item.id, { actionId: selected }, meaning, true);
          setSelected("");
        })} />
      {!isFetching && !isError && !options.length ? <p role="status">{t("Brak pasujących Działań")}</p> : null}
      {mutation.error(item.id) ? <p role="alert">{mutation.error(item.id)}</p> : null}
    </div>
  </details>;
}
