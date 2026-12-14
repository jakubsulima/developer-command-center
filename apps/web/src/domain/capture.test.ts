import { describe, expect, it } from "vitest";
import { normalizeCapture, suggestCaptureKind } from "./capture";

describe("normalizeCapture", () => {
  it("preserves raw text and automatically recognizes safe web URLs", () => {
    expect(normalizeCapture("  notatka  ")).toEqual({ content: "  notatka  ", kind: "text" });
    expect(normalizeCapture(" https://www.example.com/path ")).toEqual({ content: " https://www.example.com/path ", kind: "link", previewDomain: "example.com" });
  });
  it("rejects invalid links and asset-less capture kinds", () => {
    expect(() => normalizeCapture("javascript:alert(1)", "link")).toThrow("invalid_capture_url");
    expect(() => normalizeCapture("nagranie", "voice")).toThrow("capture_asset_required");
    expect(() => normalizeCapture("plik", "file")).toThrow("capture_asset_required");
  });
  it.each([
    "https://runrepeat.com/\nStrona z ocenami butów",
    "https://runrepeat.com/ Strona z ocenami butów",
    "https://example.com/\tpath",
    "https://example.com/\npath",
    "https://example.com/\n",
    "https:example.com"
  ])("keeps mixed content as text instead of a URL: %j", (content) => {
    expect(normalizeCapture(content)).toEqual({ content, kind: "text" });
    expect(() => normalizeCapture(content, "link")).toThrow("invalid_capture_url");
  });
});

it.each([
  ["https://example.org/?q=a", "resource"], ["Sprawdzić logi", "action"], ["Test backup", "action"],
  ["Obserwacja: działa.\nDruga linia", "note"], ["I noticed a delay", "note"],
  ["Check this?", undefined], ["Zrobić test https://example.org", undefined],
  ["https://a.org https://b.org", undefined], ["Decyzja", undefined], ["abc", undefined],
  ["Obserwacja: trwa długo\nSprawdzić logi", undefined]
])("lokalna sugestia dla %s", (text, expected) => expect(suggestCaptureKind(text!)).toBe(expected));
