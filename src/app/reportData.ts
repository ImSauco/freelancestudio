import type {AppData} from "./types";
import {asDate,shift,monthShift} from "./calendar";
import {localDay} from "./timeTracking";
import {left,paid} from "./ledger";
import {effectiveRate} from "./domain";

export const periods={month:"Mes",quarter:"Trimestre",year:"Año",all:"Histórico"};
export type Period=keyof typeof periods;
export const step={month:1,quarter:3,year:12,all:0};
const shortDate=(s:string)=>s.split("-").reverse().join("/");
const hours=(seconds:number)=>seconds/3600;
const sessionDay=(s:string)=>s.length===10?s:localDay(new Date(s));
export function bounds(date:string,period:Period){
 const d=asDate(date);
 const month=d.getMonth();
 const start=localDay(new Date(d.getFullYear(),period==="month"?month:period==="quarter"?Math.floor(month/3)*3:0,1,12));
 const end=shift(monthShift(start,step[period]),-1);
 return period==="all"?{start:"",end:""}:{start,end};
}
type Totals={billed:number;collected:number;pending:number;expenses:number;seconds:number};
const blank=():Totals=>({billed:0,collected:0,pending:0,expenses:0,seconds:0});
export function report(data:AppData,date:string,period:Period,currency:string){
 const {start,end}=bounds(date,period);
 const included=(key:string)=>!!key&&(period==="all"||key>=start&&key<=end);
 const totals=blank();
 const buckets=new Map<string,Totals>();
 const customers=new Map<string,Totals&{name:string}>();
 const categories=new Map<string,number>();
 const names=new Map(data.clients.map(c=>[c.id,c.name]));
 const ids=new Map(data.clients.map(c=>[c.name,c.id]));
 const bags=new Map(data.bags.map(b=>[b.id,b]));
 const customer=(id?:string,name?:string)=>{
  const clientId=id||ids.get(name||"");
  const key=clientId?"id:"+clientId:"name:"+(name||"");
  if(!customers.has(key))customers.set(key,{...blank(),name:names.get(clientId||"")||name||"Sin cliente"});
  return customers.get(key)!;
 };
 const bucket=(day:string)=>{
  const key=period==="all"?day.slice(0,4):period==="month"?day.slice(0,8)+String(1+7*Math.floor((Number(day.slice(8,10))-1)/7)).padStart(2,"0"):day.slice(0,7);
  if(!buckets.has(key))buckets.set(key,blank());
  return buckets.get(key)!;
 };
 if(period!=="all"){
  for(let key=start;key<=end;key=period==="month"?shift(key,7):monthShift(key,1))bucket(key);
 }
 for(const x of data.money){
  if(!included(x.date)||(x.currency||data.preferences.currency)!==currency||x.status==="cancelled"||x.status==="draft")continue;
  const group=bucket(x.date);
  if(x.type==="expense"){
   const category=x.category||"Otros";
   categories.set(category,(categories.get(category)||0)+x.amount);
   totals.expenses+=x.amount;group.expenses+=x.amount;
  }else{
   for(const row of [totals,group,customer(x.clientId,x.client)]){
    row.billed+=x.amount;row.collected+=paid(x);row.pending+=left(x);
   }
  }
 }
 let count=0;
 const tracked=new Map<string,number>();
 for(const s of data.sessions){
  tracked.set(s.bagId,(tracked.get(s.bagId)||0)+s.seconds);
  const day=sessionDay(s.date);
  if(!included(day))continue;
  const bag=bags.get(s.bagId);
  count++;
  for(const row of [totals,bucket(day),customer(bag?.clientId,bag?.client)])row.seconds+=s.seconds;
 }
 let undated=0;
 if(period==="all")for(const b of data.bags){
  const extra=Math.max(0,b.used-(tracked.get(b.id)||0)-(b.running?b.used-(b.startedUsed??b.used):0));
  if(extra){undated+=extra;totals.seconds+=extra;customer(b.clientId,b.client).seconds+=extra}
 }
 const points=Array.from(buckets,([key,v])=>{
  const label=period==="all"?key:period==="month"?Number(key.slice(8))+"–"+Math.min(Number(end.slice(8)),Number(key.slice(8))+6):asDate(key+"-01").toLocaleDateString("es-ES",{month:"short"});
  return {key,label,...v};
 }).sort((a,b)=>a.key.localeCompare(b.key));
 const clients=Array.from(customers.values()).sort((a,b)=>b.billed-a.billed||b.seconds-a.seconds);
 const spending=Array.from(categories,([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
 const balance=totals.billed-totals.expenses;
 const multi=data.money.some(x=>x.currency&&x.currency!==data.preferences.currency);
 return {...totals,multi,start,end,currency,points,clients,spending,count,undated,balance,
  margin:totals.billed>0?balance/totals.billed*100:null,
  rate:totals.seconds&&!multi?effectiveRate(totals.billed,totals.seconds):null};
}

export function reportCsv(r:ReturnType<typeof report>){
 const rows:(string|number)[][]=[
  ["Informe",r.start?shortDate(r.start)+" - "+shortDate(r.end):"Histórico",r.currency],
  ["Periodo","Facturado","Cobrado","Pendiente","Gastos","Balance","Horas"],
  ...r.points.map(p=>[p.key.length===10?shortDate(p.key)+" · días "+p.label:p.key,p.billed,p.collected,p.pending,p.expenses,p.billed-p.expenses,hours(p.seconds)]),
  ["Total",r.billed,r.collected,r.pending,r.expenses,r.balance,hours(r.seconds)],
  ["Horas sin fecha",hours(r.undated)],["Margen (%)",r.margin??""],["Tarifa efectiva",r.rate??""],
  [],["Cliente","Facturado","Cobrado","Pendiente","Horas","Tarifa efectiva"],
  ...r.clients.map(c=>[c.name,c.billed,c.collected,c.pending,hours(c.seconds),c.seconds&&!r.multi?effectiveRate(c.billed,c.seconds):""]),
  [],["Categoría","Gastos"],...r.spending.map(c=>[c.name,c.value])
 ];
 return "\uFEFF"+rows.map(row=>row.map(cell=>{
  if(typeof cell==="number")return cell.toFixed(2).replace(".",",");
  const safe=/^\s*[=+@-]/.test(cell)?"'"+cell:cell;
  return '"'+safe.replaceAll('"','""')+'"';
 }).join(";")).join("\r\n");
}
