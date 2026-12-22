import {describe,it,expect} from "vitest";
import {daysFor,entriesFor,monthShift,shift} from "./calendar";
import {normalizeData,serializeBackup,starterData} from "./dataModel";
import type {Appointment,MoneyItem} from "./types";
const data=starterData({name:"Ana",business:"Estudio",activity:"Web",hourlyRate:50,monthlyGoal:2000});
const event:Appointment={id:"e",kind:"tax",title:"Revisión",date:"2026-12-20",time:"13:00"};
const invoice:MoneyItem={type:"invoice",id:"a",amount:450,paidAmount:120,paid:false,date:"2026-11-20",dueDate:"2026-12-20",concept:"Diseño",status:"partial"};
describe("Agenda",()=>{
 it("empieza el lunes y acaba el domingo al cruzar el año",()=>{
  const days=daysFor("2027-01-01",true);
  expect(days).toHaveLength(7);
  expect(days[0]).toBe("2026-12-28");
  expect(days[6]).toBe("2027-01-03");
 });
 it("ajusta el día al último de febrero",()=>{
  expect(monthShift("2024-01-31",1)).toBe("2024-02-29");
  expect(monthShift("2025-03-31",-1)).toBe("2025-02-28");
  expect(monthShift("2026-12-31",1)).toBe("2027-01-31");
 });
 it("dibuja semanas completas y respeta los cambios de hora",()=>{
  expect(daysFor("2026-03-01",false)).toHaveLength(42);
  expect(shift("2026-03-29",1)).toBe("2026-03-30");
  expect(shift("2026-10-25",1)).toBe("2026-10-26");
 });
 it("muestra solo saldos pendientes de facturas emitidas",()=>{
  const entries=entriesFor({...data,money:[invoice,{...invoice,status:"draft"},{...invoice,status:"cancelled"},{...invoice,status:"paid"},{...invoice,paidAmount:450},{...invoice,type:"expense"}]});
  expect(entries).toHaveLength(1);
  expect(entries[0].detail).toContain("330");
 });
 it("admite copias antiguas y conserva los eventos válidos",()=>{
  expect(normalizeData({profile:data.profile,version:8}).appointments).toEqual([]);
  const backup=serializeBackup({...data,appointments:[event,{...event,date:"2026-02-31"}]});
  expect(normalizeData(JSON.parse(backup)).appointments).toEqual([event]);
 });
 it("ordena las citas y retira tareas completadas",()=>{
  const entries=entriesFor({...data,appointments:[event,{...event,id:"b",time:"09:00"}],tasks:data.tasks.map(t=>({...t,dueDate:event.date,done:true}))});
  expect(entries.map(e=>e.id)).toEqual(["b","e"]);
 });
});
