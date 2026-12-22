import qr from "qrcode-generator";
import type { TrialRecord } from "./verifactu";
import { invoiceHtml } from "./invoiceHtml";
import type { MoneyItem } from "../types";

export function qrTestUrl(f:TrialRecord["invoice"]) {
  const values = {nif:f.nif,numserie:f.number,fecha:f.date,importe:f.amounts.total};
  return "https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?" + new URLSearchParams(values);
}

export function printTrial(record:TrialRecord & {document:MoneyItem}) {
  const code = qr(0,"M");
  code.addData(qrTestUrl(record.invoice),"Byte");
  code.make();
  const head = '<section style="text-align:center;break-inside:avoid;padding:6mm">' +
    '<strong>PRUEBA · SIN VALIDEZ FISCAL</strong><br>QR de prueba · AEAT<br>' +
    '<img width="160" style="width:40mm;height:40mm" alt="QR de preproducción" src="'+code.createDataURL(5,20)+'">' +
    '</section>';
  const f = record.invoice;
  return invoiceHtml(record.document,{name:f.issuer,business:f.issuer,activity:"",hourlyRate:0,monthlyGoal:0})
    .replace("<body>","<body>"+head);
}
