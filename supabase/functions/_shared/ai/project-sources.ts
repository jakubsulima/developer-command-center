import type { Source } from "./assist.ts";

type RecordFields = { id:string; version?:number; updatedAt?:string; createdAt?:string };
export interface ProjectData {
  workspaceId: string;
  areas: (RecordFields & {name:string; description?:string})[];
  goals: (RecordFields & {title:string; outcome:string})[];
  actions: (RecordFields & {title:string; detail:string; status:string; blocker?:string})[];
  progressEntries: (RecordFields & {content:string; kind:string})[];
  knowledge: (RecordFields & {title:string; detail:string; type:string})[];
}

// Only keys visible in the reviewed export are eligible. Never add another library item by ID.
export function projectSources(data: ProjectData, id:string, keys:string[]): Source[] {
  if (data.areas.length !== 1 || data.areas[0].id !== id || !Array.isArray(keys) ||
      !keys.includes("project:"+id) || keys.length > 56 || new Set(keys).size !== keys.length) throw new Error("invalid_scope");
  const sources: Source[] = [];
  function add(type:string, item:RecordFields, title:string, detail:string, kind=type) {
    const key = type + ":" + item.id;
    if (keys.includes(key)) sources.push({ key, title, detail:detail ?? "", kind, revision:[item.version,item.updatedAt,item.createdAt].join("/") });
  }
  for (const p of data.areas) add("project",p,p.name,p.description ?? "");
  for (const g of data.goals.slice(0,20)) add("goal",g,g.title,g.outcome);
  for (const a of data.actions.slice(0,20)) {
    if (["ready","testing","blocked","in_progress"].includes(a.status)) add("action",a,a.title,[a.detail,a.blocker].filter(Boolean).join("\n"),a.status);
  }
  for (const p of data.progressEntries.slice(0,5)) add("progress",p,"",p.content,p.kind);
  for (const k of data.knowledge.slice(0,10)) add("knowledge",k,k.title,k.detail,k.type);
  if (sources.length !== keys.length) throw new Error("stale");
  return sources;
}
