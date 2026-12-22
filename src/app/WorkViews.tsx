import {useCreateGuard} from "./PlanUI";
import {usePlatform} from "./platform";
﻿import {useState} from "react";
import {Plus,Pencil,Trash2,Check,FileText,Clock3,FolderKanban,Printer} from "lucide-react";
import {Modal,PageTitle} from "./SharedUI";
import {createId,COLORS} from "./dataModel";
import {escapeHtml} from "./business";
import {matchText} from "./directory";
import {localDay} from "./timeTracking";
import {state,labels} from "./ledger";
import {moveTask,projectLinks,saveProject,stages,taskStage} from "./projectFlow";
import type {Stage} from "./projectFlow";
import type {AppData,Task,Project,MoneyItem} from "./types";

type Props={data:AppData;save:(data:AppData)=>void};
const dateLabel=(date?:string)=>date?date.split("-").reverse().join("/"):"Sin fecha";
const stageKeys=Object.keys(stages) as Stage[];
const projectName=(p:Project)=>[p.name,p.client].filter(Boolean).join(" · ");
const blankTask=(projectId="",stage:Stage="todo")=>moveTask({id:createId(),title:"",priority:"media",done:false,projectId},stage);

export function Tasks({data,save,project,create}:{create?:boolean;project?:Project}&Props){
 const [edit,setEdit]=useState<Task>(()=>create?blankTask():undefined),[query,setQuery]=useState(""),[pid,setPid]=useState(""),[priority,setPriority]=useState("");
 const [layout,setLayout]=useState(project?"list":"board");
 const [quick,setQuick]=useState("");
 const scope=project?.id||pid;
 const items=data.tasks.filter(t=>(!scope||t.projectId===scope)&&(!priority||priority===t.priority)&&matchText(t.title,query));
 const today=localDay();
 const put=(t:Task)=>{
  if(!t.title.trim())return;
  const task={...t,title:t.title.trim()};
  save({...data,tasks:data.tasks.some(x=>x.id===t.id)?data.tasks.map(x=>x.id===t.id?task:x):[task,...data.tasks]});
  setEdit(undefined);
 };
 const make=(stage:Stage="todo")=>setEdit({...blankTask(scope,stage),priority:(priority||"media") as Task["priority"]});
 const card=(task:Task)=>{
  const parent=data.projects.find(p=>p.id===task.projectId);
  return <article key={task.id} className="work-task" draggable onDragStart={e=>e.dataTransfer.setData("application/x-freelio-task",task.id)}>
   <div className="task-name">
    <button className="task-check" aria-label={task.done?"Reabrir tarea":"Completar tarea"} aria-pressed={task.done} onClick={()=>put(moveTask(task,task.done?"todo":"done"))}>{task.done&&<Check/>}</button>
    <button className="task-title" onClick={()=>setEdit(task)}>{task.title}</button>
   </div>
   {parent&&!project&&<small>{projectName(parent)}</small>}
   <div className="task-info"><span className={"priority "+task.priority}>{task.priority}</span>
    {task.dueDate&&<small className={!task.done&&task.dueDate<today?"past":""}>{!task.done&&task.dueDate<today?"Vencida · ":""}{dateLabel(task.dueDate)}</small>}
   </div>
   <div className="task-controls"><select aria-label="Mover tarea" value={taskStage(task)} onChange={e=>put(moveTask(task,e.target.value as Stage))}>
    {stageKeys.map(k=><option key={k} value={k}>{stages[k]}</option>)}</select>
    <button title="Editar tarea" onClick={()=>setEdit(task)}><Pencil/></button>
    <button title="Eliminar tarea" onClick={()=>{if(confirm("¿Eliminar esta tarea?"))save({...data,tasks:data.tasks.filter(t=>t.id!==task.id)})}}><Trash2/></button>
   </div>
  </article>
 };
 const add=<div className="ledger-buttons"><button onClick={()=>make()}><Plus/>Nueva tarea</button></div>;
 return <section className={project?"work-view embedded":"page work-view"}>
  {project?<div className="work-heading"><h2>Tareas del proyecto</h2>{add}</div>:<PageTitle kicker="Trabajo" title="Tareas y prioridades">{add}</PageTitle>}
  {!project&&<>
   <form className="work-quick" onSubmit={e=>{e.preventDefault();if(!quick.trim())return;put({...blankTask(scope),title:quick,priority:(priority||"media") as Task["priority"]});setQuick("");setQuery("")}}>
    <Plus/><input aria-label="Tarea rápida" placeholder="¿Qué necesita tu atención?" value={quick} onChange={e=>setQuick(e.target.value)}/><button>Añadir</button>
   </form>
   <div className="dir-tools">
    <input type="search" placeholder="Buscar tareas" aria-label="Buscar tareas" value={query} onChange={e=>setQuery(e.target.value)}/>
    <select aria-label="Filtrar por proyecto" value={pid} onChange={e=>setPid(e.target.value)}><option value="">Proyecto</option>{data.projects.map(p=><option key={p.id} value={p.id}>{projectName(p)}</option>)}</select>
    <select aria-label="Filtrar por prioridad" value={priority} onChange={e=>setPriority(e.target.value)}><option value="">Prioridad</option><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select>
    <div className="work-switch">{["board","list"].map(k=><button key={k} aria-pressed={layout===k} onClick={()=>setLayout(k)}>{k==="board"?"Tablero":"Lista"}</button>)}</div>
   </div>
  </>}
  {layout==="board"?<div className="work-board">{stageKeys.map(k=>{
   const group=items.filter(t=>taskStage(t)===k);
   return <section key={k} onDragOver={e=>e.preventDefault()} onDrop={e=>{
    e.preventDefault();const task=items.find(t=>t.id===e.dataTransfer.getData("application/x-freelio-task"));if(task)put(moveTask(task,k));
   }}>
    <div className="work-heading"><h2>{stages[k]} · {group.length}</h2><button title={"Añadir en "+stages[k]} onClick={()=>make(k)}><Plus/></button></div>
    {group.map(card)}
    {!group.length&&<p>{query||priority||scope?"Sin coincidencias":"Sin tareas"}</p>}
   </section>
  })}</div>:<div className="work-list">{items.map(card)}{!items.length&&<p>{project?"Crea la primera tarea de este proyecto.":"No hay tareas con estos filtros."}</p>}</div>}
  {edit&&<Modal title={data.tasks.some(t=>t.id===edit.id)?"Editar tarea":"Nueva tarea"} close={()=>setEdit(undefined)}>
   <form className="modal-form" onSubmit={e=>{e.preventDefault();put(edit);setQuery("");if(!project){setPriority("");setPid("")}}}>
    <label>Tarea<input required autoFocus value={edit.title} onChange={e=>setEdit({...edit,title:e.target.value})}/></label>
    <label>Proyecto<select value={edit.projectId||""} onChange={e=>setEdit({...edit,projectId:e.target.value})}><option value="">Sin proyecto</option>{data.projects.map(p=><option key={p.id} value={p.id}>{projectName(p)}</option>)}</select></label>
    <label>Fecha límite<input type="date" value={edit.dueDate||""} onChange={e=>setEdit({...edit,dueDate:e.target.value})}/></label>
    <div className="profile-numbers"><label>Prioridad<select value={edit.priority} onChange={e=>setEdit({...edit,priority:e.target.value as Task["priority"]})}><option>alta</option><option>media</option><option>baja</option></select></label>
    <label>Estado<select value={taskStage(edit)} onChange={e=>setEdit(moveTask(edit,e.target.value as Stage))}>{stageKeys.map(k=><option key={k} value={k}>{stages[k]}</option>)}</select></label></div>
    <button className="primary-art" disabled={!edit.title.trim()}>Guardar tarea</button>
   </form>
  </Modal>}
 </section>
}
const statuses={proposal:"Propuesta",active:"Activo",done:"Finalizado"};
const quotes={draft:"Borrador",sent:"Enviado",accepted:"Aceptado"};
const blankProject=():Project=>({id:createId(),name:"",client:"",price:0,estimatedHours:10,deadline:"",status:"proposal",quoteStatus:"draft"});
export function Projects({data,save,invoice,print,showHours}:Props&{invoice:(project:Project)=>void;print:(item:MoneyItem)=>void;showHours:()=>void}){
 const allow=useCreateGuard(data);
 const [edit,setEdit]=useState<Project>(),[selected,select]=useState(""),[query,search]=useState(""),[filter,setFilter]=useState("");
 const money=(n:number)=>n.toLocaleString("es-ES",{style:"currency",currency:data.preferences.currency});
 const current=data.projects.find(p=>p.id===selected);
 const visible=data.projects.filter(p=>(!filter||p.status===filter)&&matchText(projectName(p),query));
 const saveOne=(p:Project)=>save(saveProject(data,p));
 const locked=edit&&data.projects.some(p=>p.id===edit.id&&(projectLinks(data,p).bags.length||projectLinks(data,p).invoice));
 const {printPreview}=usePlatform();
 const preview=(p:Project)=>{
  const text=escapeHtml;
  printPreview(`<!doctype html><html lang="es"><meta charset="utf-8"><title>Presupuesto · ${text(p.name)}</title>
   <style>body{max-width:740px;margin:6% auto;padding:24px;color:#173449;font:16px/1.6 Arial;overflow-wrap:anywhere}h1{color:#5849b5;border-bottom:4px solid;padding-bottom:24px}section{white-space:pre-wrap;margin:36px 0}strong{font-size:24px}button{padding:12px}@media print{button{display:none}}</style>
   <body><b>${text(data.profile.business||data.profile.name)}</b><h1>Presupuesto</h1>
   <p>Cliente · ${text(p.client||"Sin asignar")}</p><h2>${text(p.name)}</h2><section>${text(p.scope||"")}</section>
   <p>Horas estimadas · ${text(p.estimatedHours)} h</p><p>Entrega · ${text(dateLabel(p.deadline))}</p>
   <hr><p>Importe antes de impuestos</p><strong>${text(money(p.price))}</strong><p><button onclick="window.print()">Imprimir / Guardar PDF</button></p></body></html>`);

 };
 const detail=(p:Project)=>{
  const links=projectLinks(data,p),bill=links.invoice,accepted=p.quoteStatus==="accepted";
  const client=data.clients.find(c=>c.name===p.client);
  const createBag=()=>{
   if(!allow("bags"))return;
   if(!client){alert("Registra el cliente y selecciónalo en el proyecto para crear su bolsa.");return}
   save({...data,bags:[...data.bags,{id:createId(),projectId:p.id,clientId:client.id,name:p.name,client:p.client,color:COLORS[data.bags.length%COLORS.length],total:Math.round(p.estimatedHours*3600),used:0,running:false}]});
  };
  const remove=()=>{
   if(data.money.some(x=>x.projectId===p.id||x.id===p.invoiceId)||links.bags.length){alert("Este proyecto tiene facturas o bolsas vinculadas. Puedes marcarlo como finalizado.");return}
   if(confirm("¿Eliminar el proyecto? Sus tareas se conservarán sin proyecto.")){
    save({...data,projects:data.projects.filter(x=>x.id!==p.id),tasks:data.tasks.map(t=>t.projectId===p.id?{...t,projectId:undefined}:t)});select("");
   }
  };
  return <>
   <button className="dir-back" onClick={()=>select("")}>← Todos los proyectos</button>
   <PageTitle kicker={p.client||"Sin cliente"} title={p.name}><div className="ledger-buttons">
    <button title="Eliminar proyecto" onClick={remove}><Trash2/></button>
    <button onClick={()=>setEdit(p)}><Pencil/>Editar</button>
    <button onClick={()=>preview(p)}><Printer/>Presupuesto PDF</button>
   </div></PageTitle>
   <div className="ledger-stats">
    <article>Presupuesto sin impuestos<strong>{money(p.price)}</strong></article>
    <article>Horas utilizadas<strong>{(links.used/3600).toLocaleString("es-ES",{maximumFractionDigits:2})} / {p.estimatedHours} h</strong></article>
    <article>Entrega<strong>{dateLabel(p.deadline)}</strong></article>
   </div>
   <div className="project-sheet">
    {p.scope&&<p>{p.scope}</p>}
    <div className="project-tools">
     <label>Presupuesto<select value={p.quoteStatus} disabled={accepted&&(!!bill||links.bags.length>0)} onChange={e=>{
      const quoteStatus=e.target.value as Project["quoteStatus"];
      saveOne({...p,quoteStatus,status:quoteStatus==="accepted"?(p.status==="proposal"?"active":p.status):"proposal"});
     }}>{Object.entries(quotes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     <label>Proyecto<select value={p.status} onChange={e=>saveOne({...p,status:e.target.value as Project["status"]})}>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     {links.bags.length?<button onClick={showHours}><Clock3/>Ver horas</button>:accepted&&<button onClick={createBag}><Clock3/>Crear bolsa de horas</button>}
     {bill?<button onClick={()=>print(bill)}><FileText/>{bill.number} · {labels[state(bill,localDay())]}</button>:accepted&&<button onClick={()=>invoice(p)}><FileText/>Crear factura</button>}
    </div>
    {!accepted&&<small>Al marcar el presupuesto como aceptado podrás crear la bolsa de horas y la factura.</small>}
   </div>
   <Tasks data={data} save={save} project={p}/>
  </>
 };
 return <section className="page work-view">
  {current?detail(current):<>
   <PageTitle kicker="Trabajo" title="Proyectos y presupuestos"><div className="ledger-buttons"><button onClick={()=>setEdit(blankProject())}><Plus/>Nuevo proyecto</button></div></PageTitle>
   <div className="ledger-stats">{Object.entries(statuses).map(([k,v])=><article key={k}>{k==="proposal"?"Propuestas":v+"s"}<strong>{data.projects.filter(p=>p.status===k).length}</strong></article>)}</div>
   <div className="dir-tools">
    <input type="search" aria-label="Buscar proyectos" value={query} onChange={e=>search(e.target.value)} placeholder="Buscar por proyecto o cliente"/>
    <select aria-label="Filtrar proyectos" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todos los estados</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   </div>
   <div className="dir-grid">{visible.map(p=>{
    const {completed,tasks,invoice:bill}=projectLinks(data,p);
    return <button className="project-tile" key={p.id} onClick={()=>select(p.id)}>
     <div className="work-heading"><small>{p.client||"Sin cliente"}</small><span className={"project-tag "+p.status}>{statuses[p.status]}</span></div>
     <h2>{p.name}</h2><small>Presupuesto · {quotes[p.quoteStatus]}{bill?" · "+labels[state(bill,localDay())]:""}</small>
     <div className="dir-data"><span>Sin impuestos<b>{money(p.price)}</b></span><span>Entrega<b className={p.status!=="done"&&p.deadline&&p.deadline<localDay()?"past":""}>{dateLabel(p.deadline)}</b></span></div>
     <progress aria-label="Tareas completadas" value={completed} max={tasks.length||1}/><small>{completed} de {tasks.length} tareas completadas</small>
    </button>
   })}</div>
   {!visible.length&&<div className="dir-empty"><FolderKanban/><h2>{data.projects.length?"Sin coincidencias":"Prepara tu primer presupuesto"}</h2>
    {data.projects.length?<button onClick={()=>{search("");setFilter("")}}>Limpiar filtros</button>:<><p>Define el trabajo, el precio y la entrega. Cuando el cliente acepte podrás facturarlo desde aquí.</p><button onClick={()=>setEdit(blankProject())}>Crear presupuesto</button></>}</div>}
  </>}
  {edit&&<Modal title={data.projects.some(p=>p.id===edit.id)?"Editar proyecto":"Nuevo proyecto y presupuesto"} close={()=>setEdit(undefined)}>
   <form className="modal-form" onSubmit={e=>{e.preventDefault();saveOne({...edit,name:edit.name.trim(),client:edit.client.trim()});select(edit.id);setEdit(undefined);setFilter("");search("")}}>
    <label>Proyecto<input required autoFocus value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>
    <label>Cliente<input list="project-clients" readOnly={!!locked} value={edit.client} onChange={e=>setEdit({...edit,client:e.target.value})}/></label>
    <datalist id="project-clients">{data.clients.map(c=><option key={c.id}>{c.name}</option>)}</datalist>
    <label>Alcance del trabajo<textarea value={edit.scope||""} onChange={e=>setEdit({...edit,scope:e.target.value})} placeholder="Entregables y condiciones del presupuesto"/></label>
    <div className="profile-numbers"><label>Precio sin impuestos ({data.preferences.currency})<input type="number" min="0" step="0.01" required value={edit.price} onChange={e=>setEdit({...edit,price:+e.target.value})}/></label>
    <label>Horas estimadas<input type="number" min="0.01" step="0.01" required value={edit.estimatedHours} onChange={e=>setEdit({...edit,estimatedHours:+e.target.value})}/></label></div>
    <label>Fecha de entrega<input type="date" value={edit.deadline} onChange={e=>setEdit({...edit,deadline:e.target.value})}/></label>
    {locked&&<small>El cliente está vinculado. Los cambios no modifican las horas contratadas ni las facturas anteriores.</small>}
    <button className="primary-art" disabled={!edit.name.trim()}>Guardar proyecto</button>
   </form>
  </Modal>}
 </section>
}

