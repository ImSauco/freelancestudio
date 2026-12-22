import type { MoneyItem } from "../types";
import { lineTotals } from "./financials";

type Identity = { nif:string; number:string; date:string };
type Amounts = { vat:string; total:string };
type Input = Identity & {time:string; previous:string; amounts?:Amounts; correction?:Identity};

export async function fiscalHash(input:Input) {
  const {nif,number,date,time,previous,amounts} = input;
  const suffix = amounts ? "" : "Anulada";
  const parts = [
    ["IDEmisorFactura"+suffix,nif],
    ["NumSerieFactura"+suffix,number],
    ["FechaExpedicionFactura"+suffix,date],
  ];
  if (amounts) parts.push(["TipoFactura",input.correction ? "R4" : "F1"],["CuotaTotal",amounts.vat],["ImporteTotal",amounts.total]);
  parts.push(["Huella",previous],["FechaHoraHusoGenRegistro",time]);
  const text = parts.map(([field,value]) => field+"="+value.trim()).join("&");
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b => b.toString(16).padStart(2,"0")).join("").toUpperCase();
}

export function fiscalTime(date:Date) {
  const minutes = -date.getTimezoneOffset();
  const local = new Date(date.getTime()+minutes*60000).toISOString().slice(0,19);
  const two = (n:number) => String(n).padStart(2,"0");
  return local + (minutes < 0 ? "-" : "+") + two(Math.floor(Math.abs(minutes)/60)) + ":" + two(Math.abs(minutes)%60);
}

function required(text:string | undefined,label:string,max:number) {
  const value = text?.trim();
  if (!value || value.length > max || /[\u0000-\u001f]/.test(value)) throw Error("Revisa " + label + ".");
  return value;
}
function nif(value:string | undefined) {
  const id = required(value,"el NIF",9).toUpperCase();
  if (!/^[A-Z0-9]\d{7}[A-Z0-9]$/.test(id)) throw Error("Revisa el formato de los NIF españoles.");
  return id;
}

export function prepareInvoice(item:MoneyItem) {
  if (item.type !== "invoice" || item.currency !== "EUR" || !item.lines?.length ||
      !item.tax || ![4,10,21].includes(item.tax) || item.withholding)
    throw Error("Solo se admiten facturas F1 en euros con un tipo de IVA del 4, 10 o 21 % y sin retenciones.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) ||
      new Date(item.date).toISOString().slice(0,10) !== item.date) throw Error("Fecha de expedición incorrecta.");
  const totals = lineTotals(item.lines,item.tax,item.discount ?? 0,item.personalDiscount ?? 0,0);
  const base = Math.round(totals.base * 100);
  const vat = Math.round(base * item.tax / 100);
  if (!Number.isSafeInteger(base) || base <= 0 || !Number.isSafeInteger(base+vat) ||
      Math.round(item.amount*100) !== base+vat) throw Error("Revisa el importe, la base y el redondeo del IVA.");
  return {
    nif:nif(item.issuerTaxId),issuer:required(item.issuerName,"el nombre del emisor",120),
    number:required(item.number,"el número de factura",60),date:item.date.split("-").reverse().join("-"),
    recipient:required(item.client,"el destinatario",120),recipientId:nif(item.clientTaxId),
    description:required(item.concept,"el concepto",500),rate:item.tax.toFixed(2),base:(base/100).toFixed(2),
    amounts:{vat:(vat/100).toFixed(2),total:((base+vat)/100).toFixed(2)},
  };
}

type Invoice = ReturnType<typeof prepareInvoice> & {correction?:Identity};
export type TrialRecord = {
  invoice:Invoice; kind:"alta"|"anulacion"; time:string; hash:string; previous:string;
};

export async function appendTrial(chain:TrialRecord[], item:MoneyItem, cancel=false, now=new Date()) {
  if (chain.length >= 1000) throw Error("Se ha alcanzado el límite de la prueba.");
  const source = prepareInvoice(item);
  const last = chain.at(-1);
  if (last && last.invoice.nif !== source.nif) throw Error("Usa el mismo emisor en toda la prueba.");
  const same = chain.filter(r => r.invoice.number === source.number && r.invoice.date === source.date);
  if (cancel ? same.length !== 1 : same.length > 0) throw Error(cancel ?
    "Primero genera un alta de prueba sin anular." : "Ya existe ese registro de prueba.");
  const invoice = cancel ? same[0].invoice : source;
  const previous = last?.hash ?? "";
  const time = fiscalTime(now);
  const hash = await fiscalHash({...invoice,previous,time,amounts:cancel ? undefined : invoice.amounts});
  const record:TrialRecord = {invoice,kind:cancel ? "anulacion" : "alta",time,hash,previous};
  return [...chain,record];
}

const escape = (value:string) => value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const tag = (name:string,value:string) => "<i:"+name+">"+escape(value)+"</i:"+name+">";
const block = (name:string,children:string) => "<i:"+name+">"+children+"</i:"+name+">";
function identity(invoice:Invoice,suffix="") {
  return tag("IDEmisorFactura"+suffix,invoice.nif)+tag("NumSerieFactura"+suffix,invoice.number)+
    tag("FechaExpedicionFactura"+suffix,invoice.date);
}

export type Producer = {name:string;nif:string;installation:string;systemId:string;version:string};
function system(info?:Producer) {
  return block("SistemaInformatico",tag("NombreRazon",info?.name ?? "PRODUCTOR DE PRUEBA")+
  tag("NIF",info?.nif ?? "PRUEBA000")+tag("NombreSistemaInformatico","Freelio")+
  tag("IdSistemaInformatico",info?.systemId ?? "00")+tag("Version",info?.version ?? "PRUEBA")+tag("NumeroInstalacion",info?.installation ?? "LOCAL")+
  tag("TipoUsoPosibleSoloVerifactu","S")+tag("TipoUsoPosibleMultiOT","N")+tag("IndicadorMultiplesOT","N"));
}

export async function trialXml(chain:TrialRecord[], preceding?:TrialRecord,producer?:Producer) {
  if (!chain.length) throw Error("Genera al menos un registro.");
  const first = chain[0].invoice;
  const rows:string[] = [];
  for (const [index,r] of chain.entries()) {
    const f = r.invoice, prev = index ? chain[index-1] : preceding, alta = r.kind === "alta";
    const hash = await fiscalHash({...f,time:r.time,previous:r.previous,amounts:alta ? f.amounts : undefined});
    if (r.previous !== (prev?.hash ?? "") || hash !== r.hash || first.nif !== f.nif)
      throw Error("La cadena de pruebas no es válida.");
    const correction = f.correction ? tag("TipoRectificativa","I")+
      block("FacturasRectificadas",block("IDFacturaRectificada",identity({...f,...f.correction})))+
      tag("FechaOperacion",f.correction.date) : "";
    const detail = alta ? tag("NombreRazonEmisor",f.issuer)+tag("TipoFactura",f.correction ? "R4" : "F1")+correction+
      tag("DescripcionOperacion",f.description)+block("Destinatarios",block("IDDestinatario",
        tag("NombreRazon",f.recipient)+tag("NIF",f.recipientId)))+
      block("Desglose",block("DetalleDesglose",tag("Impuesto","01")+tag("ClaveRegimen","01")+
        tag("CalificacionOperacion","S1")+tag("TipoImpositivo",f.rate)+
        tag("BaseImponibleOimporteNoSujeto",f.base)+tag("CuotaRepercutida",f.amounts.vat)))+
      tag("CuotaTotal",f.amounts.vat)+tag("ImporteTotal",f.amounts.total) : "";
    const link = prev ? block("RegistroAnterior",identity(prev.invoice)+tag("Huella",prev.hash)) : tag("PrimerRegistro","S");
    rows.push("<s:RegistroFactura>"+block(alta ? "RegistroAlta" : "RegistroAnulacion",
      tag("IDVersion","1.0")+block("IDFactura",identity(f,alta ? "" : "Anulada"))+detail+
      block("Encadenamiento",link)+system(producer)+tag("FechaHoraHusoGenRegistro",r.time)+
      tag("TipoHuella","01")+tag("Huella",r.hash))+"</s:RegistroFactura>");
  }
  const ns = "https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws/";
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- SIMULACIÓN LOCAL. SIN VALIDEZ FISCAL. -->\n'+
    '<s:RegFactuSistemaFacturacion xmlns:s="'+ns+'SuministroLR.xsd" xmlns:i="'+ns+'SuministroInformacion.xsd">'+
    "<s:Cabecera>"+block("ObligadoEmision",tag("NombreRazon",first.issuer)+tag("NIF",first.nif))+
    "</s:Cabecera>\n"+rows.join("\n")+"\n</s:RegFactuSistemaFacturacion>";
}
