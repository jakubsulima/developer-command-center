import { t } from "../i18n/language";
export function describeMutationError(error: unknown, fallback = t("Nie udało się zapisać zmiany.")) {
  const message = error instanceof Error ? error.message : String(error);
  if (/next_action_changed|next_action_not_ready|goal_not_found/i.test(message)) return t("Grupa się zmieniła. Sprawdź aktualne Działania.");
  if (/invalid_action_priority/i.test(message)) return t("Wybierz prawidłowy priorytet Działania.");
  if (/action_not_found/i.test(message)) return t("Działanie jest niedostępne.");
  if (/knowledge_source_already_linked/i.test(message)) return t("Notatka ma już źródło.");
  if (/action_is_archived/i.test(message)) return t("Działanie znajduje się w Archiwum.");
  if (/action_visibility_unchanged|action_visibility_command_conflict/i.test(message)) return t("Widoczność Działania zmieniła się. Odśwież widok i spróbuj ponownie.");
  if (/action_version_conflict/i.test(message)) return t("Działanie zmieniło się w międzyczasie. Odśwież widok i spróbuj ponownie.");
  if (/version_conflict/i.test(message)) return t("Rekord zmienił się w międzyczasie. Odśwież widok i spróbuj ponownie.");
  return message || fallback;
}
