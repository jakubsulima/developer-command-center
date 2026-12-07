import { t } from "../i18n/language";
export function describeMutationError(error: unknown, fallback = t("Nie udało się zapisać zmiany.")) {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid_action_priority/i.test(message)) return t("Wybierz prawidłowy priorytet Działania.");
  if (/action_version_conflict/i.test(message)) return t("Działanie zmieniło się w międzyczasie. Odśwież widok i spróbuj ponownie.");
  if (/version_conflict/i.test(message)) return t("Rekord zmienił się w międzyczasie. Odśwież widok i spróbuj ponownie.");
  return message || fallback;
}
