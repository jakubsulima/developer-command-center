import { locale, t } from "../i18n/language";
import { ContextNavigation } from "../components/ContextNavigation";
import { Clock3, History } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useStore } from "../app/useStore";
import { createLocalWorkspaceRepository } from "../data/localWorkspaceRepository";
import { AppShell } from "../components/AppShell";
import { Button, EmptyState, Panel } from "../components/ui";
import { useMemo } from "react";

export function LegacyFocusHistoryPage() {
  const { state, mode } = useStore();
  const { user } = useAuth();
  const { sessionId } = useParams();
  const localRepository = useMemo(() => createLocalWorkspaceRepository(), []);
  const localSession = state.focusSessions.find((item) => item.id === sessionId);
  const legacyQuery = useQuery({
    queryKey: ["legacy-focus-session", sessionId, mode, user?.id],
    enabled: Boolean(sessionId && !localSession),
    queryFn: async () => (mode === "demo"
      ? await localRepository.loadLegacyFocusSession(sessionId!)
      : await (await import("../data/supabaseWorkspaceRepository")).createSupabaseWorkspaceRepository().loadLegacyFocusSession(sessionId!)) ?? null
  });
  const session = localSession ?? legacyQuery.data;
  if (!localSession && legacyQuery.isPending) return <AppShell><EmptyState icon={<History />} title={t("Ładowanie historii")} detail={t("Pobieram zachowany zapis Focus…")} /></AppShell>;
  if (!session && legacyQuery.isError) return <AppShell><EmptyState icon={<History />} title={t("Nie udało się wczytać historii")} detail={t("Spróbuj ponownie pobrać zapis sesji.")} action={<Button loading={legacyQuery.isFetching} onClick={() => void legacyQuery.refetch()}>{t("Spróbuj ponownie")}</Button>} /></AppShell>;
  if (!session) return <AppShell><EmptyState icon={<History />} title={t("Nie znaleziono historycznego wpisu")} detail={t("Ta dawna sesja nie istnieje w bieżącej przestrzeni pracy.")} action={<Link className="button button-primary" to="/review?tab=history">{t("Wróć do historii tygodni")}</Link>} /></AppShell>;
  const goal = state.goals.find((item) => item.id === session.projectId);
  const action = state.actions.find((item) => item.id === session.workItemId);
  const duration = session.endedAt ? Math.max(0, Math.round((new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 60000)) : undefined;
  const parent = goal ? `/goals/${encodeURIComponent(goal.id)}` : "/goals";
  return <AppShell><ContextNavigation current={{ label: action?.title ?? t("Dawna sesja pracy"), to: `/history/focus/${session.id}` }}
    fallbackBreadcrumbs={[]} fallbackReturnTo={parent} fallbackReturnLabel={goal ? t("Grupa: {0}", goal.title) : t("Wróć do grup działań")} showBack /><Panel className="legacy-history"><span className="meta-label">{t("Historia tylko do odczytu")}</span><h1>{action?.title ?? t("Dawna sesja pracy")}</h1><p>{goal?.title}</p><dl><div><dt>{t("Początek")}</dt><dd>{new Date(session.startedAt).toLocaleString(locale)}</dd></div><div><dt>{t("Koniec")}</dt><dd>{session.endedAt ? new Date(session.endedAt).toLocaleString(locale) : t("Brak zapisanego końca")}</dd></div><div><dt><Clock3 />{t("Czas")}</dt><dd>{duration !== undefined ? `${duration} min` : "—"}</dd></div></dl><h2>{t("Zachowana treść")}</h2><pre>{session.scratchpad || t("Brak treści.")}</pre><p className="muted-copy">{t("Ten zapis nie może już uruchomić timera ani utworzyć nowego wpisu.")}</p></Panel></AppShell>;
}
