import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { ContextBundle } from "../../../../packages/ai-context/src/index";
import { projectSources } from "../../../../supabase/functions/_shared/ai/project-sources";
import type { ContextData } from "../domain/aiContext";
import { requestAssist } from "../data/assist";
import { useStore } from "../app/useStore";
import { locale,t } from "../i18n/language";
import { Button } from "./ui";

const sections = {decisions:t("Ustalenia"),results:t("Rezultaty"),open:t("Otwarte sprawy")};

export function ProjectSummary({data,bundle,partial,compact=false}: {
  data:ContextData; bundle:ContextBundle; partial:boolean; compact?:boolean;
}) {
  const { mode } = useStore();
  const [result,setResult] = useState<Awaited<ReturnType<typeof requestAssist>>>();
  const [pending,setPending] = useState(false);
  const [failed,setFailed] = useState(false);
  const [offline,setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const reset = () => { setOffline(!navigator.onLine); setResult(undefined); };
    window.addEventListener("offline",reset);
    window.addEventListener("online",reset);
    return () => { window.removeEventListener("offline",reset); window.removeEventListener("online",reset); };
  },[]);
  const [expired,setExpired] = useState(false);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => { setResult(undefined); setExpired(true); }, 300000);
    return () => clearTimeout(timer);
  },[result]);
  const id = bundle.target.id;
  const keys = bundle.sources.map(s => s.key);
  const generate = async () => {
    if (pending) return;
    setExpired(false); setPending(true); setFailed(false); setResult(undefined);
    try {
      const sources = projectSources(data,id,keys);
      const response = await requestAssist(mode,{ operation:"project_summary",workspaceId:data.workspaceId,id,keys },sources);
      if (navigator.onLine) setResult(response);
    } catch { setFailed(true); } finally { setPending(false); }
  };
  if (import.meta.env.VITE_AI_PROJECT_SUMMARY === "false" || (mode === "supabase" && import.meta.env.VITE_AI_PROJECT_SUMMARY !== "true")) return null;
  if (keys.length <= 1 && !data.areas[0]?.description) return <p>{t("Brak podstaw do podsumowania.")}</p>;
  const visibleClaims = result?.claims.filter(claim => !compact || claim.section === "decisions" ||
    (claim.section === "open" && claim.ids.some(key => key.startsWith("action:")))) ?? [];
  return <section className="project-summary" aria-label={t("Podsumowanie AI")}>
    <p>{t("AI otrzyma wybrane źródła Projektu bez treści polecenia z eksportu.")}</p>
    {(partial || bundle.completeness === "limited") && <p>{t("Podsumowanie obejmuje część danych.")}</p>}
    <Button disabled={offline} loading={pending} onClick={generate}>{t("Podsumuj")}</Button>
    {expired && <p role="status">{t("Odśwież źródła przed kolejnym podsumowaniem.")}</p>}
    {(offline || failed) && <p role="alert">{t("Odśwież źródła lub spróbuj ponownie. Nadal możesz pracować ręcznie.")}</p>}
    {result && !offline && <div aria-live="polite">
      <small>{t("Podsumowanie AI")} · {new Date(result.generatedAt).toLocaleString(locale)}</small>
      {!visibleClaims.length && <p>{t("Brak podstaw do podsumowania.")}</p>}
      {Object.entries(sections).map(([section,label]) => {
        const claims = visibleClaims.filter(c => c.section === section).slice(0,compact ? 1 : 3);
        return claims.length ? <section key={section}><h3>{label}</h3>
          {claims.map((claim,index) => <div key={index}><p>{claim.text}</p>
            {claim.ids.map(key => {
              const source = bundle.sources.find(s => s.key === key)!;
              return <div key={key}><Link to={source.type === "progress" ? source.route + "?progress=" + encodeURIComponent(source.id) : source.route}>{t("Otwórz")} · {source.title}</Link></div>;
            })}
          </div>)}
        </section> : null;
      })}
    </div>}
  </section>;
}
