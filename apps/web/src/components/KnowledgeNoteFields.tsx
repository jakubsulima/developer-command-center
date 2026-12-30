import { t } from "../i18n/language";
import type { ReactNode, KeyboardEvent } from "react";

export function KnowledgeNoteFields({
  idPrefix,
  describedBy,
  content,
  onContentChange,
  title,
  onTitleChange,
  context,
  contextInDetails = false,
  detailsLabel,
  children,
  disabled = false
}: {
  idPrefix: string;
  describedBy?: string;
  content: string;
  onContentChange: (value: string) => void;
  title: string;
  onTitleChange: (value: string) => void;
  context?: string;
  contextInDetails?: boolean;
  detailsLabel?: string;
  children?: ReactNode;
  disabled?: boolean;
}) {
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return <div className="knowledge-note-fields">
    <label className="knowledge-note-content-label" htmlFor={`${idPrefix}-content`}>
      <span className={describedBy ? "field-label" : "sr-only"}>{describedBy ? t("Treść") : t("Treść notatki")}</span>
      <textarea aria-describedby={describedBy} id={`${idPrefix}-content`} required rows={5} placeholder={t("Zapisz myśl…")} value={content} disabled={disabled} onChange={(event) => onContentChange(event.target.value)} onKeyDown={handleKeyDown} />
    </label>
    {context && !contextInDetails ? <p className="knowledge-note-context">{context}</p> : null}
    <details className="knowledge-note-more">
      <summary><span>{detailsLabel ?? <>{t("Więcej")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></>}{context && contextInDetails ? <small className="knowledge-note-context">{context}</small> : null}</span></summary>
      <div className="knowledge-note-more-fields">
        <label className="field-label" htmlFor={`${idPrefix}-title`}>{t("Tytuł")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label>
        <input id={`${idPrefix}-title`} value={title} disabled={disabled} onChange={(event) => onTitleChange(event.target.value)} />
        {children}
      </div>
    </details>
  </div>;
}
