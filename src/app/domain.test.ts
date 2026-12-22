import {describe,expect,it} from "vitest";
import {effectiveRate,invoiceTotal,percentage} from "./domain";
import {applyStock,escapeHtml,insufficientProduct,invoiceSequence,nextInvoiceNumber,nextRecurringDate,parseCsv,parseSpanishNumber,sha256} from "./business";

describe("cálculos de negocio",()=>{
  it("calcula IVA e IRPF con redondeo monetario",()=>expect(invoiceTotal(1000,21,15)).toBe(1060));
  it("evita dividir entre cero al calcular tarifa efectiva",()=>expect(effectiveRate(900,0)).toBe(0));
  it("calcula la tarifa efectiva por hora",()=>expect(effectiveRate(900,10*3600)).toBe(90));
  it("limita porcentajes al rango visual",()=>expect(percentage(12,10)).toBe(100));
});

describe("facturación e inventario",()=>{
  it("continúa la secuencia aunque falten facturas anteriores",()=>expect(nextInvoiceNumber([{type:"invoice",number:"2026-009"}],2026,4)).toBe("2026-010"));
  it("respeta el contador persistente tras borrar la última factura",()=>expect(nextInvoiceNumber([],2026,12)).toBe("2026-013"));
  it("aplica y recupera un prefijo de serie seguro",()=>{expect(nextInvoiceNumber([],2026,2," fs/ ")).toBe("FS-2026-003");expect(invoiceSequence("FS-2026-003",2026)).toBe(3)});
  it("acumula líneas repetidas al comprobar stock",()=>expect(insufficientProduct([{id:"p",name:"Pack",stock:2,unlimited:false}],[{productId:"p",quantity:1},{productId:"p",quantity:2}])?.id).toBe("p"));
  it("descuenta y restaura stock sin modificar productos ilimitados",()=>{const products=[{id:"a",name:"A",stock:5,unlimited:false},{id:"b",name:"B",stock:0,unlimited:true}],lines=[{productId:"a",quantity:2},{productId:"b",quantity:9}];expect(applyStock(products,lines,-1).map(p=>p.stock)).toEqual([3,0]);expect(applyStock(applyStock(products,lines,-1),lines,1)[0].stock).toBe(5)});
  it("escapa contenido que se inserta en la factura",()=>expect(escapeHtml('<img onerror="alert(1)">')).toBe("&lt;img onerror=&quot;alert(1)&quot;&gt;"));
  it("lee CSV con descripciones multilínea y precios españoles",()=>{const rows=parseCsv('REF,DESCRIPCION,PRECIO\nA,"Línea 1\nLínea 2","1.290,00 €"');expect(rows[1][1]).toContain("Línea 2");expect(parseSpanishNumber(rows[1][2])).toBe(1290)});
  it("calcula la siguiente fecha recurrente",()=>expect(nextRecurringDate("2026-01-15","quarterly")).toBe("2026-04-15"));
  it("genera una huella SHA-256 estable",async()=>expect(await sha256("freelio")).toHaveLength(64));
});
