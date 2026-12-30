import { describe, expect, it } from "vitest";
import { categoryPresetSuggestion, normalizeProjectPreset, projectPresets, resolveLayout, validLayout } from "./projectPresets";

describe("Project presets", () => {
  it("uses one common category suggestion and defaults conflicts to Standard", () => {
    const categories = [
      { id: "reading", name: "Czytanie", color: "blue", defaultPreset: "reading" as const },
      { id: "learning", name: "Nauka", color: "violet", defaultPreset: "reading" as const },
      { id: "work", name: "Praca", color: "green", defaultPreset: "standard" as const }
    ];
    expect(categoryPresetSuggestion(categories, ["reading", "learning"])).toEqual({ preset: "reading", conflict: false });
    expect(categoryPresetSuggestion(categories, ["reading", "work"])).toEqual({ preset: "standard", conflict: true });
    expect(categoryPresetSuggestion(categories, [])).toEqual({ preset: "standard", conflict: false });
  });

  it("provides an explicit Reading Library default view and stable legacy fallback", () => {
    expect(projectPresets.reading.defaultView).toBe("knowledge");
    expect(normalizeProjectPreset(undefined)).toBe("standard");
    expect(normalizeProjectPreset("unknown")).toBe("standard");
  });
});

it("resolves every nonempty selection and keeps inherited order independent", () => {
  const tabs = projectPresets.standard.sectionOrder;
  for (let mask = 1; mask < 16; mask++) {
    const hidden = tabs.filter((_, i) => !(mask & (1 << i)));
    const layout = resolveLayout("standard", undefined, { hidden });
    expect(validLayout({ hidden })).toBe(true);
    expect(layout.visible).toEqual(tabs.filter(tab => !hidden.includes(tab)));
    expect(layout.defaultView).toBe(layout.visible[0]);
  }
  expect(validLayout({ hidden: tabs })).toBe(false);
  expect(validLayout({ overview: [] })).toBe(false);
  expect(validLayout({ sectionOrder: [...tabs.slice(1), "goals"] })).toBe(false);
  expect(validLayout({ shortcuts: ["book", "book"] })).toBe(false);
  expect(resolveLayout("reading", undefined, { books: false }).primary).toBe("resource");
  expect(resolveLayout("study", undefined, { books: true, primary: "book" }).primary).toBe("book");
});
