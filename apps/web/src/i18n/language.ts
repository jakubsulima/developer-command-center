import { english } from "./en";

export type Language = "pl" | "en";
const languageKey = "command-center-language";
const translations: Readonly<Record<string, string>> = english;

function readLanguage(): Language {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(languageKey) === "en" ? "en" : "pl";
  } catch {
    return "pl";
  }
}

// A page load uses one language for both rendering and module-level labels.
export const language = readLanguage();
export const locale = language === "en" ? "en-GB" : "pl-PL";

export function changeLanguage(next: Language) {
  if (next === language) return true;
  try {
    window.localStorage.setItem(languageKey, next);
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

export function translate(targetLanguage: Language, source: string, ...values: unknown[]): string {
  const pattern = targetLanguage === "en" && Object.hasOwn(translations, source) ? translations[source]! : source;
  return values.length ? pattern.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)])) : pattern;
}

export function t(source: string, ...values: unknown[]): string {
  return translate(language, source, ...values);
}
