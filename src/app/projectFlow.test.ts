import {describe,it,expect} from "vitest";
import {starterData} from "./dataModel";
import {moveTask,projectLinks,saveProject,taskStage} from "./projectFlow";
import type {Project,Task,MoneyItem} from "./types";
const project:Project={id:"p",client:"Ana",name:"Web",deadline:"",price:450,estimatedHours:8,status:"active",quoteStatus:"accepted"};
const task:Task={id:"t",title:"Diseño",priority:"alta",projectId:"p",done:false};
const invoice:MoneyItem={id:"i",type:"invoice",concept:"Web",date:"2026-01-01",amount:450,paid:false,projectId:"p"};
const bag={id:"b",name:"Web",client:"Ana",total:3600,used:900,running:false,color:"#fff"};
const data={...starterData({name:"Ana",business:"Estudio",activity:"Web",hourlyRate:50,monthlyGoal:2000}),projects:[project],tasks:[task],bags:[bag]};
describe("Flujo de proyectos",()=>{
 it("mantiene las tareas antiguas y su estado de finalización",()=>{
  expect(taskStage(task)).toBe("todo");
  const started=moveTask(task,"doing");
  expect(taskStage(started)).toBe("doing");
  expect(started.done).toBe(false);
  const completed=moveTask(started,"done");
  expect(projectLinks({...data,tasks:[completed]},project).completed).toBe(1);
  expect(taskStage(moveTask(completed,"todo"))).toBe("todo");
 });
 it("conserva una bolsa anterior al cambiar el nombre del proyecto",()=>{
  const edited={...project,name:"Web nueva"};
  const result=saveProject(data,edited);
  expect(result.bags[0].projectId).toBe("p");
  expect(projectLinks(result,edited).used).toBe(900);
 });
 it("evita sumar horas de otros clientes o coincidencias ambiguas",()=>{
  expect(projectLinks({...data,bags:[{...bag,client:"Juan"}]},project).used).toBe(0);
  expect(projectLinks({...data,projects:[project,{...project,id:"q"}]},project).used).toBe(0);
 });
 it("permite volver a facturar después de una anulación",()=>{
  expect(projectLinks({...data,money:[invoice]},project).invoice).toBe(invoice);
  expect(projectLinks({...data,money:[{...invoice,status:"cancelled"}]},project).invoice).toBeUndefined();
 });
});
