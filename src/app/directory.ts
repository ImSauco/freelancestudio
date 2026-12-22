import type {AppData,Client,Product} from "./types";
import {left} from "./ledger";

export const kinds={physical:"Producto físico",digital:"Producto digital",service:"Servicio",hourly:"Tarifa por hora"};
export type Kind=keyof typeof kinds;
export function kindOf(p:Product):Kind|"legacy" {
 return p.kind??(p.unlimited?"legacy":"physical");
}
export function normalizeKind(value:unknown):Kind|undefined {
 return typeof value==="string"&&Object.hasOwn(kinds,value)?value as Kind:undefined;
}
export function matchText(text:string,query:string){
 const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 return clean(text).includes(clean(query));
}
export function clientDetails(data:AppData,c:Client){
 const belongs=(item:{client?:string;clientId?:string})=>item.clientId?item.clientId===c.id:item.client===c.name;
 const invoices=data.money.filter(x=>x.type==="invoice"&&belongs(x)).sort((a,b)=>b.date.localeCompare(a.date));
 const issued=invoices.filter(x=>x.status!=="draft"&&x.status!=="cancelled");
 const bags=data.bags.filter(belongs);
 const projects=data.projects.filter(belongs);
 return {c,invoices,bags,projects,billed:issued.reduce((s,x)=>s+x.amount,0),
  pending:issued.reduce((s,x)=>s+left(x),0),remaining:bags.reduce((s,b)=>s+Math.max(0,b.total-b.used),0)};
}
export function updateClient(data:AppData,client:Client):AppData{
 const prev=data.clients.find(c=>c.id===client.id);
 if(!prev)return {...data,clients:[...data.clients,client]};
 const matches=(x:{clientId?:string;client?:string})=>x.clientId?x.clientId===client.id:x.client===prev.name;
 return {...data,clients:data.clients.map(c=>c.id===client.id?client:c),
  money:data.money.map(x=>x.type==="invoice"&&matches(x)?{...x,clientId:client.id}:x),
  bags:data.bags.map(b=>matches(b)?{...b,clientId:client.id,client:client.name}:b),
  projects:data.projects.map(p=>matches(p)?{...p,client:client.name}:p)};
}
