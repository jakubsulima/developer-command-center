import { t } from "../i18n/language";
import { CalendarDays, Check, Edit3, Inbox, Sparkles, ThumbsDown, ThumbsUp, X } from "lucide-react";
import type { AIInboxTriageFeedbackRating, AIInboxTriageProposal } from "../domain/aiInboxTriage";
import type { AppState } from "../domain/types";
import { Badge, Button } from "./ui";
import { knowledgeKindLabels } from "../domain/labels";

const decisionLabels = { goal: t("Grupa działań"), action: t("Działanie"), knowledge: t("Wiedza"), keep_inbox: t("Pozostaw w Skrzynce") } as const;
const confidenceLabels = { low: t("niska pewność"), medium: t("średnia pewność"), high: t("wysoka pewność") } as const;

export function AIInboxTriagePreview({ proposal, state, onApprove, onEdit, onReject, onFeedback }: {
  proposal: AIInboxTriageProposal;
  state: AppState;
  onApprove: () => void;
  onEdit: () => void;
  onReject: () => void;
  onFeedback: (rating: AIInboxTriageFeedbackRating) => void;
}) {
  const content = proposal.proposal;
  const linked = content.linkedType === "goal"
    ? state.goals.find((goal) => goal.id === content.linkedId)?.title
    : content.linkedType === "project" ? state.projects.find((project) => project.id === content.linkedId)?.name : undefined;
  return <div className="ai-inbox-preview">
    <div className="ai-inbox-preview-kicker"><Sparkles />{t("Propozycja AI")}{" "}<Badge tone={content.confidence === "high" ? "success" : content.confidence === "medium" ? "warning" : "neutral"}>{confidenceLabels[content.confidence]}</Badge></div>
    <div className="ai-inbox-preview-result"><span><small>{t("Proponowany rezultat")}</small><strong>{decisionLabels[content.decision]}</strong></span>{content.decision === "keep_inbox" ? <Inbox /> : <Check />}</div>
    <p className="ai-inbox-preview-reason">{content.reason}</p>
    {content.title ? <div className="ai-inbox-preview-field"><small>{t("Tytuł")}</small><strong>{content.title}</strong></div> : null}
    {content.detail ? <div className="ai-inbox-preview-field"><small>{content.decision === "goal" ? t("Oczekiwany rezultat") : t("Treść / opis")}</small><p>{content.detail}</p></div> : null}
    {content.knowledgeKind ? <div className="ai-inbox-preview-field"><small>{t("Rodzaj Wiedzy")}</small><strong>{knowledgeKindLabels[content.knowledgeKind]}</strong></div> : null}
    {linked ? <div className="ai-inbox-preview-field"><small>{t("Powiązanie")}</small><strong>{content.linkedType === "goal" ? t("Grupa działań") : t("Projekt")}: {linked}</strong></div> : null}
    {content.targetDate ? <div className="ai-inbox-preview-field"><small><CalendarDays />{t("Termin")}</small><strong>{content.targetDate}</strong></div> : null}
    <p className="ai-inbox-preview-safety">{t("Nic nie zostanie zapisane bez Twojego zatwierdzenia.")}</p>
    <div className="modal-actions ai-inbox-preview-actions"><Button variant="ghost" onClick={onReject}><X />{t("Odrzuć")}</Button>{content.decision === "keep_inbox" ? <Button onClick={onApprove}>{t("Pozostaw w Skrzynce")}</Button> : <><Button onClick={onEdit}><Edit3 />{t("Edytuj")}</Button><Button variant="primary" onClick={onApprove}><Check />{t("Zatwierdź")}</Button></>}</div>
    <div className="ai-feedback" role="group" aria-label={t("Oceń propozycję AI")}><span>{t("Pomocna?")}</span><button type="button" aria-label={t("Przydatna")} onClick={() => onFeedback("helpful")}><ThumbsUp /></button><button type="button" aria-label={t("Nieprzydatna")} onClick={() => onFeedback("not_helpful")}><ThumbsDown /></button></div>
  </div>;
}
