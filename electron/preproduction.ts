import {DOMParser} from "@xmldom/xmldom";
import {execFile} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import type { TrialRecord } from "../src/app/services/verifactu";

export function parseReceipt(xml:string,entry:TrialRecord) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("Respuesta no válida");
  const fail = () => {throw Error("XML de respuesta no válido");};
  const doc = new DOMParser({errorHandler:{warning:fail,error:fail,fatalError:fail}}).parseFromString(xml,"application/xml");
  const one = (parent:Document | Element,name:string,optional=false) => {
    const matches = parent.getElementsByTagNameNS("*",name);
    if (!matches.length && optional) return "";
    if (matches.length !== 1) throw Error("Campo de respuesta incorrecto");
    return matches.item(0)!.textContent?.trim() || "";
  };
  one(doc,"RespuestaRegFactuSistemaFacturacion");
  one(doc,"RespuestaLinea");
  const line = doc.getElementsByTagNameNS("*","RespuestaLinea").item(0)!;
  const f = entry.invoice;
  if (one(line,"IDEmisorFactura") !== f.nif || one(line,"NumSerieFactura") !== f.number ||
      one(line,"FechaExpedicionFactura") !== f.date ||
      one(line,"TipoOperacion") !== (entry.kind === "alta" ? "Alta" : "Anulacion"))
    throw Error("La respuesta no corresponde al registro enviado");
  const status = one(line,"EstadoRegistro");
  const wait = one(doc,"TiempoEsperaEnvio");
  if (!/^\d{1,6}$/.test(wait) || !["Correcto","Incorrecto","AceptadoConErrores"].includes(status)) throw Error("Estado desconocido");
  const detail = [one(doc,"CSV",true),one(line,"CodigoErrorRegistro",true),one(line,"DescripcionErrorRegistro",true)]
    .filter(Boolean).join(" · ");
  return {status:status === "Correcto" ? "accepted" as const : status === "Incorrecto" ? "rejected" as const : "warning" as const,
    detail,wait:Number(wait),receipt:xml};
}

export async function postPreproduction(soap:string,entry:TrialRecord,thumb:string,folder:string) {
  if (process.platform !== "win32" || !/^[0-9A-F]{40}$/i.test(thumb)) throw Error("Falta el certificado de pruebas");
  const exe = join(process.env.SystemRoot!,"System32","WindowsPowerShell","v1.0","powershell.exe");
  const script = readFileSync(join(folder,"aeat-pre.ps1"),"utf8");
  const xml = await new Promise<string>((resolve,reject)=>{
    const task = execFile(exe,["-NoProfile","-NonInteractive","-Command",script],
      {windowsHide:true,timeout:60000,maxBuffer:2097152,encoding:"utf8"},
      (error,out)=>error ? reject(Error("Comprueba la conexión y el certificado")) : resolve(out));
    task.stdin?.on("error",reject);
    task.stdin?.end(JSON.stringify({thumb,body:Buffer.from(soap).toString("base64")}));
  });
  return parseReceipt(xml,entry);
}
