import { t } from "../i18n/language";
import type { InboxKind } from "./types";

export interface NormalizedCapture {
  content: string;
  kind: "text" | "link";
  previewDomain?: string;
}

export function captureErrorMessage(code: string) {
  if (code === "invalid_capture_url" || code === "invalid_capture_protocol") return t("Podaj pełny adres HTTP lub HTTPS, np. https://example.com.");
  if (code === "capture_content_required") return t("Wpisz treść przechwycenia.");
  if (code === "capture_asset_required") return t("Ten typ przechwycenia wymaga załącznika.");
  if (code === "invalid_knowledge_source_url") return t("Podaj pełny adres HTTP lub HTTPS, np. https://example.com.");
  if (code === "routine_interval_invalid") return t("Interwał Rutyny musi być liczbą całkowitą od 1 do 99.");
  if (code === "routine_start_required") return t("Podaj datę początku Rutyny.");
  if (code === "routine_weekday_required") return t("Wybierz co najmniej jeden dzień tygodnia.");
  if (code === "decision_detail_required") return t("Uzasadnienie decyzji jest wymagane.");
  return t("Nie udało się zapisać. Spróbuj ponownie.");
}

export function normalizeCapture(raw: string, requestedKind?: InboxKind): NormalizedCapture {
  const content = raw;
  const candidate = raw.trim();
  if (!candidate) throw new Error("capture_content_required");
  if (requestedKind === "voice" || requestedKind === "file") throw new Error("capture_asset_required");
  let parsed: URL | undefined;
  try { parsed = new URL(candidate); } catch { /* A regular text capture is valid. */ }
  // URL() accepts spaces and removes line breaks. The database accepts only
  // a standalone URL (with optional ASCII space padding), so keep mixed input as text.
  const isWebUrl = /^https?:\/\//i.test(candidate)
    && !/\s/.test(raw.replace(/^ +| +$/g, ""))
    && (parsed?.protocol === "http:" || parsed?.protocol === "https:");
  if (requestedKind === "link" && !isWebUrl) throw new Error("invalid_capture_url");
  return isWebUrl
    ? { content, kind: "link", previewDomain: parsed!.hostname.replace(/^www\./, "") }
    : { content, kind: "text" };
}

// A standalone URL wins even if its query contains a question mark.
export function suggestCaptureKind(raw: string) {
  const text = raw.trim();
  if (!text) return;
  if ((text.match(/https?:\/\//gi)?.length ?? 0) > 1) return;
  if (normalizeCapture(text).kind === "link") return "resource";
  if (/https?:\/\/|www\.|\?/i.test(text)) return;
  const step = /^(sprawdzić|zrobić|przetestować|check|do|test)\s+\S/iu;
  if (step.test(text) && !/[\n;]|[.!]\s/.test(text)) return "action";
  if (text.split(/[\n;]|[.!]\s/).some((part) => step.test(part.trim()))) return;
  if (/^(zauważył[ae]m|obserwacja|i noticed|observation)[:,]?\s+\S/iu.test(text)) return "note";
}

export function captureList(text: string) {
  const lines = text.split(/\r?\n/).filter(line => line.trim());
  const points = lines.map(line => line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/u)?.[1]?.trim());
  return points.length > 1 && points.every(Boolean) ? points as string[] : [];
}
