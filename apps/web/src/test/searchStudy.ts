import { emptyState } from "../data/empty";
import { pageLocalKnowledge } from "../data/localWorkspaceRepository";

const projects = ["Finanse","Czytelnia","Infrastruktura","Warsztat"];
const topics = [
  ["Budżet domowy","Stałe wydatki i czynsz"],
  ["Książki na zimę","Lista lektur"],
  ["Kopie zapasowe","Odtwarzanie bazy po awarii"],
  ["Przegląd kodu","Uwagi do pull requestu"],
  ["Oszczędności","Fundusz awaryjny"],
  ["Pamięć","Powtórki rozłożone w czasie"],
  ["Opóźnienia API","Pomiary czasu odpowiedzi"],
  ["Wdrażanie pracowników","Kontrola dostępu w pierwszym dniu"],
  ["Rachunki","Ogrzewanie mieszkania"],
  ["Notatki z lektur","Metoda Cornella"],
  ["Logi aplikacji","Rotacja plików"],
  ["Spotkania","Agenda retrospektywy"],
  ["Podatki","Rozliczenie kwartalne"],
  ["Pisanie","Plan rozdziału"],
  ["Monitoring","Alerty serwera"],
  ["Testowanie","Scenariusze akceptacyjne"]
];
export function sample() {
  const state = structuredClone(emptyState);
  state.workspaceId = "study";
  state.areas = projects.map(name=>({id:name,name,visibility:"active",createdAt:"",updatedAt:""}));
  for (let i=0;i<64;i++) {
    const id = "k"+i;
    const [topic,detail] = topics[i%16];
    state.knowledge.push({id,title:topic+" "+(2026-Math.floor(i/16)),detail:i<16 ? detail : "Historia zmian",type:i%2?"resource":"note",version:1,updatedAt:new Date(Date.UTC(2026,10,30-i)).toISOString()});
    state.knowledgeLinks.push({id,knowledgeItemId:id,areaId:projects[i%4],meaning:"reference",createdAt:""});
  }
  return state;
}
const state = sample();
const projectIds = (n:number) => Array.from({length:16},(_,i)=>"k"+(4*i+n));
export const questions: [string,string,string[]][] = [
  ["dosłowne","Budżet domowy 2026",["k0"]],["dosłowne","Metoda Cornella",["k9"]],
  ["dosłowne","Logi aplikacji 2025",["k26"]],["dosłowne","Agenda retrospektywy",["k11"]],
  ["bez znaków","ksiazki na zime 2026",["k1"]],["bez znaków","opoznienia api 2025",["k22"]],
  ["bez znaków","przeglad kodu 2026",["k3"]],["bez znaków","oszczednosci 2024",["k36"]],
  ["projekt","Finanse",projectIds(0)],["projekt","Czytelnia",projectIds(1)],["projekt","Warsztat",projectIds(3)],
  ["opisowe","backup",["k2"]],["opisowe","code review",["k3"]],["opisowe","onboarding",["k7"]],
  ["opisowe","jak odzyskać dane po usterce",["k2"]],["opisowe","jak nie zapomnieć przeczytanych rzeczy",["k5"]],
  ["opisowe","dlaczego serwis wolno odpowiada",["k6"]],
  ["brak","termin szczepienia",[]],["brak","wakacje w Oslo",[]],["brak","podlewanie storczyków",[]]
];
const dictionary:Record<string,string> = {backup:"kopie zapasowe","code review":"przegląd kodu",onboarding:"wdrażanie pracowników"};
export function classic(query:string) {
  return pageLocalKnowledge(state,{collection:"knowledge",workspaceId:"study",pageSize:3,searchText:query}).items.map(k=>k.id);
}
export function simple(query:string) {
  return [...new Set([...classic(query),...(dictionary[query] ? classic(dictionary[query]) : [])])].slice(0,3);
}

export function measure(search:(q:string)=>string[], cases=questions) {
  const results = new Map<string,{n:number;hits:number;falseQueries:number;times:number[]}>();
  for (const [group,query,ids] of cases) {
    const row = results.get(group) ?? {n:0,hits:0,falseQueries:0,times:[] as number[]};
    const top = search(query).slice(0,3);
    row.n++;
    if (top.some(id=>ids.includes(id))) row.hits++;
    if (top.some(id=>!ids.includes(id))) row.falseQueries++;
    for (let i=0;i<100;i++) {
      const start = performance.now();
      search(query);
      row.times.push(performance.now()-start);
    }
    results.set(group,row);
  }
  return Array.from(results,([group,{n,hits,falseQueries,times}])=>({group,n,hits,falseQueries,medianUs:Math.round(1000*times.sort((a,b)=>a-b)[times.length/2])}));
}
