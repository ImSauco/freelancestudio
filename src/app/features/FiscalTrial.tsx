import { useState } from "react";
import type { AppData, MoneyItem } from "../types";
import { usePlatform } from "../platform";
import { readFiscalResponse } from "../services/fiscalResponse";
import { FiscalBook, InstalledCertificates } from "./FiscalBook";
import { appendTrial, trialXml, type TrialRecord } from "../services/verifactu";

type Info = {subject:string; issuer:string; from:number; until:number; ca:boolean; state:"future"|"expired"|"current"};
declare global {
  interface Window { freelioCertificate?: {inspect(bytes:Uint8Array):Promise<Info>} }
}

function Certificate() {
  const [info,setInfo] = useState<Info>();
  const [error,setError] = useState(false);
  const [busy,setBusy] = useState(false);
  async function inspect(file:File) {
    setError(false);
    setInfo(undefined);
    setBusy(true);
    try {
      if (!window.freelioCertificate || !/\.(cer|crt)$/i.test(file.name) || file.size > 65536) throw Error();
      setInfo(await window.freelioCertificate.inspect(new Uint8Array(await file.arrayBuffer())));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return <section>
    <h4>Certificado digital</h4>
    <InstalledCertificates />
    {window.freelioCertificate ? <>
      <small>Solo certificado público .cer o .crt. Se lee en este equipo y no se guarda. No incluyas claves privadas.</small>
      <label>Consultar certificado público
        <input type="file" accept=".cer,.crt" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void inspect(file);
        }}/>
      </label>
      {error && <small role="alert">No se pudo leer el certificado. Comprueba el formato y el tamaño máximo de 64 KB.</small>}
      {info && <section role="status">
        <b>{info.state === "current" ? "Dentro del periodo de vigencia" : info.state === "expired" ? "Certificado caducado" : "Todavía no vigente"}</b>
        <small>{new Date(info.from).toLocaleString("es-ES")} — {new Date(info.until).toLocaleString("es-ES")}</small>
        <small>Titular · {info.subject}</small>
        <small>Emisor · {info.issuer}</small>
        {info.ca && <small>Es un certificado de autoridad certificadora.</small>}
        <small>La lectura no valida la identidad, la confianza de la cadena ni la revocación. No habilita la emisión.</small>
        <button className="settings-backup" onClick={() => setInfo(undefined)}>Ocultar certificado</button>
      </section>}
    </> : <small>La aplicación de escritorio permite consultar los datos y las fechas del certificado público.</small>}
  </section>;
}

const sample:MoneyItem = {
  id:"", type:"invoice", issuerTaxId:"89890001K",issuerName:"Emisor de prueba",
  client:"Cliente de prueba",clientTaxId:"12345678Z",concept:"Servicio de prueba",paid:false,
  number:"PRUEBA-001",date:"2026-01-15",tax:21,currency:"EUR",amount:121,
  lines:[{id:"1",description:"Servicio de prueba",quantity:1,unitPrice:100}],
};

function ResponseReader() {
  const [lines,setLines] = useState<ReturnType<typeof readFiscalResponse>>([]);
  const [error,setError] = useState("");
  async function read(file:File) {
    setLines([]);
    setError("");
    try {
      if (file.size > 2 * 1024 * 1024) throw Error("El archivo supera los 2 MB.");
      setLines(readFiscalResponse(await file.text()));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo leer el archivo.");
    }
  }
  return <section>
    <h4>Respuesta de la AEAT</h4>
    <small>Lectura informativa del XML. No verifica el origen del archivo ni modifica el estado de las facturas.</small>
    <label>Leer respuesta XML
      <input type="file" accept=".xml" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void read(file);
      }}/>
    </label>
    {error && <small role="alert">{error}</small>}
    {lines.map((line,index) => <section key={index}>
      <b>{line.action} · {line.number} · {line.status}</b>
      {line.error && <small>{line.error}</small>}
    </section>)}
  </section>;
}

export function FiscalTrial({data}:{data:AppData}) {
  const {download} = usePlatform();
  const [records,setRecords] = useState<TrialRecord[]>([]);
  const [id,select] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const invoices = data.money.filter(m => m.type === "invoice");
  async function run(action:"alta"|"anulacion"|"xml") {
    setBusy(true);
    setMessage("");
    try {
      if (action === "xml") {
        const xml = await trialXml(records);
        if (window.freelioFiscal) await window.freelioFiscal.validate(xml);
        download("freelio-prueba-sin-validez.xml",xml,"application/xml");
      } else {
        const item = id ? invoices.find(m => m.id === id) : sample;
        if (!item) throw Error("Selecciona una factura disponible.");
        setRecords(await appendTrial(records,item,action === "anulacion"));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo completar la prueba.");
    } finally {
      setBusy(false);
    }
  }
  return <details className="panel fiscal-trial">
    <summary>Certificado digital y VERI*FACTU · Pruebas</summary>
    <Certificate />
    <section>
      <h4>Simulación local de registros</h4>
      <small>Sin validez fiscal. Esta simulación se borra al salir de Ajustes. El libro de pruebas de escritorio se guarda por separado.</small>
      <label>Factura para la prueba
        <select value={id} disabled={busy} onChange={e => {select(e.target.value); setMessage("");}}>
          <option value="">Ejemplo ficticio · 121,00 €</option>
          {invoices.map(item => <option key={item.id} value={item.id}>{item.number} · {item.client}</option>)}
        </select>
      </label>
      <div>
        <button className="settings-backup" disabled={busy} onClick={() => run("alta")}>Simular alta</button>
        <button className="settings-backup" disabled={busy || !records.length} onClick={() => run("anulacion")}>Simular anulación</button>
      </div>
      {message && <small role="alert">{message}</small>}
      {records.map((record,index) => <section key={record.hash}>
        <b>{index+1} · {record.kind === "alta" ? "Alta" : "Anulación"} · {record.invoice.number}</b>
        <small>{record.time} · Huella SHA-256</small>
        <code>{record.hash}</code>
      </section>)}
      {!!records.length && <>
        <small>El XML de prueba incluye la identificación fiscal de las facturas elegidas y datos ficticios del productor.</small>
        <div>
          <button className="settings-backup" disabled={busy} onClick={() => run("xml")}>Descargar XML de prueba</button>
          <button className="settings-backup" disabled={busy} onClick={() => {setRecords([]);setMessage("");}}>Reiniciar prueba</button>
        </div>
      </>}
    </section>
    {window.freelioFiscal && <FiscalBook key={id} item={invoices.find(m=>m.id===id) ?? sample} />}
    <ResponseReader />
  </details>;
}
