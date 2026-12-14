import {expect,it} from "vitest";
import {classic,measure,questions,sample,simple} from "./searchStudy";
it("A06 porównuje top 3 na fikcyjnej Bibliotece",()=>{
  expect(sample().knowledge).toHaveLength(64);
  expect(questions).toHaveLength(20);
  for (const search of [classic,simple]) {
    const rows = measure(search);
    if (process.env.SEARCH_STUDY) process.stdout.write(JSON.stringify(rows)+"\n");
    expect(rows.filter(r=>r.group!=="brak").reduce((n,r)=>n+r.n,0)).toBe(17);
    expect(rows.find(r=>r.group==="brak")?.falseQueries).toBe(0);
  }
});

import { thematicMatches } from "../domain/topicSearch";
const access = {user:"demo-user",workspace:"study",consent:true};
const controls:typeof questions = [
  ["kontrola","przywrócenie bazy",["k2"]],
  ["kontrola","poduszka finansowa",["k4"]],
  ["kontrola","utrwalanie wiedzy",["k5"]],
  ["kontrola","nowy pracownik",["k7"]],
  ["kontrola","zbyt długi czas oczekiwania na endpoint",["k6"]],
  ["brak","koncert fortepianowy",[]]
];
it("A07 powtarza próbę i sprawdza dodatkowe pytania",()=>{
  const state = sample();
  const pilot = (query:string) => [...classic(query),...thematicMatches(state,access,{searchText:query}).map(k=>k.id)].slice(0,3);
  for(const [group,query] of questions) {
    expect(pilot(query).slice(0,classic(query).length)).toEqual(classic(query));
    if(group==="brak") expect(pilot(query)).toEqual([]);
  }
  for(const search of [classic,simple,pilot]) {
    const rows = measure(search,[...questions,...controls]);
    if (process.env.SEARCH_STUDY) process.stdout.write(JSON.stringify(rows)+"\n");
    if (search===pilot) expect(rows.find(row=>row.group==="opisowe")!.hits).toBeGreaterThan(3);
  }
});
it("przelicza widoczne wersje i nie utrwala indeksu po cofnięciu zgody",()=>{
  const state = sample();
  const run = (scope=access) => thematicMatches(state,scope,{searchText:"backup",projectId:"Infrastruktura"});
  expect(run()[0]).toMatchObject({id:"k2",version:1});
  expect(run({...access,user:"other"})).toEqual([]);
  expect(run({...access,workspace:"foreign"})).toEqual([]);
  const item = state.knowledge[2];
  item.archivedAt="now";
  expect(run().some(i=>i.id===item.id)).toBe(false);
  delete item.archivedAt;
  item.trashedAt="now";
  expect(run().some(i=>i.id===item.id)).toBe(false);
  delete item.trashedAt;
  item.version=2;
  item.title="Kalendarz";
  item.detail="";
  expect(run().some(i=>i.id===item.id)).toBe(false);
  item.title="Kopie zapasowe";
  expect(run().find(i=>i.id===item.id)?.version).toBe(2);
  state.knowledgeLinks=[];
  expect(run()).toEqual([]);
  const copy = structuredClone(state);
  expect(thematicMatches(state,{...access,consent:false},{searchText:"backup"})).toEqual([]);
  expect(state).toEqual(copy);
  expect(thematicMatches(state,access,{searchText:"kopie zapasowe"})).toEqual([]);
});
