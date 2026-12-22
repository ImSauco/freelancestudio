import type {AppData,Project,Task} from "./types";

export const stages={todo:"Pendientes",doing:"En curso",done:"Completadas"};
export type Stage=keyof typeof stages;
export const taskStage=(task:Task):Stage=>task.done?"done":task.inProgress?"doing":"todo";
export const moveTask=(task:Task,stage:Stage):Task=>({...task,done:stage==="done",inProgress:stage==="doing"});

export function projectLinks(data:AppData,p:Project){
 const invoice=data.money.find(x=>x.type==="invoice"&&x.status!=="cancelled"&&(x.id===p.invoiceId||x.projectId===p.id));
 const exact=data.bags.filter(b=>b.projectId===p.id);
 const legacy=data.bags.filter(b=>!b.projectId&&b.name===p.name&&b.client===p.client);
 const unique=data.projects.filter(x=>x.name===p.name&&x.client===p.client).length===1;
 const bags=exact.length?exact:unique&&legacy.length===1?legacy:[];
 const tasks=data.tasks.filter(t=>t.projectId===p.id);
 return {invoice,bags,tasks,completed:tasks.filter(t=>t.done).length,used:bags.reduce((s,b)=>s+b.used,0)};
}

export function saveProject(data:AppData,next:Project):AppData{
 const old=data.projects.find(p=>p.id===next.id);
 if(!old)return {...data,projects:[next,...data.projects]};
 const {bags}=projectLinks(data,old);
 return {...data,projects:data.projects.map(p=>p.id===next.id?next:p),
  bags:data.bags.map(b=>bags.includes(b)?{...b,projectId:next.id,name:b.name===old.name?next.name:b.name}:b)};
}
