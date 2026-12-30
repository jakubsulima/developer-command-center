import { t } from "../i18n/language";
import { ArrowRight, BookOpen, ChevronRight, Layers } from "lucide-react";
import { actionGroupType, actionGroupTypeLabels } from "../domain/actionGroups";
import { goalStatusLabels } from "../domain/labels";
import { navigationCardId, type NavigationBreadcrumb } from "../domain/navigation";
import type { Goal, KnowledgeItem } from "../domain/types";
import { NavigationLink } from "./ContextNavigation";
import { KnowledgeKindBadge } from "./KnowledgeKindBadge";
import { Button } from "./ui";

type ProjectNavigation = { breadcrumbs: NavigationBreadcrumb[]; returnTo: string; returnLabel: string };

export function ProjectOverviewContext({ block, goals, knowledge, navigation, knowledgeLoading, knowledgeError, onRetryKnowledge, onShowGoals, onShowKnowledge, reading }: {
  block?: "goals" | "knowledge";
  goals: Goal[];
  knowledge: KnowledgeItem[];
  navigation: ProjectNavigation;
  knowledgeLoading: boolean;
  knowledgeError: boolean;
  onRetryKnowledge: () => void;
  onShowGoals: () => void;
  onShowKnowledge: () => void;
  reading: boolean;
}) {
  return <aside className="project-overview-context" aria-label={t("Kontekst Projektu")}>
    {block !== "knowledge" && <section className="project-overview-card-section" aria-labelledby="project-current-goals-title">
      <div className="project-overview-section-heading">
        <h2 id="project-current-goals-title"><span className="project-overview-icon"><Layers aria-hidden="true" /></span>{t("Bieżące grupy")}</h2>
      </div>
      {goals.length ? <ul className="project-overview-context-list" role="list">{goals.slice(0, 5).map((goal) => {
        const cardId = `overview-${navigationCardId("goal", goal.id)}`;
        return <li key={goal.id} data-navigation-card-id={cardId} tabIndex={-1}>
          <NavigationLink to={`/goals/${encodeURIComponent(goal.id)}`} {...navigation} sourceCardId={cardId}>
            <span className="project-overview-context-copy">
              <strong>{goal.title}</strong>
              <small>{[
                actionGroupTypeLabels[actionGroupType(goal)],
                goal.status === "active" ? undefined : goalStatusLabels[goal.status]
              ].filter(Boolean).join(" · ")}</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </NavigationLink>
        </li>;
      })}</ul> : <p className="project-overview-empty">{t("Brak bieżących grup.")}</p>}
      {goals.length > 5 ? <Button className="project-overview-more" variant="ghost" onClick={onShowGoals}>{t("Wszystkie grupy")} ({goals.length})<ArrowRight aria-hidden="true" /></Button> : null}
    </section>}
    {block !== "goals" && <section className="project-overview-card-section" aria-labelledby="project-recent-knowledge-title">
      <div className="project-overview-section-heading">
        <h2 id="project-recent-knowledge-title"><span className="project-overview-icon"><BookOpen aria-hidden="true" /></span>{reading ? t("Książki i Wiedza") : t("Ostatnia Wiedza")}</h2>
      </div>
      {knowledgeLoading && !knowledge.length ? <p className="project-overview-empty" role="status">{t("Ładowanie Wiedzy Projektu…")}</p> : null}
      {knowledgeError ? <p className="inline-mutation-error" role="alert">{t("Nie udało się odświeżyć Wiedzy.")}{" "}<button type="button" onClick={onRetryKnowledge}>{t("Spróbuj ponownie")}</button></p> : null}
      {knowledge.length ? <ul className="project-overview-context-list" role="list">{knowledge.slice(0, 6).map((item) => {
        const cardId = `overview-${navigationCardId("knowledge", item.id)}`;
        return <li key={item.id} data-navigation-card-id={cardId} tabIndex={-1}>
          <NavigationLink to={`/knowledge/${encodeURIComponent(item.id)}`} {...navigation} sourceCardId={cardId}>
            <span className="project-overview-context-copy">
              <strong>{item.title}</strong>
              <span className="project-overview-knowledge-meta"><KnowledgeKindBadge kind={item.type} />{item.resourceAuthor ? <small>{item.resourceAuthor}</small> : null}</span>
            </span>
            <ChevronRight aria-hidden="true" />
          </NavigationLink>
        </li>;
      })}</ul> : !knowledgeLoading && !knowledgeError ? <p className="project-overview-empty">{t("Nie ma jeszcze powiązanej Wiedzy.")}</p> : null}
      {knowledge.length > 6 ? <Button className="project-overview-more" variant="ghost" onClick={onShowKnowledge}>{t("Cała Wiedza Projektu")} ({knowledge.length})<ArrowRight aria-hidden="true" /></Button> : null}
    </section>}
  </aside>;
}
