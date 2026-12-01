import { beforeEach, describe, expect, it } from "vitest";
import { english } from "./en";

describe("application language", () => {
  beforeEach(() => localStorage.setItem("command-center-language", "en"));

  it("uses the saved language, localizes dates, and preserves interpolated text", async () => {
    const { language, locale, t } = await import("./language");
    const { formatActionDate } = await import("../domain/actionPresentation");
    expect(language).toBe("en");
    expect(locale).toBe("en-GB");
    expect(t("Działanie: {0}", "Moje działanie {1}")).toBe("Action: Moje działanie {1}");
    expect(formatActionDate("2026-03-07", "Europe/Warsaw")).toMatch(/7 Mar/);
  });

  it("translates unedited demo examples and keeps edited titles", async () => {
    const { demoState, normalizeDemoWorkspace } = await import("../data/demo");
    const saved = structuredClone(demoState);
    const example = saved.actions.find(({ id }) => id === "action-budget-today")!;
    example.title = "Mój nowy tytuł";
    example.detail = "Rachunki, subskrypcje i raty";

    const restored = normalizeDemoWorkspace(saved);
    expect(restored.actions.find(({ id }) => id === example.id)).toMatchObject({
      title: "Mój nowy tytuł",
      detail: "Bills, subscriptions, and installments",
    });
    expect(saved.actions.find(({ id }) => id === example.id)?.detail).toBe("Rachunki, subskrypcje i raty");
  });

  it("uses current-language navigation after restoring an older history entry", async () => {
    const { readNavigationState } = await import("../domain/navigation");
    expect(readNavigationState({
      returnTo: "/actions",
      returnLabel: "Wszystkie Działania",
      breadcrumbs: [{ label: "Działania", to: "/actions" }],
      scrollY: 40,
    })).toMatchObject({ returnTo: "/actions", returnLabel: "Back", breadcrumbs: [], scrollY: 40 });
  });

  it("keeps the placeholders for each translated message", () => {
    const placeholders = (message: string) => [...new Set(message.match(/\{\d+\}/g) ?? [])].sort();
    for (const [source, translation] of Object.entries(english)) {
      expect(placeholders(translation), source).toEqual(placeholders(source));
    }
  });

  it("uses English AI prompts only when selected", async () => {
    const { buildGoalReviewSystemPrompt } = await import("../../../../supabase/functions/_shared/ai/goal-review-prompt");
    const { buildInboxTriageSystemPrompt } = await import("../../../../supabase/functions/_shared/ai/inbox-triage-prompt");
    const { parseOutputLanguage } = await import("../../../../supabase/functions/_shared/ai/language");
    expect(parseOutputLanguage(undefined)).toBe("pl");
    expect(parseOutputLanguage("en")).toBe("en");
    expect(() => parseOutputLanguage("fr")).toThrow("invalid_request");
    expect(buildGoalReviewSystemPrompt("prompt", "en")).toContain("write all generated text in English");
    expect(buildInboxTriageSystemPrompt("en")).toContain("Write generated text in English");
    expect(buildInboxTriageSystemPrompt()).toContain("Odpowiadaj po polsku");
  });
});
