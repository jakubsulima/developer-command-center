export function recentKnowledgeKey(mode: string, user?: string, workspace?: string) {
  if (!user || (!workspace && mode !== "demo")) return;
  return "command-recent-knowledge:" + JSON.stringify([mode, user, workspace]);
}

export function recentKnowledgeIds(key: string) {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(ids)) return [...new Set(ids.filter((id): id is string => typeof id === "string" && Boolean(id)))].slice(0, 5);
  } catch { /* History is optional on devices with blocked storage. */ }
  return [];
}

export function rememberKnowledge(key: string, id: string) {
  try {
    const ids = [id, ...recentKnowledgeIds(key).filter(previous => previous !== id)];
    localStorage.setItem(key, JSON.stringify(ids.slice(0, 5)));
  } catch { /* The detail remains available without history. */ }
}
