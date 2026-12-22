import {paid,left,state,labels} from "./ledger";
import {useState} from "react";
import {Pencil, Copy, FileText, Trash2, CalendarDays, Paperclip, Search, WalletCards} from "lucide-react";
import type {MoneyItem} from "./types";

export const categories=["Servicios profesionales","Software y suscripciones","Material y compras","Transporte y dietas","Marketing","Formación","Otros"];
const colors=["#6454bf","#007965","#ba4a35","#386298","#9b426b","#81650a","#536578"];
export const categoryColor=(name:string)=>colors[categories.indexOf(name)]||colors[6];
const dateLabel=(date?:string)=>date?.split("-").reverse().join("/")||"—";
type Props={
 items:MoneyItem[]; day:string; tab:string; switchTab:(tab:string)=>void;
 money:(amount:number,currency?:string)=>string;
 edit:(x:MoneyItem,duplicate:boolean)=>void;
 remove:(x:MoneyItem)=>void; print:(x:MoneyItem)=>void; emit:(x:MoneyItem)=>void;
 collect:(x:MoneyItem)=>void; send:(x:MoneyItem)=>void;
 trial?:(x:MoneyItem)=>void;
};
export function FinancePanel({items,day,tab,switchTab,money,edit,remove,print,emit,collect,send,trial}:Props){
 const [query,search]=useState(""),[client,selectClient]=useState(""),[status,filter]=useState(""),[from,start]=useState(""),[to,end]=useState("");
 const reset=()=>{search("");selectClient("");filter("");start("");end("")};
 const expense=tab==="Gastos", recurring=tab==="Recurrentes";
 const source=items.filter(x=>expense?x.type==="expense":x.type==="invoice"&&(!recurring||x.recurrence&&x.status!=="cancelled"));
 const names=Array.from(new Set(source.map(x=>x.client).filter(Boolean))).sort();
 const list=source.filter(x=>(!client||client===x.client)&&(!status||state(x,day)===status)&&(!from||x.date>=from)&&(!to||x.date<=to)&&
   [x.number,x.concept,x.client,x.category].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
   .sort((a,b)=>recurring?(a.nextIssueDate||"").localeCompare(b.nextIssueDate||""):b.date.localeCompare(a.date));
 const issued=list.filter(x=>x.status!=="cancelled"&&x.status!=="draft");
 const sum=(fn:(x:MoneyItem)=>number)=>issued.reduce((s,x)=>s+fn(x),0);
 const total=sum(x=>x.amount);
 const stats=expense?[["Gastos",total],["Pagado",sum(x=>x.paid?x.amount:0)],["Por pagar",sum(x=>x.paid?0:x.amount)]]:
 [["Facturado",total],["Cobrado",sum(paid)],["Pendiente",sum(left)],["De ello, vencido",sum(x=>state(x,day)==="overdue"?left(x):0)]];
 const groups=new Map<string,number>();
 if(expense)for(const x of list){const key=x.category||"Otros";groups.set(key,(groups.get(key)||0)+x.amount)}
 const label=(key:string)=>expense?(key==="paid"?"Pagado":"Por pagar"):labels[key as keyof typeof labels];
 return <div className="ledger">
  <div className="ledger-tabs">{["Facturas","Gastos","Recurrentes"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{reset();switchTab(t)}}>{t}</button>)}</div>
  <div className="ledger-stats">{stats.map(([name,value])=><article key={name}><span>{name}</span><strong>{money(Number(value))}</strong></article>)}</div>
  {expense&&groups.size>0&&<div className="expense-groups">{Array.from(groups).sort((a,b)=>b[1]-a[1]).map(([name,value])=><span key={name}><i style={{background:categoryColor(name)}}/>{name} <b>{money(value)}</b></span>)}</div>}
  <section className="register">
   <div className="ledger-filters">
    <label><Search size={16}/> Buscar<input type="search" value={query} placeholder={expense?"Concepto o categoría":"Número o concepto"} onChange={e=>search(e.target.value)}/></label>
    <label>{expense?"Proveedor":"Cliente"}<select value={client} onChange={e=>selectClient(e.target.value)}><option value="">Todos</option>{names.map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Estado<select value={status} onChange={e=>filter(e.target.value)}><option value="">Todos</option>{(expense?["paid","sent"]:Object.keys(labels)).map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
    <label>Desde<input type="date" max={to} value={from} onChange={e=>start(e.target.value)}/></label>
    <label>Hasta<input type="date" min={from} value={to} onChange={e=>end(e.target.value)}/></label>
    <button onClick={reset}>Limpiar</button>
   </div>
   <div className="ledger-count">{list.length} {list.length===1?"registro":"registros"} · {expense?"Gastos filtrados":"Totales sin borradores ni anuladas"}</div>
   {!list.length?<p>{source.length?"No hay coincidencias. Prueba a limpiar los filtros.":recurring?"Selecciona una repetición al crear una factura para verla aquí.":expense?"Registra un gasto para ver el desglose por categoría.":"Crea tu primera factura para empezar a gestionar los cobros."}</p>:
   <table><thead><tr><th>{expense?"Gasto":"Factura y cliente"}</th><th>Fecha</th><th>Estado</th><th>Total</th><th>Acciones</th></tr></thead>
   <tbody>{list.map(x=>{
    const key=state(x,day),cancelled=key==="cancelled";
    return <tr key={x.id}>
     <td><b>{expense?x.concept:[x.number,x.client].filter(Boolean).join(" · ")||x.concept}</b><small>{expense?[x.client,x.category].filter(Boolean).join(" · "):x.concept}</small></td>
     <td>{dateLabel(x.date)}{!expense&&x.dueDate&&<small>Vence {dateLabel(x.dueDate)}</small>}{x.recurrence&&<small>Próxima {dateLabel(x.nextIssueDate)}</small>}</td>
     <td><span className={"badge "+key}>{label(key)}</span></td>
     <td><b>{money(x.amount,x.currency)}</b>{!expense&&!cancelled&&paid(x)>0&&left(x)>0&&<small>Faltan {money(left(x),x.currency)}</small>}</td>
     <td><div className="ledger-actions">
      {key==="draft"&&<button onClick={()=>send(x)}>Marcar enviada</button>}
      {key==="draft"&&trial&&<button onClick={()=>trial(x)}>Emitir en pruebas</button>}
      {!expense&&!cancelled&&key!=="paid"&&key!=="draft"&&<button title="Registrar cobro" onClick={()=>collect(x)}><WalletCards/>Cobrar</button>}
      {(expense||key==="draft")&&<button title="Editar" onClick={()=>edit(x,false)}><Pencil/></button>}
      <button title="Duplicar" onClick={()=>edit(x,true)}><Copy/></button>
      {!expense&&<button title="Imprimir o guardar PDF" onClick={()=>print(x)}><FileText/></button>}
      {expense&&x.attachment&&/^data:(image\/(webp|jpeg|png)|application\/pdf);base64,/.test(x.attachment)&&<a title="Descargar justificante" download={"justificante-"+x.date+"."+x.attachment.split(";")[0].split("/")[1]} href={x.attachment}><Paperclip/></a>}
      {x.recurrence&&!cancelled&&<button title="Emitir siguiente factura" onClick={()=>emit(x)}><CalendarDays/></button>}
      {!cancelled&&<button title={expense?"Eliminar gasto":"Anular factura"} onClick={()=>remove(x)}><Trash2/></button>}
     </div></td>
    </tr>})}</tbody></table>}
  </section>
 </div>
}

