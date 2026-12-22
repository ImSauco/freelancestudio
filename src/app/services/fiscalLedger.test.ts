import { it,expect } from "vitest";
import { openLedger,validate } from "../../../electron/fiscal";
import { qrTestUrl, printTrial } from "./fiscalPrint";
import { parseReceipt } from "../../../electron/preproduction";
import { resolve,join } from "node:path";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import type { MoneyItem } from "../types";
const folder = resolve("electron/schemas");
const draft:MoneyItem = {
  status:"draft",id:"a",type:"invoice",issuerTaxId:"89890001K",issuerName:"Ana & Luis",
  client:"Cliente",clientTaxId:"12345678Z",concept:"Servicio",paid:false,
  number:"F1",date:"2026-03-15",tax:21,currency:"EUR",amount:121,
  lines:[{id:"1",description:"Servicio",quantity:1,unitPrice:100}],
};
const nif = draft.issuerTaxId!;
it("valida las altas, rectificaciones y anulaciones contra los esquemas locales",async () => {
  const ledger = openLedger(":memory:",folder,()=>new Date(2026,1,1));
  try {
    const [a] = await ledger.append("issue",draft);
    expect(a.entry.invoice.number).toBe("PR-F-2026-00001");
    expect(qrTestUrl({...a.entry.invoice,number:"A&B"})).toBe("https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=89890001K&numserie=A%26B&fecha=01-02-2026&importe=121.00");
    const html = printTrial(a.entry);
    expect(html).toContain("SIN VALIDEZ FISCAL");
    expect(html).toContain("data:image/gif;base64,");
    const receipt = '<RespuestaRegFactuSistemaFacturacion><TiempoEsperaEnvio>60</TiempoEsperaEnvio>'+
      '<RespuestaLinea><IDFactura><IDEmisorFactura>89890001K</IDEmisorFactura>'+
      '<NumSerieFactura>PR-F-2026-00001</NumSerieFactura><FechaExpedicionFactura>01-02-2026</FechaExpedicionFactura>'+
      '</IDFactura><Operacion><TipoOperacion>Alta</TipoOperacion></Operacion><EstadoRegistro>Correcto</EstadoRegistro>'+
      '</RespuestaLinea></RespuestaRegFactuSistemaFacturacion>';
    expect(()=>parseReceipt(receipt.replace("00001","00002"),a.entry)).toThrow();
    expect(()=>parseReceipt(receipt.replace("Alta","Anulacion"),a.entry)).toThrow();
    await ledger.dispatch(nif,async()=>null);
    expect(ledger.list(nif)[0].history).toHaveLength(0);
    await ledger.dispatch(nif,async()=>parseReceipt(receipt,a.entry));
    expect(ledger.list(nif)[0].history[0].receipt).toBe(receipt);
    await expect(ledger.dispatch(nif,async()=>null)).rejects.toThrow("intervalo");
    await expect(ledger.append("issue",draft)).rejects.toThrow();
    await expect(validate(a.xml.replace("<i:IDVersion>1.0</i:IDVersion>",""),folder)).rejects.toThrow();
    const [,r] = await ledger.append("correct",draft,a.entry.hash);
    expect(r.entry.document.amount).toBe(-121);
    expect(r.xml).toContain("<i:TipoFactura>R4");
    expect(r.entry.previous).toBe(a.entry.hash);
    await expect(ledger.append("correct",draft,a.entry.hash)).rejects.toThrow();
    const rows = await ledger.append("cancel",draft,r.entry.hash);
    expect(rows[2].entry.previous).toBe(r.entry.hash);
    expect(rows[2].xml).toContain("RegistroAnulacion");
    expect((await ledger.append("issue",{...draft,id:"b"}))[3].entry.invoice.number).toBe("PR-F-2026-00002");
  } finally {ledger.close();}
});
it("dos conexiones no pueden registrar dos altas con la misma posición",async () => {
  const dir = mkdtempSync(join(tmpdir(),"freelio-race-"));
  const file = join(dir,"db.sqlite");
  const first = openLedger(file,folder), second = openLedger(file,folder);
  try {
    const results = await Promise.allSettled([first.append("issue",draft),second.append("issue",{...draft,id:"b"})]);
    expect(results.filter(result=>result.status==="fulfilled")).toHaveLength(1);
    expect(second.list(nif)).toHaveLength(1);
    const rows = await second.append("issue",{...draft,id:"c"});
    expect(rows[1].entry.invoice.number).toMatch(/00002$/);
    expect(rows[1].entry.previous).toBe(rows[0].entry.hash);
  } finally {first.close();second.close();rmSync(dir,{recursive:true,force:true});}
});

it("mantiene los reintentos tras el reinicio y rechaza cambios del historial",async () => {
  const dir = mkdtempSync(join(tmpdir(),"freelio-ledger-"));
  const file = join(dir,"db.sqlite");
  let time = Date.now();
  const open = () => openLedger(file,folder,()=>new Date(time));
  let ledger = open();
  try {
    await ledger.append("issue",draft);
    await ledger.dispatch(nif,async()=>{throw Error()});
    ledger.close();
    ledger = open();
    await ledger.dispatch(nif,async()=>({status:"accepted",detail:"early"}));
    expect(ledger.list(nif)[0].history).toHaveLength(1);
    time += 60001;
    await ledger.dispatch(nif,async soap=>({status:"accepted",detail:soap.slice(0,14)}));
    expect(ledger.list(nif)[0].history.map(r=>r.status)).toEqual(["accepted","retry"]);
    const db = new DatabaseSync(file);
    try {
      expect(()=>db.exec("DELETE FROM records")).toThrow();
      expect(()=>db.exec("UPDATE attempts SET status='x'")).toThrow();
    } finally {db.close();}
  } finally {ledger.close();rmSync(dir,{recursive:true,force:true});}
});
