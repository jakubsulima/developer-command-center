import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useStore } from "../app/useStore";
import { recentKnowledgeIds } from "../domain/recentKnowledge";
import { routeForEntity } from "../domain/routes";
import { t } from "../i18n/language";
import { NavigationLink } from "./ContextNavigation";
import { Button } from "./ui";

export function RecentKnowledge({ storageKey, returnTo, demo }: { storageKey: string; returnTo: string; demo: boolean }) {
  const { state } = useStore();
  const [ids, setIds] = useState(() => recentKnowledgeIds(storageKey));
  const [all, setAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const query = useQuery({
    queryKey: ["knowledge-recent", storageKey, ids],
    enabled: !demo && Boolean(ids.length && state.workspaceId),
    queryFn: async () => (await import("../data/supabaseWorkspaceRepository")).loadRecentKnowledge(state.workspaceId!, ids)
  });
  const available = demo ? state.knowledge.filter(item => !item.archivedAt && !item.trashedAt)
    : query.isFetching || query.isError ? [] : query.data ?? [];
  const items = ids.flatMap(id => available.find(item => item.id === id) ?? []);
  if (!items.length) return null;
  return <details className="recent-knowledge">
    <summary>{t("Ostatnio otwierane")} · {items.length}</summary>
    {items.slice(0, all ? 5 : 3).map(item => <NavigationLink key={item.id}
      to={routeForEntity({ type: "knowledge", id: item.id })} breadcrumbs={[{ label: t("Wiedza"), to: returnTo }]}
      returnTo={returnTo} returnLabel={t("Wróć do Wiedzy")}>{item.title}</NavigationLink>)}
    {items.length > 3 && !all && <Button variant="ghost" onClick={() => setAll(true)}>{t("Pokaż więcej")}</Button>}
    <Button variant="ghost" onClick={() => {
      try { localStorage.removeItem(storageKey); setIds([]); }
      catch { setFailed(true); }
    }}>{t("Wyczyść historię")}</Button>
    {failed && <p role="alert">{t("Nie udało się wyczyścić historii na tym urządzeniu.")}</p>}
  </details>;
}
