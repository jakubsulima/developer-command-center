import { useState } from "react";
import { actionSource } from "../../../../supabase/functions/_shared/ai/assist";
import { useAuth } from "../auth/useAuth";
import { useStore } from "../app/useStore";
import { requestAssist } from "../data/assist";
import type { KnowledgeItem } from "../domain/types";
import { t } from "../i18n/language";
import { requestKnowledgeWork } from "./appQuickAddRequest";
import { Modal } from "./Modal";
import { Button } from "./ui";

export function ActionProposal({ item, projectId }: { item: KnowledgeItem; projectId: string }) {
  const { state,mode } = useStore();
  const {user} = useAuth();
  const project = state.areas.find(p => p.id === projectId && p.visibility === "active");
  if (import.meta.env.VITE_AI_KNOWLEDGE_ACTION === "false" || (mode === "supabase" && import.meta.env.VITE_AI_KNOWLEDGE_ACTION !== "true") || (projectId && !project)) return null;
  return <Proposal key={JSON.stringify([user?.id,state.workspaceId,item.id,item.version,item.title,item.detail,project?.id,project?.name])} item={item} project={project} />;
}

function Proposal({item,project}: {item: KnowledgeItem; project?: {id:string;name:string}}) {
  const { state,mode } = useStore();
  const [open,setOpen] = useState(false);
  return <><Button onClick={() => setOpen(true)}>{t("Zaproponuj Działanie")}</Button>
    <Modal open={open} title={t("Zaproponuj Działanie")} onClose={() => setOpen(false)}>
      {open && <ProposalBody key={item.id} send={() => requestAssist(mode, {workspaceId:state.workspaceId ?? "demo",operation:"knowledge_action",id:item.id,projectId:project?.id}, [actionSource(item,project?.name)])}
        close={() => setOpen(false)} accept={title => { setOpen(false); requestKnowledgeWork(item.id,project?.id,"action",title); }}>
        <p>{t("AI otrzyma tytuł i treść tego wpisu oraz nazwę wybranego Projektu. Nie otworzy linku.")}</p>
        <strong>{item.title}</strong>{project && <p>{project.name}</p>}
      </ProposalBody>}
    </Modal></>;
}

function ProposalBody({ children,send,close,accept }: { children: React.ReactNode; send: () => ReturnType<typeof requestAssist>; close: () => void; accept: (title:string) => void }) {
  const [result,setResult] = useState<Awaited<ReturnType<typeof requestAssist>>>();
  const [pending,setPending] = useState(false);
  const [failed,setFailed] = useState(false);
  const claim = result?.claims[0];
  return <div className="ai-context-body" data-modal-scroll-body>{children}
    {failed && <p role="alert">{t("Odśwież źródła lub spróbuj ponownie. Nadal możesz pracować ręcznie.")}</p>}
    {result && <div role="status">{claim ? <><strong>{claim.text}</strong><p>{claim.reason}</p></> : t("Brak podstaw do propozycji.")}</div>}
    <div className="button-row"><Button onClick={close}>{t("Anuluj")}</Button>
      {!result && <Button loading={pending} onClick={async () => {
        setPending(true); setFailed(false);
        try { setResult(await send()); } catch { setFailed(true); } finally { setPending(false); }
      }}>{failed ? t("Ponów") : t("Wyślij do AI")}</Button>}
      {claim && <Button onClick={() => accept(claim.text)}>{t("Otwórz szkic")}</Button>}
    </div>
  </div>;
}
