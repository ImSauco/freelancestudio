import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { validateXML } from "xmllint-wasm";
import { fiscalHash, fiscalTime, prepareInvoice, trialXml, type TrialRecord } from "../src/app/services/verifactu";
import type { MoneyItem } from "../src/app/types";
import type { Producer } from "../src/app/services/verifactu";
export {postPreproduction} from "./preproduction";

type Action = "issue" | "correct" | "cancel";
type Entry = TrialRecord & {source:string; action:Action; target?:string; document:MoneyItem};
type Result = "accepted" | "warning" | "rejected" | "retry";
type Delivery = (soap:string,entry:Entry) => Promise<{status:Result; detail:string;wait?:number;receipt?:string} | null>;
const digest = (previous:string,payload:string,xml:string) =>
  createHash("sha256").update(JSON.stringify([previous,payload,xml])).digest("hex");

export async function validate(xml:string,folder:string) {
  if (typeof xml !== "string" || xml.length > 8000000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("XML no admitido.");
  const load = (fileName:string) => ({fileName,contents:readFileSync(join(folder,fileName),"utf8")});
  const info = load("SuministroInformacion.xsd");
  info.contents = info.contents.replace("http://www.w3.org/TR/xmldsig-core/xmldsig-core-schema.xsd","xmldsig-core-schema.xsd");
  const sig = load("xmldsig-core-schema.xsd");
  sig.contents = sig.contents.replace(/<!DOCTYPE[\s\S]*?\]>/,"");
  const result = await validateXML({xml,schema:load("SuministroLR.xsd"),preload:[info,sig]});
  if (!result.valid) throw Error("XSD · " + result.errors[0]?.message);
  return true;
}

export function envelope(xml:string) {
  return '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header/><soap:Body>'+
    xml.replace(/^<\?xml[^>]+>/,"")+"</soap:Body></soap:Envelope>";
}

export function openLedger(path:string,schemas:string,now=()=>new Date(),producer?:Producer) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS records(
      id INTEGER PRIMARY KEY, issuer TEXT NOT NULL, payload TEXT NOT NULL, xml TEXT NOT NULL,
      seal TEXT NOT NULL UNIQUE, hash TEXT NOT NULL UNIQUE, previous TEXT NOT NULL,
      UNIQUE(issuer,previous));
    CREATE TABLE IF NOT EXISTS attempts(
      id INTEGER PRIMARY KEY, record INTEGER NOT NULL REFERENCES records(id),
      stamp INTEGER NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL, retry INTEGER);
    CREATE INDEX IF NOT EXISTS by_record ON attempts(record,id);
    CREATE TABLE IF NOT EXISTS receipts(
      attempt INTEGER PRIMARY KEY REFERENCES attempts(id), xml TEXT NOT NULL, available INTEGER NOT NULL);
  `);
  for (const table of ["records","attempts","receipts"]) for (const op of ["UPDATE","DELETE"])
    db.exec("CREATE TRIGGER IF NOT EXISTS lock_"+table+"_"+op+" BEFORE "+op+" ON "+table+
      " BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;");
  function list(issuer:string) {
    if (!/^[A-Z0-9]{9}$/.test(issuer)) throw Error("Revisa el NIF del emisor.");
    const rows = db.prepare("SELECT * FROM records WHERE issuer=? ORDER BY id").all(issuer);
    let last = "",seal = "";
    return rows.map(row => {
      const entry:Entry = JSON.parse(String(row.payload));
      if (entry.invoice.nif !== issuer || row.hash !== entry.hash || row.previous !== last ||
          entry.previous !== last || digest(seal,String(row.payload),String(row.xml)) !== row.seal)
        throw Error("La cadena local no supera la comprobación de integridad.");
      last = entry.hash;
      seal = String(row.seal);
      const history = db.prepare("SELECT stamp,status,detail,retry,r.xml AS receipt FROM attempts a LEFT JOIN receipts r ON r.attempt=a.id WHERE record=? ORDER BY a.id DESC").all(row.id);
      return {id:Number(row.id),entry,xml:String(row.xml),seal,history};
    });
  }

  async function append(action:Action,item:MoneyItem,target?:string) {
    if (!["issue","cancel","correct"].includes(action)) throw Error("Operación desconocida.");
    const issuer = item.issuerTaxId?.trim().toUpperCase() ?? "";
    const rows = list(issuer);
    const previous = rows.at(-1);
    const original = rows.find(row=>row.entry.hash === target)?.entry;
    const date = now();
    const time = fiscalTime(date);
    if (previous && Date.parse(previous.entry.time) > date.getTime()) throw Error("Revisa el reloj del dispositivo.");
    const day = time.slice(0,10), year = day.slice(0,4);
    const series = (action === "correct" ? "PR-R-" : "PR-F-") + year + "-";
    const count = rows.filter(r=>r.entry.kind === "alta" && r.entry.invoice.number.startsWith(series)).length;
    const number = series + String(count+1).padStart(5,"0");
    let document:MoneyItem;
    let invoice:TrialRecord["invoice"];
    if (action === "issue") {
      if (item.status !== "draft" || !item.id || rows.some(r=>r.entry.source === item.id))
        throw Error("Solo se puede registrar una vez cada borrador.");
      document = {...item,number,date:day,status:"sent",paid:false,paidAmount:0};
      invoice = prepareInvoice(document);
    } else {
      if (!original || original.kind !== "alta" || rows.some(r=>r.entry.target === target) ||
          (action === "correct" && original.action !== "issue"))
        throw Error("Registro no disponible para esta operación.");
      document = original.document;
      invoice = original.invoice;
      if (action === "correct") {
        const f = original.invoice;
        document = {...document,id:"R-"+original.hash,number,date:day,amount:-document.amount,
          invoiceTitle:"Rectificativa por diferencias",concept:"Rectificación total de "+f.number,
          lines:document.lines?.map(line=>({...line,quantity:-line.quantity})),dueDate:undefined,
          notes:"Rectifica "+f.number+" de "+f.date};
        invoice = {...f,number,date:day.split("-").reverse().join("-"),description:document.concept,
          correction:{nif:f.nif,number:f.number,date:f.date},base:"-"+f.base,
          amounts:{total:"-"+f.amounts.total,vat:"-"+f.amounts.vat}};
      }
    }
    const kind = action === "cancel" ? "anulacion" : "alta";
    const prior = previous?.entry.hash ?? "";
    const hash = await fiscalHash({...invoice,previous:prior,time,amounts:kind === "alta" ? invoice.amounts : undefined});
    const entry:Entry = {action,invoice,kind,document,time,hash,previous:prior,source:document.id,
      target:action === "issue" ? undefined : target};
    const payload = JSON.stringify(entry);
    const xml = await trialXml([entry],previous?.entry,producer);
    await validate(xml,schemas);
    // UNIQUE(issuer,previous) also rejects competing writes while validation was running.
    try {
      db.prepare("INSERT INTO records(issuer,payload,xml,seal,hash,previous) VALUES(?,?,?,?,?,?)")
        .run(issuer,payload,xml,digest(previous?.seal ?? "",payload,xml),hash,prior);
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE constraint"))
        throw Error("El libro ha cambiado en otra ventana. Revisa el historial antes de repetir la operación.");
      throw error;
    }
    return list(issuer);
  }

  let working = false;
  async function dispatch(issuer:string,deliver:Delivery) {
    if (working) return;
    working = true;
    try {
      const since = db.prepare("SELECT max(available) AS stamp FROM receipts").get();
      if (Number(since?.stamp) > now().getTime()) throw Error("Espera el intervalo indicado por la AEAT.");
      const row = list(issuer).find(r=>!r.history.length || r.history[0].status === "retry");
      if (!row || Number(row.history[0]?.retry ?? 0) > now().getTime()) return;
      let result:Awaited<ReturnType<Delivery>>;
      try { result = await deliver(envelope(row.xml),row.entry); }
      catch { result = {status:"retry",detail:"Sin confirmación. Revisa la conexión, el certificado y el estado del registro."}; }
      const stamp = now().getTime();
      if (!result) return;
      const retry = result.status === "retry" ? stamp + Math.min(3600000,60000 * 2 ** row.history.length) : null;
      db.exec("BEGIN IMMEDIATE");
      try {
        const saved = db.prepare("INSERT INTO attempts(record,stamp,status,detail,retry) VALUES(?,?,?,?,?)")
          .run(row.id,stamp,result.status,result.detail,retry);
        if (result.receipt) db.prepare("INSERT INTO receipts VALUES(?,?,?)")
          .run(saved.lastInsertRowid,result.receipt,stamp+(result.wait ?? 60)*1000);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    } finally {working = false;}
  }
  return {list,append,dispatch,close:()=>db.close()};
}
