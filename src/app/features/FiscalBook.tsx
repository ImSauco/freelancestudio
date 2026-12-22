import { useEffect, useState } from "react";
import type { MoneyItem } from "../types";
import type { openLedger } from "../../../electron/fiscal";
import { printTrial } from "../services/fiscalPrint";
import { usePlatform } from "../platform";

type Ledger = ReturnType<typeof openLedger>;
type Rows = ReturnType<Ledger["list"]>;
type Info = {subject:string;issuer:string;from:number;until:number;state:string};
const states = {accepted:"Aceptado",warning:"Aceptado con errores",rejected:"Rechazado",retry:"Reintento pendiente"};
type Outcome = keyof typeof states;
declare global {
  interface Window {
    freelioFiscal?: {
      list: (issuer:string)=>Promise<Rows>;
      environment: ()=>Promise<boolean>;
      submit: (issuer:string)=>Promise<Rows>;
      append: Ledger["append"];
      simulate: (issuer:string,status:Outcome)=>Promise<Rows>;
      installed: ()=>Promise<Info[]>;
      validate: (xml:string)=>Promise<boolean>;
    };
  }
}

export function InstalledCertificates() {
  const [list,setList] = useState<Info[]>();
  const [error,setError] = useState(false);
  if (!window.freelioFiscal || !navigator.userAgent.includes("Windows")) return null;
  return <>
    <button className="settings-backup" onClick={async()=>{
      setError(false);
      try {setList(await window.freelioFiscal!.installed());}
      catch {setError(true);}
    }}>Consultar certificados personales de Windows</button>
    {error && <small role="alert">No se pudo consultar el almacén de Windows.</small>}
    {list && <>
      {!list.length && <small>No se han encontrado certificados personales con clave asociada.</small>}
      {list.map((cert,i)=>{
        const days = Math.ceil((cert.until-Date.now())/86400000);
        return <section key={i}>
          <b>{cert.subject}</b>
          <small>{cert.issuer} · Hasta {new Date(cert.until).toLocaleDateString("es-ES")}</small>
          <strong>{cert.state === "future" ? "Todavía no vigente" : cert.state === "expired" ? "Caducado" :
            days <= 30 ? "Aviso de caducidad · "+days+" días" : "Dentro del periodo de vigencia"}</strong>
        </section>;
      })}
      <small>Solo metadatos públicos. No se comprueba la revocación ni se exporta la clave privada.</small>
      <button className="settings-backup" onClick={()=>setList(undefined)}>Ocultar lista</button>
    </>}
  </>;
}

export function FiscalBook({item}:{item:MoneyItem}) {
  const api = window.freelioFiscal!;
  const issuer = item.issuerTaxId?.trim().toUpperCase() ?? "";
  const {download} = usePlatform();
  const [rows,setRows] = useState<Rows>([]);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [outcome,setOutcome] = useState<Outcome>("accepted");
  const [simulate,setSimulate] = useState(false);
  const [external,setExternal] = useState(false);
  const ready = /^[A-Z0-9]{9}$/.test(issuer);
  const next = rows.find(row=>!row.history.length || row.history[0].status === "retry");
  async function run(work:()=>Promise<Rows>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {setRows(await work());}
    catch (e) {
      setSimulate(false);
      setError(e instanceof Error ? e.message.split("Error: ").at(-1)! : "No se pudo abrir el libro.");
    } finally {setBusy(false);}
  }
  useEffect(()=>{
    if (ready) void run(async()=>{
      setExternal(await api.environment());
      return api.list(issuer);
    });
  },[issuer]);
  useEffect(()=>{
    if (!next && simulate && !busy) setSimulate(false);
    if (!simulate || busy || !next) return;
    const wait = Math.max(1000,Number(next.history[0]?.retry || 0)-Date.now());
    const timer = setTimeout(()=>void run(()=>api.simulate(issuer,outcome)),wait);
    return ()=>clearTimeout(timer);
  },[simulate,busy,next,issuer,outcome]);

  if (!ready) return <small>Selecciona un documento con NIF del emisor para abrir el libro.</small>;
  const issued = rows.some(row=>row.entry.source === item.id && !!item.id);
  return <section>
    <h4>Libro de pruebas · {issuer}</h4>
    {external && <strong>Entorno externo de pruebas de la AEAT. El envío exige confirmación.</strong>}
    <small>Este historial se guarda en SQLite en el equipo, separado de las copias del negocio. Se conserva al eliminar el espacio local. Usa solo datos ficticios. El borrador original no se modifica.</small>
    <button className="settings-backup" disabled={busy || issued || (!!item.id && item.status !== "draft")} onClick={()=>{
      if (confirm("¿Guardar una copia permanente de prueba con número correlativo? No se enviará a la AEAT."))
        void run(()=>api.append("issue",item.id ? item : {...item,status:"draft",id:crypto.randomUUID()}));
    }}>{issued ? "Borrador ya registrado" : "Registrar borrador de prueba"}</button>
    {error && <small role="alert">{error}</small>}
    {!!rows.length && <>
      <small>{rows.length} registros · {next ? "Siguiente en cola · "+next.entry.invoice.number : "Cola vacía"}</small>
      {next && external && <button className="settings-backup" disabled={busy}
        onClick={()=>void run(()=>api.submit(issuer))}>Revisar envío a preproducción</button>}
      {next && !external && <>
        <label>Resultado simulado
          <select value={outcome} onChange={e=>setOutcome(e.target.value as Outcome)}>
            <option value="accepted">Aceptado</option><option value="warning">Aceptado con errores</option>
            <option value="rejected">Rechazado</option><option value="retry">Fallo de conexión</option>
          </select>
        </label>
        <button className="settings-backup" onClick={()=>setSimulate(!simulate)}>
          {simulate ? "Detener simulación" : "Procesar cola simulada"}
        </button>
        <small>Procesa los pendientes en orden mientras estés en esta pantalla. No hay conexión con Hacienda.</small>
      </>}
    </>}
    {rows.slice().reverse().map(({entry:e,history,xml,id})=>{
      const closed = rows.some(row=>row.entry.target === e.hash);
      const date = e.time.slice(0,10).split("-").reverse().join("/");
      return <details key={id}>
        <summary>{e.invoice.number} · {e.action==="issue"?"Alta":e.action==="correct"?"Rectificación":"Anulación"} · {date}</summary>
        <section>
          <small>{e.invoice.recipient} · {e.invoice.amounts.total} € · XSD validado · Sin validez fiscal</small>
          <code>{e.hash}</code>
          {!history.length && <small>{external ? "Pendiente de envío a pruebas" : "Pendiente de simulación"}</small>}
          {history.map((h,i)=><small key={i}>{new Date(Number(h.stamp)).toLocaleString("es-ES")} · {states[h.status as Outcome]} · {String(h.detail)}
            {h.receipt && <button className="settings-backup" onClick={()=>download("respuesta-"+id+".xml",String(h.receipt),"application/xml")}>Descargar respuesta</button>}
            {i===0 && h.retry ? " · Próximo intento desde "+new Date(Number(h.retry)).toLocaleTimeString("es-ES") : ""}</small>)}
          <div>
            <button className="settings-backup" onClick={()=>download("prueba-"+id+".xml",xml,"application/xml")}>Descargar XML</button>
            {e.kind==="alta" && <button className="settings-backup" onClick={()=>download(e.invoice.number+".html",printTrial(e),"text/html")}>Factura de prueba con QR</button>}
            {!closed && e.action==="issue" && <button className="settings-backup" disabled={busy} onClick={()=>{
              if (confirm("¿Registrar una rectificativa R4 por la diferencia total de esta factura de prueba?"))
                void run(()=>api.append("correct",item,e.hash));
            }}>Rectificar importe completo</button>}
            {!closed && e.kind==="alta" && <button className="settings-backup" disabled={busy} onClick={()=>{
              if (confirm("¿Añadir un registro de anulación de prueba? Se conservará el original."))
                void run(()=>api.append("cancel",item,e.hash));
            }}>Anular registro</button>}
          </div>
        </section>
      </details>;
    })}
  </section>;
}
