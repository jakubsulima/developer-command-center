import { t } from "../i18n/language";

export function humanizeEntityReferences(text: string, labels: Array<[string, string]>) {
  const withEntityNames = labels.reduce((result, [id, label]) => result.includes(id) ? result.replaceAll(id, t("„{0}”", label)) : result, text);
  const shortReferences = new Map<string, string | null>();
  for (const [id, label] of labels) {
    if (!/^[0-9a-f]{8}-/i.test(id)) continue;
    const prefix = id.slice(0, 8).toLowerCase();
    if (!shortReferences.has(prefix)) shortReferences.set(prefix, label);
    else if (shortReferences.get(prefix) !== label) shortReferences.set(prefix, null);
  }
  const withShortNames = withEntityNames.replace(/\b[0-9a-f]{8}\b/gi, (reference) => {
    const label = shortReferences.get(reference.toLowerCase());
    return label ? t("„{0}”", label) : reference;
  });

  return withShortNames
    .replace(/\bgoalIds\b/gi, t("Grupy działań"))
    .replace(/\bgoalId\b/gi, t("Grupa działań"))
    .replace(/\bactionIds\b/gi, t("Działania"))
    .replace(/\bactionId\b/gi, t("Działanie"))
    .replace(/\bsignalKeys?\b/gi, t("sygnały"))
    .replace(/\bopenActions\b/gi, t("otwarte Działania"))
    .replace(/\bmimo 1 completed7Days\b/gi, t("mimo jednego Działania ukończonego w ostatnich 7 dniach"))
    .replace(/\bcompleted7Days\b/gi, t("Działania ukończone w ostatnich 7 dniach"))
    .replace(/\bcompletedInWindow\b/gi, t("Działania ukończone w okresie analizy"))
    .replace(/\bcompleted28Days\b/gi, t("Działania ukończone w wybranym okresie analizy"))
    .replace(/\brecentProgress\b/gi, t("ostatnie wpisy postępu"))
    .replace(/\blastActivityAt\b/gi, t("data ostatniej aktywności"))
    .replace(/\bprogress (?:entry|log)\b/gi, t("wpis postępu"))
    .replace(/\binactivity\b/gi, t("nieaktywności"))
    .replace(/\bmissing[_-]criteria\b/gi, t("brak kryteriów sukcesu"))
    .replace(/\bmissing[_-]next[_-]action\b/gi, t("brak następnego Działania"))
    .replace(/\bblocked[_-]actions\b/gi, t("zablokowane Działania"))
    .replace(/\boverdue[_-]actions\b/gi, t("zaległe Działania"))
    .replace(/\boverdue[_-]goal\b/gi, t("przekroczony termin grupy"))
    .replace(/\bdue[_-]soon\b/gi, t("bliski termin"))
    .replace(/\btoo[_-]many[_-]open[_-]actions\b/gi, t("zbyt wiele otwartych Działań"))
    .replace(/stallują/gi, t("wstrzymują"))
    .replace(/\b(brak)\s+brak\b/gi, "$1");
}
