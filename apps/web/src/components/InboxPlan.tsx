import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useStore } from "../app/useStore";
import { analyzeInbox, destinations, planChoices, type PlanRow } from "../domain/inboxPlan";
import type { InboxItem } from "../domain/types";
import { safeHttpUrl } from "../domain/http-url";
import { t } from "../i18n/language";
import { Modal } from "./Modal";
import { Button } from "./ui";

export function InboxPlan({items, rows, save, disabled, onApplied}: {
  items: InboxItem[]; rows: PlanRow[]; save: (rows:PlanRow[]) => boolean; disabled:boolean; onApplied: (ids:string[]) => void
}) {
  const store = useStore();
  const {state} = store;
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [checked,setChecked] = useState<string[]>([]);
  const current = rows.filter(row => items.some(item => item.id === row.id && row.original === item.content));
  const pending = items.filter(item => !current.some(row => row.id === item.id));
  const selected = current.filter(row => checked.includes(row.id) && row.choice !== "keep");
  const persist = (next: PlanRow[]) => {
    if (!save(next)) setError(t("Nie udało się zachować podglądu na urządzeniu."));
  };
  const analyze = async (all:boolean) => {
    setBusy(true); setError(""); setChecked([]);
    try {
      const remaining = [...(all ? items : pending)];
      let next = [...rows];
      while (remaining.length) {
        const batch = remaining.splice(0,40);
        const context = next.filter(r => items.some(i => i.id === r.id) && !batch.some(i => i.id === r.id)).slice(-40);
        const result = await analyzeInbox(state,batch,context,store.mode === "demo");
        next = [...next.filter(r => !result.some(s => s.id === r.id)), ...result.map(r => rows.find(old => old.id === r.id && old.edited && old.original === r.original) ?? r)];
        persist(next);
      }
    } catch { setError(t("Nie udało się przygotować propozycji. Sprawdź połączenie i spróbuj ponownie.")); }
    finally { setBusy(false); }
  };
  const selectedDestinations = [...new Set(selected.flatMap(row => {
    if (!["action","resource","note"].includes(row.choice)) return [];
    const {project,group} = destinations(state,row);
    const path = [row.project.trim(),row.group.trim()].filter(Boolean).join(" / ");
    return [...(row.project.trim() && !project ? [row.project.trim()] : []), ...(row.group.trim() && !group ? [path] : [])];
  }))];
  const apply = async () => {
    setBusy(true); setError("");
    const projects = new Map<string,string>(), groups = new Map<string,string>();
    const applied:string[] = [];
    try {
      for (const row of selected) {
        const {id,choice,original,title,detail} = row;
        if (choice === "discard" || choice === "someday") await store.setInboxStatus(id,choice === "discard" ? "discarded" : "someday");
        else if (choice === "merge") {
          const action = state.actions.find(a => a.id === row.duplicate);
          if (!action || action.version !== row.version) throw Error("changed");
          await store.mergeInboxAction(id,action.id,action.version,detail);
        } else {
          const {project,group,ambiguous} = destinations(state,row);
          if (ambiguous || !title.trim()) throw Error("invalid_destination");
          const name = row.project.trim(), label = row.group.trim();
          let areaId = project?.id ?? projects.get(name);
          if (!areaId && name) {
            areaId = await store.createArea(name);
            projects.set(name,areaId);
          }
          const key = JSON.stringify([areaId,label]);
          let goalId = group?.id ?? groups.get(key);
          if (!goalId && label) {
            goalId = await store.createGoal({title:label,outcome:"",groupType:"category",areaId});
            groups.set(key,goalId);
          }
          if (choice === "action") await store.triageInboxIntent(id,{kind:"action",title,detail:detail || original,goalId,areaId});
          else if (choice === "resource" || choice === "note") await store.triageInboxIntent(id,{
            kind:"knowledge",knowledgeKind:choice,title,detail:detail || original,goalId,projectId:areaId,
            sourceUrl: choice === "resource" ? safeHttpUrl(original.trim().split(/\s/)[0]) : undefined
          });
          else throw Error("invalid_choice");
        }
        applied.push(id);
      }
      setOpen(false);
    } catch { setError(t("Przerwano zapis. Sprawdź powiązania i pozostałe wpisy. Wcześniejsze zmiany zostały zachowane.")); }
    finally {
      persist(rows.filter(row => !applied.includes(row.id)));
      setChecked([]); setBusy(false); onApplied(applied);
    }
  };
  return <>
    <Button disabled={disabled || !items.length} onClick={() => setOpen(true)}><Sparkles/>{t("Uporządkuj z AI")}</Button>
    <Modal closeDisabled={busy} open={open} title={t("Uporządkuj z AI")} onClose={() => {if (!busy) setOpen(false);}}>
      <fieldset disabled={busy} className="inbox-plan">
        <p>{store.mode === "demo" ? t("Demo przygotowuje podpowiedzi lokalnie.") : t("AI otrzyma treść wpisów, nazwy projektów i grup, powiązane działania, tytuły materiałów, pomysły oraz wcześniejsze propozycje.")}</p>
        {items.length > 40 && <small>{t("Jedno zapytanie obejmuje do 40 wpisów. Pełna analiza wymaga {0} zapytań.", Math.ceil(items.length/40))}</small>}
        <div className="button-row">
          {pending.length > 0 && <Button variant="primary" onClick={() => void analyze(false)}>{t("Analizuj nowe ({0})",pending.length)}</Button>}
          {current.length > 0 && <Button onClick={() => void analyze(true)}>{t("Przeanalizuj wszystko ponownie")}</Button>}
        </div>
        {current.length > 0 && <Button onClick={() => setChecked(checked.length ? [] : current.filter(r => r.choice !== "keep").map(r => r.id))}>{checked.length ? t("Odznacz wszystkie") : t("Zaznacz wszystkie")}</Button>}
        <datalist id="plan-projects">{state.areas.filter(p => p.visibility === "active").map(p => <option key={p.id} value={p.name}/>)}</datalist>
        <datalist id="plan-groups">{state.goals.filter(g => g.visibility === "active" && g.status === "active").map(g => <option key={g.id} value={g.title}/>)}</datalist>
        {current.map(row => {
          const change = (patch:Partial<PlanRow>) => persist(rows.map(r => r.id === row.id ? {...r,...patch,edited:true} : r));
          const existing = state.actions.find(a => a.id === row.duplicate);
          const {project,group,ambiguous} = destinations(state,row);
          const create = ["action","note","resource"].includes(row.choice);
          return <section key={row.id}>
            <label className="plan-choice"><input type="checkbox" checked={selected.includes(row)} disabled={row.choice === "keep"} onChange={e => setChecked(e.target.checked ? [...checked,row.id] : checked.filter(id => id !== row.id))}/>{row.original}</label>
            {existing && <p>{t("Istniejące Działanie")} · <strong>{existing.title}</strong> {existing.detail}</p>}
            <small>{row.reason}</small>
            <select aria-label={t("Proponowana akcja")} value={row.choice} onChange={e => change({choice:e.target.value as PlanRow["choice"]})}>
              {Object.entries(planChoices).filter(([key]) => key !== "merge" || existing).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            {create && <>
              <input aria-label={t("Tytuł")} value={row.title} onChange={e => change({title:e.target.value})}/>
              <div className="plan-targets">
                <label>{t("Projekt")} {row.project && !project && t("(nowy)")}<input list="plan-projects" value={row.project} onChange={e => change({project:e.target.value})}/></label>
                <label>{t("Grupa")} {row.group && !group && t("(nowa)")}<input list="plan-groups" value={row.group} onChange={e => change({group:e.target.value})}/></label>
              </div>
              {ambiguous && <p role="alert">{t("Kilka miejsc ma tę nazwę. Zmień przypisanie.")}</p>}
            </>}
            {(create || row.choice === "merge") && <textarea aria-label={t("Opis")} value={row.detail} onChange={e => change({detail:e.target.value})}/>}
          </section>;
        })}
        {selectedDestinations.length > 0 && <section><strong>{t("Powstaną też")}</strong>
          {selectedDestinations.map(path => <label key={path} className="plan-choice"><input type="checkbox" checked disabled/>{path}</label>)}
        </section>}
        {error && <p role="alert">{error}</p>}
        {busy && <p role="status">{t("Trwa przetwarzanie…")}</p>}
        {current.length > 0 && <Button variant="primary" disabled={!selected.length} onClick={() => void apply()}>{t("Zatwierdź wybrane ({0})",selected.length)}</Button>}
      </fieldset>
    </Modal>
  </>;
}
