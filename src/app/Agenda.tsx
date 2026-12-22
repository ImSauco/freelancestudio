import {useState} from "react";
import {CalendarDays,ChevronLeft,ChevronRight,Plus,Pencil,Trash2,Check,ArrowRight} from "lucide-react";
import {PageTitle,Modal} from "./SharedUI";
import {createId} from "./dataModel";
import {localDay} from "./timeTracking";
import {asDate,categories,daysFor,entriesFor,monthShift,shift} from "./calendar";
import type {Category,Entry} from "./calendar";
import {matchText} from "./directory";
import type {AppData,Appointment,View} from "./types";
import {moveTask} from "./projectFlow";

const modes={month:"Mes",week:"Semana",list:"Lista"};
const kinds=Object.keys(categories) as Category[];
const weekdays=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
const full=(date:string)=>asDate(date).toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"});
const short=(date:string)=>asDate(date).toLocaleDateString("es-ES",{day:"numeric",month:"short"});
const keyOf=(e:Entry)=>e.kind+"-"+e.id;
const destinations={invoice:["finance","Ver facturación"],project:["projects","Ver proyectos"],task:["tasks","Ver tareas"]} as const;

export function Agenda({data,save,go,createEvent}:{createEvent?:boolean;data:AppData;save:(data:AppData)=>void;go:(v:View)=>void}){
 const today=localDay();
 const [date,select]=useState(today),[mode,setMode]=useState<keyof typeof modes>("month");
 const [filter,setFilter]=useState<Category|"all">("all"),[query,search]=useState("");
 const [edit,setEdit]=useState<Appointment>(()=>createEvent?{id:createId(),kind:"event",title:"",date:today}:undefined),[focus,open]=useState<Entry>();
 const entries=entriesFor(data);
 const filtered=entries.filter(e=>(filter==="all"||e.kind===filter)&&(mode!=="list"||matchText([e.title,e.detail].join(" "),query)));
 const buckets=new Map<string,Entry[]>();
 for(const e of filtered){
  if(!buckets.has(e.date))buckets.set(e.date,[]);
  buckets.get(e.date)!.push(e);
 }
 const days=daysFor(date,mode==="week");
 const chosen=buckets.get(date)||[];
 const upcoming=filtered.filter(e=>e.date>date).slice(0,3);
 const caption=mode==="week"?short(days[0])+" – "+short(days[6])+" "+days[6].slice(0,4):asDate(date).toLocaleDateString("es-ES",{month:"long",year:"numeric"});
 const move=(n:number)=>select(mode==="week"?shift(date,7*n):monthShift(date,n));
 const create=(day:string)=>setEdit({id:createId(),date:day,title:"",kind:filter==="tax"?"tax":"event",time:"",detail:""});
 const existing=edit&&data.appointments.some(a=>a.id===edit.id);
 const show=(e:Entry)=>{
  if(e.kind==="event"||e.kind==="tax")setEdit(data.appointments.find(a=>a.id===e.id));
  else open(e);
 };
 const item=(e:Entry,includeDate=false)=><button key={keyOf(e)} className={"cal-item cat-"+e.kind} onClick={()=>show(e)}>
  <i/><span><small>{includeDate?short(e.date)+" · ":""}{e.time?e.time+" · ":""}{categories[e.kind]}</small>
  <b>{e.title}</b>{e.detail&&<small>{e.detail}</small>}</span><ChevronRight/>
 </button>;
 const addDay=(d:string)=><button className="cal-add" aria-label={"Añadir evento el "+full(d)} onClick={()=>create(d)}><Plus/>Añadir evento</button>;
 const displayDay=(d:string,events:Entry[])=><section key={d} className={"cal-day"+(d===today?" current":"")}>
  <div><h3>{full(d)}{mode==="list"?" · "+d.slice(0,4):""}</h3>{addDay(d)}</div>
  {events.length?events.map(e=>item(e)):<small>Sin eventos</small>}
 </section>;
 const linked=focus&&focus.kind!=="tax"&&focus.kind!=="event"?destinations[focus.kind]:undefined;
 return <section className="page calendar-page">
  <PageTitle kicker="Trabajo" title="Agenda"><div className="ledger-buttons"><button onClick={()=>create(mode==="list"?today:date)}><Plus/>Nuevo evento</button></div></PageTitle>
  <div className="cal-toolbar">
   {mode!=="list"?<div className="cal-period">
    <button aria-label="Periodo anterior" onClick={()=>move(-1)}><ChevronLeft/></button>
    <button aria-label="Periodo siguiente" onClick={()=>move(1)}><ChevronRight/></button>
    <h2 aria-live="polite">{caption}</h2><button onClick={()=>select(today)}>Hoy</button>
   </div>:<input type="search" aria-label="Buscar en la agenda" value={query} onChange={e=>search(e.target.value)} placeholder="Buscar en todas las fechas"/>}
   <div className="work-switch">{(Object.keys(modes) as (keyof typeof modes)[]).map(k=><button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{modes[k]}</button>)}</div>
  </div>
  <div className="cal-filters" aria-label="Filtrar por tipo">
   <button aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todos</button>
   {kinds.map(k=><button className={"cat-"+k} key={k} aria-pressed={k===filter} onClick={()=>setFilter(filter===k?"all":k)}><i/>{categories[k]}</button>)}
  </div>
  {mode==="month"?<div className="cal-layout">
   <div className="cal-month">
    {weekdays.map(d=><span key={d}>{d}</span>)}
    {days.map(d=>{
     const list=buckets.get(d)||[];
     return <button key={d} className={"cal-cell"+(d.slice(0,7)!==date.slice(0,7)?" outside":"")+(d===today?" current":"")}
      aria-pressed={date===d} aria-label={full(d)+", "+list.length+" eventos"} data-date={d} onClick={()=>select(d)}>
      <b>{Number(d.slice(-2))}</b>
      <span className="cal-dots">{Array.from(new Set(list.map(e=>e.kind))).map(k=><i key={k} className={"cat-"+k}/>)}</span>
      {list.slice(0,2).map(e=><span key={keyOf(e)} title={e.title} className={"cal-chip cat-"+e.kind}>{e.time&&e.time+" "}{e.title}</span>)}
      {list.length>2&&<small>+{list.length-2} más</small>}
     </button>
    })}
   </div>
   <div className="cal-side">
    <small>{date===today?"Hoy":"Día seleccionado"}</small><h2>{full(date)}</h2>
    {chosen.length?chosen.map(e=>item(e)):<p>{filter==="all"?"No hay eventos para este día.":"Sin resultados para este filtro."}</p>}
    {addDay(date)}
    {!!upcoming.length&&<><h3>Después de esta fecha</h3>{upcoming.map(e=>item(e,true))}</>}
   </div>
  </div>:<div className="cal-stream">
   {mode==="week"?days.map(d=>displayDay(d,buckets.get(d)||[])):buckets.size?Array.from(buckets,([d,events])=>displayDay(d,events)):
    <div className="dir-empty"><CalendarDays/><h2>{entries.length?"Sin coincidencias":"Tu agenda está libre"}</h2>
     {entries.length?<button onClick={()=>{setFilter("all");search("")}}>Limpiar filtros</button>:addDay(today)}
    </div>}
  </div>}
  {edit&&<Modal title={existing?"Editar evento":"Nuevo evento"} close={()=>setEdit(undefined)}>
   <form className="modal-form" onSubmit={e=>{
    e.preventDefault();if(!edit.title.trim())return;
    const event={...edit,title:edit.title.trim()};
    save({...data,appointments:existing?data.appointments.map(a=>a.id===event.id?event:a):[...data.appointments,event]});
    select(event.date);setFilter("all");search("");setEdit(undefined);
   }}>
    <label>Título<input required autoFocus value={edit.title} onChange={e=>setEdit({...edit,title:e.target.value})} placeholder="Reunión con cliente"/></label>
    <label>Tipo<select value={edit.kind} onChange={e=>setEdit({...edit,kind:e.target.value as Appointment["kind"]})}><option value="event">Evento</option><option value="tax">Recordatorio fiscal</option></select></label>
    <div className="profile-numbers"><label>Fecha<input type="date" required value={edit.date} onChange={e=>setEdit({...edit,date:e.target.value})}/></label>
     <label>Hora opcional<input type="time" value={edit.time||""} onChange={e=>setEdit({...edit,time:e.target.value})}/></label></div>
    <label>Notas<textarea rows={3} value={edit.detail||""} onChange={e=>setEdit({...edit,detail:e.target.value})}/></label>
    <button className="primary-art" disabled={!edit.title.trim()}>{existing?<Pencil/>:<Plus/>}Guardar evento</button>
    {existing&&<button type="button" className="cal-delete" onClick={()=>{if(confirm("¿Eliminar este evento de la agenda?")){save({...data,appointments:data.appointments.filter(a=>a.id!==edit.id)});setEdit(undefined)}}}><Trash2/>Eliminar evento</button>}
   </form>
  </Modal>}
  {focus&&linked&&<Modal title={focus.title} close={()=>open(undefined)}>
   <div className="cal-detail"><b>{categories[focus.kind]} · {full(focus.date)} de {focus.date.slice(0,4)}</b><p>{focus.detail}</p>
    <div className="ledger-buttons"><button onClick={()=>go(linked[0])}>{linked[1]}<ArrowRight/></button>
     {focus.kind==="task"&&<button onClick={()=>{save({...data,tasks:data.tasks.map(t=>t.id===focus.id?moveTask(t,"done"):t)});open(undefined)}}><Check/>Completar tarea</button>}
    </div>
   </div>
  </Modal>}
 </section>
}
