import {describe,it,expect} from "vitest";
import {normalizeData,starterData} from "./dataModel";
import {clientDetails,updateClient,kindOf,matchText} from "./directory";
import type {Client,MoneyItem,Product} from "./types";
const client:Client={id:"c",name:"María",email:"",color:"#fff"};
const invoice:MoneyItem={id:"i",client:"María",type:"invoice",concept:"Diseño",date:"2026-01-01",amount:140,paid:false,paidAmount:20,status:"partial"};
const product:Product={id:"p",reference:"ABC",name:"Web",description:"Web",activity:"Diseño",price:50,stock:0,irpf:0,unlimited:true};
const data=starterData({name:"Ana",business:"Estudio",activity:"Diseño",hourlyRate:50,monthlyGoal:3000});
describe("Cartera y catálogo",()=>{
 it("mantiene la identidad fiscal anterior al cambiar el nombre",()=>{
  const renamed={...client,name:"Estudio"};
  const result=updateClient({...data,clients:[client],money:[invoice]},renamed);
  expect(result.money[0].client).toBe("María");
  expect(clientDetails(result,renamed).pending).toBe(120);
  expect(clientDetails(result,client).invoices.length).toBe(1);
  expect(clientDetails(result,{...client,id:"another"}).invoices).toHaveLength(0);
 });
 it("excluye borradores, anulaciones y gastos de los saldos",()=>{
  const details=clientDetails({...data,money:[invoice,{...invoice,status:"draft"},{...invoice,status:"cancelled"},{...invoice,type:"expense"}]},client);
  expect(details.billed).toBe(140);
  expect(details.pending).toBe(120);
 });
 it("conserva tipos al recargar sin clasificar servicios antiguos como físicos",()=>{
  const result=normalizeData({...data,products:[product,{...product,kind:"hourly"},{...product,unlimited:false}]});
  expect(result.products.map(kindOf)).toEqual(["legacy","hourly","physical"]);
 });
 it("busca sin depender de acentos ni mayúsculas",()=>expect(matchText("María","maria")).toBe(true));
});
