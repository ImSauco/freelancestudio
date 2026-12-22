import {describe,expect,it} from "vitest";
import {starterData} from "./dataModel";
import {bounds,report,reportCsv} from "./reportData";
import type {MoneyItem} from "./types";
const data=starterData({name:"Ana",business:"Estudio",activity:"Diseño",hourlyRate:50,monthlyGoal:3000});
const date="2026-03-31";
const bill:MoneyItem={id:"i",date,client:"Antiguo",clientId:"c",type:"invoice",concept:"Diseño",paid:false,status:"partial",amount:600,paidAmount:250};
const cost:MoneyItem={id:"e",date,type:"expense",concept:"Viaje",category:"Transporte",amount:150,paid:true};
const bag={id:"b",clientId:"c",client:"Nuevo",name:"Diseño",color:"#fff",total:72000,used:18000,running:false};
const sample={...data,money:[bill,cost],clients:[{id:"c",name:"Nuevo",color:"#fff",email:""}],bags:[bag],sessions:[{id:"s",date,bagId:"b",seconds:14400,note:"Trabajo"}]};
describe("Informes",()=>{
 it("calcula los límites del trimestre y del mes bisiesto",()=>{
  expect(bounds(date,"quarter")).toEqual({start:"2026-01-01",end:date});
  expect(bounds("2024-02-10","month").end).toBe("2024-02-29");
  expect(bounds("2026-12-10","year").end).toBe("2026-12-31");
 });
 it("excluye borradores, anulaciones y fechas ajenas al periodo",()=>{
  const r=report({...sample,money:[bill,cost,{...bill,status:"draft"},{...bill,status:"cancelled"},{...bill,date:"2026-04-01"}]},date,"quarter","EUR");
  expect(r).toMatchObject({billed:600,collected:250,pending:350,expenses:150,balance:450,margin:75,rate:150});
  expect(r.points).toHaveLength(3);
  expect(r.spending).toEqual([{name:"Transporte",value:150}]);
 });
 it("agrupa por identidad de cliente aun cuando cambie el nombre",()=>{
  const r=report(sample,date,"month","EUR");
  expect(r.clients).toEqual([expect.objectContaining({name:"Nuevo",billed:600,seconds:14400})]);
  expect(r.points[4]).toMatchObject({label:"29–31",billed:600});
 });
 it("separa divisas sin inferir un tipo de cambio",()=>{
  const r=report({...sample,money:[bill,{...bill,currency:"USD",amount:300}]},date,"year","USD");
  expect(r.billed).toBe(300);
  expect(r.rate).toBeNull();
 });
 it("incluye en el histórico solo el tiempo antiguo sin registrar, sin duplicar sesiones",()=>{
  const r=report(sample,date,"all","EUR");
  expect(r.undated).toBe(3600);
  expect(r.seconds).toBe(18000);
  expect(report({...sample,bags:[{...bag,running:true,startedUsed:14400}]},date,"all","EUR").seconds).toBe(14400);
 });
 it("no presenta ratios sin denominador",()=>{
  const r=report(data,date,"year","EUR");
  expect(r.margin).toBeNull();expect(r.rate).toBeNull();
 });
 it("exporta importes decimales y protege texto que empieza como fórmula",()=>{
  const csv=reportCsv(report({...sample,money:[bill,{...cost,category:"=2+2"}]},date,"month","EUR"));
  expect(csv).toContain('600,00;250,00;350,00;150,00;450,00;4,00');
  expect(csv).toContain("'=2+2");
 });
});
