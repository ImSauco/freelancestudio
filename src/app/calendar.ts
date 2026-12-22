import type {AppData,Appointment} from "./types";
import {left} from "./ledger";
import {localDay} from "./timeTracking";

export const categories={event:"Eventos",tax:"Fiscal",task:"Tareas",project:"Entregas",invoice:"Cobros"};
export type Category=keyof typeof categories;
export type Entry={id:string;date:string;title:string;kind:Category;time?:string;detail?:string};
export const asDate=(date:string)=>new Date(date+"T12:00:00");
export function shift(date:string,days:number){
 const result=asDate(date);
 result.setDate(result.getDate()+days);
 return localDay(result);
}
export function monthShift(date:string,steps:number){
 const d=asDate(date);
 const last=new Date(d.getFullYear(),d.getMonth()+steps+1,0,12);
 last.setDate(Math.min(last.getDate(),d.getDate()));
 return localDay(last);
}
export function daysFor(date:string,weekly:boolean){
 const first=weekly?date:date.slice(0,8)+"01";
 const offset=(asDate(first).getDay()+6)%7;
 const last=asDate(shift(monthShift(first,1),-1)).getDate();
 return Array.from({length:weekly?7:7*Math.ceil((offset+last)/7)},(_,i)=>shift(first,i-offset));
}
export function validAppointment(value:unknown):value is Appointment{
 if(!value||typeof value!=="object")return false;
 const a=value as Appointment;
 return typeof a.id==="string"&&!!a.id&&typeof a.title==="string"&&!!a.title.trim()&&
  (a.kind==="event"||a.kind==="tax")&&typeof a.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&localDay(asDate(a.date))===a.date&&
  (!a.time||typeof a.time==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time))&&(!a.detail||typeof a.detail==="string");
}
export function entriesFor(data:AppData):Entry[]{
 const entries:Entry[]=[...data.appointments];
 for(const p of data.projects)if(p.deadline&&p.status!=="done"){
  entries.push({kind:"project",id:p.id,date:p.deadline,title:p.name,detail:p.client});
 }
 for(const t of data.tasks)if(t.dueDate&&!t.done){
  const project=data.projects.find(p=>p.id===t.projectId);
  entries.push({kind:"task",id:t.id,date:t.dueDate,title:t.title,detail:[project?.name,"Prioridad "+t.priority].filter(Boolean).join(" · ")});
 }
 for(const x of data.money)if(x.type==="invoice"&&x.dueDate&&x.status!=="draft"&&x.status!=="cancelled"&&x.status!=="paid"&&left(x)>0){
  const amount=left(x).toLocaleString("es-ES",{style:"currency",currency:x.currency||data.preferences.currency});
  entries.push({kind:"invoice",id:x.id,date:x.dueDate,title:[x.number,x.client].filter(Boolean).join(" · ")||x.concept,detail:amount+" por cobrar"});
 }
 return entries.sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"").localeCompare(b.time||"")||a.title.localeCompare(b.title,"es"));
}
