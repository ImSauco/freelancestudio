import type {AppData,Bag,Session} from "./types";
import {createId} from "./dataModel";

export function localDay(date=new Date()){
 return date.toLocaleDateString("sv-SE");
}
const elapsed=(start:string|undefined,now:number)=>start?Math.max(0,Math.floor((now-Date.parse(start))/1000))||0:0;
export function clockSnapshot(data:AppData,now:number):AppData{
 const w=data.workday;
 const workday=w.running?{...w,elapsed:Math.max(w.elapsed,(w.startedElapsed??0)+elapsed(w.startedAt,now))}:w;
 const bags=data.bags.map(b=>{
  if(!b.running)return b;
  const seconds=elapsed(b.runningSince,now);
  // Older saves recorded the accumulated time but not the starting balance.
  const base=b.startedUsed??Math.max(0,b.used-seconds);
  return {...b,startedUsed:base,used:Math.min(b.total,Math.max(b.used,base+seconds))};
 });
 return {...data,workday,bags};
}

export function changeClock(data:AppData,target:string,action:"start"|"pause"|"stop",now=Date.now()):AppData{
 const current=clockSnapshot(data,now);
 const selected=current.bags.find(b=>b.id===target);
 if(!selected||action==="start"&&(selected.running||selected.used>=selected.total))return current;
 const sessions=[...current.sessions];
 const bags=current.bags.map((b):Bag=>{
  if(action==="start"&&b.id===target)return {...b,running:true,paused:false,runningSince:new Date(now).toISOString(),startedUsed:b.used};
  if(action!=="start"&&b.id!==target)return b;
  if(b.running){
   const seconds=b.used-(b.startedUsed??b.used);
   if(seconds>0)sessions.unshift({id:createId(),bagId:b.id,date:b.runningSince!,seconds,note:"Trabajo en proyecto"});
  }
  return {...b,running:false,paused:action==="pause"&&b.used<b.total,runningSince:undefined,startedUsed:undefined};
 });
 return {...current,sessions,bags};
}

export function recordSession(data:AppData,entry:Session):AppData{
 const bag=data.bags.find(b=>b.id===entry.bagId);
 if(!bag||bag.running||entry.seconds<=0||!Number.isFinite(entry.seconds)||entry.seconds>bag.total-bag.used)return data;
 return {...data,sessions:[entry,...data.sessions],bags:data.bags.map(b=>b.id===bag.id?{...b,used:b.used+entry.seconds,paused:b.paused&&b.used+entry.seconds<bag.total}:b)};
}

export function removeSession(data:AppData,id:string):AppData{
 const session=data.sessions.find(s=>s.id===id);
 if(!session||data.bags.some(b=>b.id===session.bagId&&b.running))return data;
 return {...data,sessions:data.sessions.filter(s=>s.id!==id),bags:data.bags.map(b=>b.id===session.bagId?{...b,used:Math.max(0,b.used-session.seconds)}:b)};
}
export function toggleWorkday(data:AppData,now=Date.now()):AppData{
 const w=clockSnapshot(data,now).workday;
 return {...data,workday:{...w,running:!w.running,startedAt:w.running?undefined:new Date(now).toISOString(),startedElapsed:w.running?undefined:w.elapsed}};
}
