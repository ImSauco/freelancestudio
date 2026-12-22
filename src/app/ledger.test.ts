import {describe,expect,it} from "vitest";
import {paid,left,state} from "./ledger";
import type {MoneyItem} from "./types";

const invoice:MoneyItem={id:"a",type:"invoice",concept:"Diseño",date:"2026-01-01",dueDate:"2026-01-31",amount:242,paid:false,status:"sent"};
describe("Panel de facturación",()=>{
 it("calcula el saldo parcial sin adelantar el vencimiento",()=>{
  const item={...invoice,paidAmount:25};
  expect(left(item)).toBe(217);
  expect(state(item,"2026-01-31")).toBe("partial");
  expect(state(item,"2026-02-01")).toBe("overdue");
 });
 it("mantiene los estados de borrador y anulación después del vencimiento",()=>{
  for(const status of ["draft","cancelled"] as const)expect(state({...invoice,status},"2026-02-01")).toBe(status);
 });
 it("admite registros cobrados anteriores a los pagos parciales",()=>{
  const item={...invoice,paid:true};
  expect(paid(item)).toBe(242);
  expect(state(item,"2026-02-01")).toBe("paid");
 });
 it("redondea el saldo a céntimos",()=>expect(left({...invoice,amount:0.3,paidAmount:0.1})).toBe(0.2));
 it("distingue un gasto pendiente de una factura vencida",()=>expect(state({...invoice,type:"expense"},"2026-02-01")).toBe("sent"));
});
