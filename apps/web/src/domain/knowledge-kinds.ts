import { t } from "../i18n/language";
import type { KnowledgeKind } from "./types";

export type CreatableKnowledgeKind = Extract<KnowledgeKind, "note" | "resource" | "decision">;

export const creatableKnowledgeKinds = ["note", "resource", "decision"] as const satisfies readonly CreatableKnowledgeKind[];
export const filterableKnowledgeKinds = [...creatableKnowledgeKinds, "artifact", "investigation"] as const satisfies readonly KnowledgeKind[];
export const knowledgeSectionSize = 3;
export const knowledgeSectionLabels: Record<KnowledgeKind, string> = {
  note: t("Notatki"),
  resource: t("Materiały"),
  decision: t("Decyzje"),
  artifact: t("Rezultaty"),
  investigation: t("Poszukiwania")
};

export function isFilterableKnowledgeKind(
  kind: string,
): kind is (typeof filterableKnowledgeKinds)[number] {
  return filterableKnowledgeKinds.includes(
    kind as (typeof filterableKnowledgeKinds)[number],
  );
}

export const knowledgeKindGuidance: Record<CreatableKnowledgeKind, {
  label: string;
  example: string;
  description: string;
  titleLabel: string;
  titlePlaceholder: string;
  detailLabel: string;
  detailPlaceholder: string;
  detailRequired: boolean;
  saveLabel: string;
}> = {
  note: {
    example: t("Notatka — mój wniosek"),
    label: t("Notatka"),
    description: t("Własny zapis, obserwacja lub wniosek."),
    titleLabel: t("Tytuł notatki"),
    titlePlaceholder: t("Np. Wniosek z rozmowy z zespołem"),
    detailLabel: t("Treść notatki"),
    detailPlaceholder: t("Zapisz kontekst, obserwacje i to, do czego chcesz wrócić."),
    detailRequired: false,
    saveLabel: t("Zapisz notatkę")
  },
  resource: {
    example: t("Materiał — źródło, do którego wrócę"),
    label: t("Materiał"),
    description: t("Zewnętrzne źródło, dokumentacja lub link."),
    titleLabel: t("Nazwa materiału"),
    titlePlaceholder: t("Np. Dokumentacja indeksów PostgreSQL"),
    detailLabel: t("Do czego mi się przyda?"),
    detailPlaceholder: t("Wykorzystam przy następnym przeglądzie zapytań"),
    detailRequired: false,
    saveLabel: t("Zapisz materiał")
  },
  decision: {
    example: t("Decyzja — co wybieram i dlaczego"),
    label: t("Decyzja"),
    description: t("Podjęty wybór wraz z jego uzasadnieniem."),
    titleLabel: t("Co zostało zdecydowane?"),
    titlePlaceholder: t("Np. Używamy PostgreSQL jako głównej bazy"),
    detailLabel: t("Uzasadnienie i konsekwencje"),
    detailPlaceholder: t("Dlaczego ta decyzja zapadła i co z niej wynika?"),
    detailRequired: true,
    saveLabel: t("Zapisz decyzję")
  }
};

export function isCreatableKnowledgeKind(kind: KnowledgeKind): kind is CreatableKnowledgeKind {
  return creatableKnowledgeKinds.includes(kind as CreatableKnowledgeKind);
}
