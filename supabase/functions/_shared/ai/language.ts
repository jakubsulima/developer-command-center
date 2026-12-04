export type OutputLanguage = "pl" | "en";

export function parseOutputLanguage(value: unknown): OutputLanguage {
  if (value === undefined || value === "pl") return "pl";
  if (value === "en") return "en";
  throw new Error("invalid_request");
}
