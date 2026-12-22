import {describe,it,expect} from "vitest";
import {starterData} from "./dataModel";
import {changeClock,clockSnapshot,recordSession,removeSession,toggleWorkday} from "./timeTracking";

const base=starterData({name:"Ana",business:"Estudio",activity:"Diseño",hourlyRate:50,monthlyGoal:3000});
const initial={...base,bags:["a","b"].map(id=>({id,name:id,client:"Estudio",color:"#000",total:3600,used:60,running:false}))};
const now=Date.parse("2026-02-01T10:00:00Z");
describe("Control de tiempo",()=>{
 it("calcula el intervalo al recargar sin duplicar segundos ya guardados",()=>{
  const started=changeClock(initial,"a","start",now);
  const saved=clockSnapshot(started,now+3000);
  expect(clockSnapshot(saved,now+7000).bags[0].used).toBe(67);
 });
 it("guarda al cambiar de bolsa y solo deja una en marcha",()=>{
  const started=changeClock(initial,"a","start",now);
  const next=changeClock(started,"b","start",now+7000);
  expect(next.sessions[0].seconds).toBe(7);
  expect(next.bags.map(b=>b.running)).toEqual([false,true]);
 });
 it("limita el registro al saldo y no permite reiniciar una bolsa agotada",()=>{
  const started=changeClock(initial,"a","start",now);
  const ended=changeClock(started,"a","stop",now+7200000);
  expect(ended.sessions[0].seconds).toBe(3540);
  expect(changeClock(ended,"a","start",now+7300000).bags[0].running).toBe(false);
 });
 it("no vuelve a sumar el intervalo al finalizar una pausa",()=>{
  const started=changeClock(initial,"a","start",now);
  const paused=changeClock(started,"a","pause",now+2000);
  expect(changeClock(paused,"a","stop",now+9000).sessions).toHaveLength(1);
  const resumed=changeClock(paused,"a","start",now+10000);
  expect(changeClock(resumed,"a","stop",now+13000).bags[0].used).toBe(65);
 });
 it("rechaza excesos y devuelve el tiempo al eliminar una sesión manual",()=>{
  const entry={id:"x",date:new Date(now).toISOString(),bagId:"a",seconds:900,note:"Manual"};
  expect(recordSession(initial,{...entry,seconds:3600})).toBe(initial);
  const result=recordSession(initial,entry);
  expect(result.bags[0].used).toBe(960);
  expect(removeSession(result,"x").bags[0].used).toBe(60);
 });
 it("mide la jornada independientemente del contador de cliente",()=>{
  const work=toggleWorkday(initial,now);
  const session=changeClock(work,"a","start",now+10000);
  const paused=changeClock(session,"a","pause",now+15000);
  expect(paused.sessions[0].seconds).toBe(5);
  expect(toggleWorkday(paused,now+18000).workday.elapsed).toBe(18);
 });
});
