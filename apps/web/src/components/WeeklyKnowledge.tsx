import { Archive, ChevronDown, ListTodo, MoreHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../app/useStore";
import { knowledgeDisplayDetail } from "../domain/knowledgeNote";
import { navigationCardId } from "../domain/navigation";
import { routeForEntity } from "../domain/routes";
import type { KnowledgeItem } from "../domain/types";
import { useKeyedMutation } from "../hooks/useKeyedMutation";
import { useKnowledgeContexts } from "../hooks/useKnowledgeContexts";
import { useNavigationRestoration } from "../hooks/useNavigationRestoration";
import { useWorkspaceInfinitePage } from "../hooks/useWorkspaceInfinitePage";
import { t } from "../i18n/language";
import { useActionFeedback } from "./action-feedback-context";
import { requestKnowledgeWork } from "./appQuickAddRequest";
import { NavigationLink } from "./ContextNavigation";
import { KnowledgeRevisit } from "./KnowledgeRevisit";
import { Modal } from "./Modal";
import { Button } from "./ui";

export function WeeklyKnowledge({ today, returnTo, restore }: { today: string; returnTo: string; restore: boolean }) {
  const { state, setVisibility } = useStore();
  const page = useWorkspaceInfinitePage<KnowledgeItem>("knowledge", 3, { revisitOnOrBefore: today, knowledgeVisibility: "active" });
  const items = page.data?.items.slice(0, 3) ?? [];
  const context = useKnowledgeContexts(state, items);
  const [expanded, setExpanded] = useState(restore);
  const [selected, setSelected] = useState<KnowledgeItem>();
  const [confirm, setConfirm] = useState(false);
  const summary = useRef<HTMLElement>(null);
  const mutation = useKeyedMutation();
  const { notifyUndo } = useActionFeedback();
  useNavigationRestoration(restore && !page.isPending);
  const label = t("Podsumowanie tygodnia");
  const close = () => { setSelected(undefined); setConfirm(false); };
  const run = (operation: () => Promise<void>) => {
    if (!selected) return;
    return mutation.run(selected.id, async () => {
      await operation();
      close();
      requestAnimationFrame(() => (summary.current ?? document.getElementById("review-note"))?.focus({ preventScroll: true }));
    });
  };
  if (!selected && !items.length) return page.isError
    ? <p role="alert">{t("Nie udało się wczytać Wiedzy")} <Button variant="ghost" onClick={() => void page.refetch()}>{t("Spróbuj ponownie")}</Button></p>
    : null;
  return <>
    <details className="weekly-overview-details weekly-knowledge" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary ref={summary}>{t("Wiedza do powrotu")} · {page.data?.totalCount ?? items.length}<ChevronDown aria-hidden="true" /></summary>
      {items.map(item => {
        const cardId = navigationCardId("knowledge", item.id);
        const excerpt = knowledgeDisplayDetail(item);
        return <div key={item.id} className="weekly-knowledge-row">
          <NavigationLink to={routeForEntity({ type: "knowledge", id: item.id })} returnTo={returnTo} returnLabel={label}
            breadcrumbs={[{ label, to: returnTo }]} sourceCardId={cardId} data-navigation-card-id={cardId}>
            <strong className="line-clamp-2">{item.title}</strong>
            <small>{context(item.id).projects.map(project => project.name).join(" · ") || t("Bez Projektu")}</small>
            {excerpt && <span className="line-clamp-2">{excerpt}</span>}
          </NavigationLink>
          <Button variant="ghost" aria-haspopup="dialog" aria-label={t("Więcej opcji: {0}", item.title)} onClick={() => setSelected(item)}><MoreHorizontal aria-hidden="true" /></Button>
        </div>;
      })}
      <Link className="weekly-overview-text-link" to="/knowledge?revisit=due">{t("Wszystkie powroty")}</Link>
    </details>
    {selected && <Modal open title={selected.title} closeDisabled={mutation.isBusy(selected.id)} onClose={close}>
      <fieldset className="mobile-action-sheet knowledge-sheet" disabled={mutation.isBusy(selected.id)}>
        {confirm ? <>
          <p>{t("Archiwizować wpis?")}</p>
          <Button onClick={() => void run(async () => {
            await setVisibility("knowledge", selected.id, "archived");
            notifyUndo({ event: "archived", message: t("„{0}” przeniesiono do Archiwum.", selected.title), undo: () => setVisibility("knowledge", selected.id, "active") });
          })}>{t("Archiwizuj")}</Button>
          <Button variant="ghost" onClick={() => setConfirm(false)}>{t("Anuluj")}</Button>
        </> : <>
          <Button onClick={() => { close(); requestKnowledgeWork(selected.id, context(selected.id).suggestedProjectId); }}><ListTodo />{t("Utwórz Działanie")}</Button>
          <KnowledgeRevisit item={selected} due run={run} />
          <Button variant="ghost" onClick={() => setConfirm(true)}><Archive />{t("Archiwizuj")}</Button>
        </>}
        {mutation.error(selected.id) && <p role="alert">{mutation.error(selected.id)}</p>}
      </fieldset>
    </Modal>}
  </>;
}
