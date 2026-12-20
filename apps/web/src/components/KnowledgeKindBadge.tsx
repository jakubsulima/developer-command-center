import { t } from "../i18n/language";
import { CircleCheck, FileText, GitBranch, Library, Search } from "lucide-react";
import type { KnowledgeKind } from "../domain/types";
import { knowledgeKindLabels } from "../domain/labels";

const icons = { note: FileText, resource: Library, decision: GitBranch, artifact: CircleCheck, investigation: Search } as const;

export function KnowledgeKindBadge({ kind, compact = false, iconOnly = false }: { kind: KnowledgeKind; compact?: boolean; iconOnly?: boolean }) {
  const Icon = icons[kind];
  return <span aria-hidden={iconOnly || undefined} className={`knowledge-kind-badge knowledge-kind-${kind}${compact ? " knowledge-kind-compact" : ""}`} aria-label={iconOnly ? undefined : t("Typ Wiedzy: {0}", knowledgeKindLabels[kind])}><Icon aria-hidden="true" />{!iconOnly && <span>{knowledgeKindLabels[kind]}</span>}</span>;
}
