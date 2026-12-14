import { fingerprint, validateClaims, type AssistRequest, type Source } from "../../../../supabase/functions/_shared/ai/assist";
import { language, t } from "../i18n/language";

export async function requestAssist(mode: "demo" | "supabase", scope: Pick<AssistRequest,"id"|"workspaceId"|"projectId"|"operation"|"keys">, sources: Source[]) {
  if (mode === "demo") {
    if (scope.operation === "project_summary") {
      const claims = sources.flatMap(source => {
        const section = source.kind === "decision" ? "decisions" : ["result","artifact"].includes(source.kind) ? "results"
          : source.key.startsWith("action:") || source.kind === "blocker" ? "open" : undefined;
        if (!section) return [];
        const text = [source.title,source.detail].filter(Boolean).join(" · ").replace(/\s+/g," ").slice(0,200);
        return text ? [{section,text,reason:"",ids:[source.key]}] : [];
      });
      return {generatedAt:new Date().toISOString(), claims:validateClaims({claims:["decisions","results","open"].flatMap(section => claims.filter(c => c.section === section).slice(0,3))},sources)};
    }
    const title = sources[0].title;
    return { generatedAt: new Date().toISOString(), claims: validateClaims({ claims: title && !/^https?:/i.test(title) ? [{
      section:"proposal", text:t("Sprawdź w praktyce „{0}”",title.slice(0,150)), reason:t("Ten krok pozwoli sprawdzić zastosowanie wpisu."), ids:[sources[0].key]
    }] : [] }, sources) };
  }
  const { getSupabase } = await import("../lib/supabase");
  const digest = await fingerprint(sources);
  const { data,error } = await getSupabase().functions.invoke("ai-assist",{ body:{ ...scope, language, consent:true, digest } });
  if (error || data?.digest !== digest || !Number.isFinite(Date.parse(data.generatedAt))) throw new Error("unavailable");
  return { generatedAt: String(data.generatedAt), claims: validateClaims({claims:data.claims},sources) };
}
