import {describe,expect,it} from "vitest";
import {effectiveRate,invoiceTotal,percentage} from "./domain";

describe("cálculos de negocio",()=>{
  it("calcula IVA e IRPF con redondeo monetario",()=>expect(invoiceTotal(1000,21,15)).toBe(1060));
  it("evita dividir entre cero al calcular tarifa efectiva",()=>expect(effectiveRate(900,0)).toBe(0));
  it("calcula la tarifa efectiva por hora",()=>expect(effectiveRate(900,10*3600)).toBe(90));
  it("limita porcentajes al rango visual",()=>expect(percentage(12,10)).toBe(100));
});
