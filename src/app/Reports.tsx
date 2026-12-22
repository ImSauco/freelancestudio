import {usePlatform} from "./platform";
import "../styles/reports.css";
﻿import {useState} from "react";
import {ChevronLeft,ChevronRight,Download,TrendingUp,Receipt,WalletCards,Clock3} from "lucide-react";
import {PageTitle} from "./SharedUI";
import {localDay} from "./timeTracking";
import {monthShift} from "./calendar";
import {periods,report,reportCsv,step} from "./reportData";
import type {Period} from "./reportData";
import type {AppData,View} from "./types";
import {effectiveRate} from "./domain";

const palette=["#6353bd","#14816e","#cf573d","#ab7114","#4074ac","#aa467b","#697781"];
const format=(n:number)=>n.toLocaleString("es-ES",{maximumFractionDigits:2});
const time=(s:number)=>s>0&&s<36?s+" s":format(s/3600)+" h";
const percent=(n:number)=>format(Math.round(n*10)/10)+" %";

export function Reports({data,go}:{data:AppData;go:(view:View)=>void}){
 const today=localDay();
 const [period,setPeriod]=useState<Period>("year"),[anchor,setAnchor]=useState(today);
 const [currency,chooseCurrency]=useState(data.preferences.currency);
 const [picked,pick]=useState(""),[metric,setMetric]=useState("money");
 const currencies=Array.from(new Set([data.preferences.currency,...data.money.map(x=>x.currency||data.preferences.currency)]));
 const r=report(data,anchor,period,currency);
 const money=(n:number)=>n.toLocaleString("es-ES",{style:"currency",currency});
 const year=anchor.slice(0,4),month=Number(anchor.slice(5,7));
 const caption=period==="year"?year:period==="quarter"?Math.ceil(month/3)+"º trimestre "+year:
   period==="month"?new Date(anchor+"T12:00:00").toLocaleDateString("es-ES",{month:"long",year:"numeric"}):"Todo el historial";
 const change=(n:number)=>{setAnchor(monthShift(anchor,n*step[period]));pick("")};
 const platform=usePlatform();
 const download=()=>platform.download("Freelio-"+(r.start?r.start+"_"+r.end:"historico")+"-"+currency+".csv",reportCsv(r),"text/csv;charset=utf-8");
 const hours=metric==="time";
 const max=Math.max(0,...r.points.map(p=>hours?p.seconds:Math.max(p.billed,p.expenses)));
 const current=r.points.find(p=>p.key===picked)||r.points.find(p=>today.startsWith(p.key))||r.points.find(p=>hours?p.seconds:p.billed||p.expenses)||r.points[0];
 const summary=[
  {name:"Facturado",value:money(r.billed),hint:money(r.collected)+" cobrados",Icon:TrendingUp},
  {name:"Pendiente de cobro",value:money(r.pending),hint:r.billed?percent(r.collected/r.billed*100)+" cobrado":"Sin facturación",Icon:WalletCards},
  {name:"Gastos",value:money(r.expenses),hint:r.spending.length===1?"1 categor\u00eda":r.spending.length+" categor\u00edas",Icon:Receipt},
  {name:"Balance",value:money(r.balance),hint:r.margin===null?"Sin margen calculable":"Margen · "+percent(r.margin),Icon:TrendingUp}
 ];
 const slices=r.spending.slice(0,6);
 if(r.spending.length>6)slices.push({name:"Resto de categorías",value:r.spending.slice(6).reduce((s,c)=>s+c.value,0)});
 let angle=0;
 const gradient=slices.map(({value},i)=>{
  const from=angle;
  angle+=r.expenses?value/r.expenses*360:0;
  return palette[i]+" "+from+"deg "+angle+"deg";
 }).join(",");
 return <section className="page insights">
  <PageTitle kicker="Análisis del negocio" title="Informes">
   <div className="ledger-buttons"><button onClick={download}><Download/>Exportar CSV</button></div>
  </PageTitle>
  <div className="insight-controls">
   <div className="work-switch">{(Object.keys(periods) as Period[]).map(k=><button key={k} aria-pressed={period===k} onClick={()=>{setPeriod(k);pick("")}}>{periods[k]}</button>)}</div>
   <div className="insight-range">
    {period!=="all"&&<button aria-label="Periodo anterior" onClick={()=>change(-1)}><ChevronLeft/></button>}
    <b aria-live="polite">{caption}</b>
    {period!=="all"&&<button aria-label="Periodo siguiente" onClick={()=>change(1)}><ChevronRight/></button>}
    {period!=="all"&&!(today>=r.start&&today<=r.end)&&<button onClick={()=>{setAnchor(today);pick("")}}>Actual</button>}
    {currencies.length>1&&<select aria-label="Divisa" value={currency} onChange={e=>chooseCurrency(e.target.value)}>{currencies.map(c=><option key={c}>{c}</option>)}</select>}
   </div>
  </div>
  <div className="ledger-stats">{summary.map(({name,value,hint,Icon})=><article key={name}>
   <span><Icon/>{name}</span><strong>{value}</strong><small>{hint}</small>
  </article>)}</div>
  <div className="insight-grid">
   <article className="insight-panel">
    <div className="insight-title"><h2>Evolución</h2><div className="work-switch">
     <button aria-pressed={!hours} onClick={()=>setMetric("money")}>Importes</button>
     <button aria-pressed={hours} onClick={()=>setMetric("time")}>Horas</button>
    </div></div>
    {!max?<div className="insight-empty"><p>{hours?"Sin sesiones fechadas en este periodo.":"Sin facturas emitidas ni gastos en este periodo."}</p>
     <button onClick={()=>go(hours?"hours":"finance")}>{hours?"Ver control de tiempo":"Ver facturación"}</button></div>:<>
     <div className="insight-key" aria-live="polite"><b>{period==="month"?"Días ":""}{current.label}</b>
      {hours?<span>Horas · {time(current.seconds)}</span>:<><span>Facturado · {money(current.billed)}</span><span>Gastos · {money(current.expenses)}</span></>}
     </div>
     <div className="insight-chart">
      {r.points.map(p=><button key={p.key} aria-pressed={current.key===p.key}
       aria-label={p.label+" · "+(hours?time(p.seconds):money(p.billed)+" facturados, "+money(p.expenses)+" de gastos")}
       onClick={()=>pick(p.key)} onMouseEnter={()=>pick(p.key)} onFocus={()=>pick(p.key)}>
       <span><i style={{height:(hours?p.seconds:p.billed)/max*100+"%"}}/>
        {!hours&&<i style={{height:p.expenses/max*100+"%"}}/>}</span>
       <small>{p.label}</small>
      </button>)}
     </div>
     <details><summary>Ver cifras por periodo</summary>
      {r.points.map(p=><div className="insight-line" key={p.key}><b>{p.label}</b><span>{hours?time(p.seconds):money(p.billed)+" − "+money(p.expenses)+" = "+money(p.billed-p.expenses)}</span></div>)}
     </details>
    </>}
   </article>
   <article className="insight-panel">
    <h2>Distribución de gastos</h2>
    {!r.expenses?<div className="insight-empty"><p>Sin gastos registrados en este periodo.</p><button onClick={()=>go("finance")}>Ver facturación y gastos</button></div>:<>
     <div className="insight-ring" style={{background:"conic-gradient("+gradient+")"}}><b>{money(r.expenses)}</b></div>
     {slices.map((c,i)=><div className="insight-line" key={i}><span><i style={{background:palette[i]}}/>{c.name}</span><b>{percent(c.value/r.expenses*100)}</b></div>)}
     <details><summary>Ver importes por categoría</summary>{r.spending.map(c=><div className="insight-line" key={c.name}><span>{c.name}</span><b>{money(c.value)}</b></div>)}</details>
    </>}
   </article>
  </div>
  <article className="insight-panel insight-time">
   <h2><Clock3/>Tiempo de cliente</h2>
   <span>Tiempo registrado<b>{time(r.seconds)}</b></span>
   <span>Sesiones<b>{r.count}</b></span>
   <span>Tarifa efectiva<b>{r.rate===null?"—":money(r.rate)+"/h"}</b></span>
   <span>Tarifa configurada<b>{moneyInProfile(data)}/h</b></span>
  </article>
  <article className="insight-panel">
   <h2>Facturación por cliente</h2>
   {r.clients.length?<div className="insight-customers">
    <div className="insight-head"><span>Cliente</span><span>Facturado</span><span>Pendiente</span><span>Tiempo</span><span>Tarifa efectiva</span></div>
    {r.clients.map((c,i)=><div className="insight-customer" key={i}>
     <b>{c.name}<span className="insight-track"><i style={{width:(r.billed?c.billed/r.billed*100:0)+"%"}}/></span></b>
     <span data-label="Facturado">{money(c.billed)}</span><span data-label="Pendiente">{money(c.pending)}</span>
     <span data-label="Tiempo">{time(c.seconds)}</span><span data-label="Tarifa efectiva">{c.seconds&&currencies.length===1?money(effectiveRate(c.billed,c.seconds))+"/h":"—"}</span>
    </div>)}
   </div>:<p>Los clientes aparecerán cuando tengan facturas emitidas o tiempo registrado en el periodo.</p>}
  </article>
  <div className="insight-notes">
   <p>Los importes incluyen impuestos. El balance es la facturación menos los gastos registrados. Los cobros se agrupan por fecha de emisión de la factura, sin borradores ni anulaciones.</p>
   <p>La tarifa efectiva divide la facturación entre las horas de cliente. Las sesiones se asignan a su fecha de inicio y se incluyen al cerrarlas o pausarlas.</p>
   {r.undated>0&&<p>El histórico incluye {time(r.undated)} sin fecha, fuera del gráfico temporal.</p>}
   {currencies.length>1&&<p>Los importes corresponden a la divisa elegida. Las horas incluyen todas las divisas, por lo que la tarifa efectiva no se calcula.</p>}
  </div>
 </section>
}

function moneyInProfile(data:AppData){
 return data.profile.hourlyRate.toLocaleString("es-ES",{style:"currency",currency:data.preferences.currency});
}
