import { knowledgeDisplayDetail } from "../domain/knowledgeNote";
import { t } from "../i18n/language";
import { useSyncExternalStore } from "react";
import { ExternalLink } from "lucide-react";
import { useStore } from "../app/useStore";
import { safeHttpUrl } from "../domain/http-url";
import { resolveKnowledgeProjectContexts } from "../domain/knowledge";
import { readingStatusLabels } from "../domain/labels";
import { navigationCardId } from "../domain/navigation";
import { readingPositionLabel } from "../domain/readingProgress";
import type { KnowledgeItem } from "../domain/types";
import { NavigationLink } from "./ContextNavigation";
import { KnowledgeKindBadge } from "./KnowledgeKindBadge";
import { Badge } from "./ui";
import { Modal } from "./Modal";
import { PreviewPanel } from "./PreviewPanel";

const widePreviewQuery = "(min-width: 1440px)";
const widePreview = () => window.matchMedia(widePreviewQuery).matches;
function subscribeToPreviewWidth(listener: () => void) {
  const media = window.matchMedia(widePreviewQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export function KnowledgePreview({ item, outsideList, sourceBook, returnTo, onClose }: {
  item: KnowledgeItem;
  outsideList?: boolean;
  sourceBook?: KnowledgeItem;
  returnTo: string;
  onClose: () => void;
}) {
  const { state } = useStore();
  const wide = useSyncExternalStore(subscribeToPreviewWidth, widePreview, () => false);
  const breadcrumbs = [{ label: t("Wiedza"), to: returnTo }];
  const navigation = { breadcrumbs, returnTo, returnLabel: t("Wróć do Wiedzy"), sourceCardId: navigationCardId("knowledge", item.id) };
  const projectIds = new Set(resolveKnowledgeProjectContexts(state, item.id).map((context) => context.projectId));
  const projects = state.areas.filter((project) => projectIds.has(project.id));
  const goalIds = new Set(state.knowledgeLinks.filter((link) => link.knowledgeItemId === item.id && link.goalId).map((link) => link.goalId));
  const goals = state.goals.filter((goal) => goalIds.has(goal.id));
  const sourceHref = safeHttpUrl(item.sourceUrl);

  const body = knowledgeDisplayDetail(item);
  const content = <>
    <div className="knowledge-preview-meta">{item.resourceFormat === "book" ? <Badge>{t("Książka")}</Badge> : <KnowledgeKindBadge kind={item.type} />}{item.trashedAt ? <span>{t("W Koszu")}</span> : item.archivedAt ? <span>{t("W Archiwum")}</span> : null}</div>
    {outsideList ? <p className="muted-copy">{t("Tego wpisu obecnie nie widać na liście.")}</p> : null}
    {item.resourceFormat === "book" ? <p className="knowledge-preview-book">{[item.resourceAuthor, item.readingStatus ? readingStatusLabels[item.readingStatus] : undefined, readingPositionLabel(item)].filter(Boolean).join(" · ")}</p> : null}
    {body || !item.detail ? <section className="knowledge-preview-content" aria-label={t("Treść Wiedzy")}><h3>{t("Treść")}</h3><div className="knowledge-preview-body">{body || t("Brak treści. Szczegóły możesz dodać w pełnym widoku.")}</div></section> : null}
    {sourceBook ? <NavigationLink className="knowledge-preview-source" to={`/knowledge/${encodeURIComponent(sourceBook.id)}`} {...navigation}>{t("Źródło:")}{" "}{sourceBook.title}</NavigationLink> : null}
    {sourceHref ? <a className="knowledge-preview-source" href={sourceHref} target="_blank" rel="noopener noreferrer">{t("Otwórz źródło")}<ExternalLink aria-hidden="true" /></a> : null}
    {projects.length || goals.length ? <section className="knowledge-preview-context"><h3>{t("Powiązania")}</h3>{projects.map((project) => <NavigationLink key={project.id} to={`/projects/${encodeURIComponent(project.id)}`} {...navigation}><span>{t("Projekt")}</span>{project.name}</NavigationLink>)}{goals.map((goal) => <NavigationLink key={goal.id} to={`/goals/${encodeURIComponent(goal.id)}`} {...navigation}><span>{t("Grupa działań")}</span>{goal.title}</NavigationLink>)}</section> : null}
    <div className="desktop-preview-footer"><NavigationLink className="button button-secondary" to={`/knowledge/${encodeURIComponent(item.id)}`} {...navigation}>{t("Otwórz pełny widok")}</NavigationLink></div>
  </>;
  return wide
    ? <PreviewPanel id="knowledge-preview" className="knowledge-preview" label={t("Podgląd Wiedzy")} title={item.title} focusKey={item.id} onClose={onClose}>{content}</PreviewPanel>
    : <Modal open title={item.title} className="knowledge-preview-dialog" onClose={onClose}><div id="knowledge-preview">{content}</div></Modal>;
}
