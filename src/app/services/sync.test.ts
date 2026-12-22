import { expect, it } from "vitest";
import { starterData } from "../dataModel";
import { readRemote, resolveSync, snapshot } from "./sync";

const data = starterData({name:"Ana",business:"Estudio",activity:"Arte",hourlyRate:20,monthlyGoal:2000});
const initial = snapshot(data);
const edit = (name:string) => snapshot({...data,profile:{...data.profile,name}});
const a = edit("A"), b = edit("B");
const base = {revision:1,snapshot:initial};
const remote = (text:string | null, revision=2,applied=false) => ({
  snapshot:text,revision,applied,changedAt:"2026-12-22T11:00:00Z",
});

it("excluye las conexiones de Drive y conserva los datos del espacio",() => {
  const clean = snapshot({...data,preferences:{...data.preferences,syncMode:"google",driveFileId:"private",driveModifiedTime:"time"}});
  expect(clean).toBe(initial);
  expect(readRemote(clean)).toBe(clean);
});

it("no sube ni reemplaza automáticamente dos espacios distintos al conectar",() => {
  expect(resolveSync(null,null,a,remote(b)).kind).toBe("conflict");
  expect(resolveSync(null,null,a,remote(a)).kind).toBe("same");
  expect(resolveSync(null,null,a,remote(null,0))).toMatchObject({base:{revision:0}});
});

it("solo descarga automáticamente si no hay ediciones locales pendientes",() => {
  expect(resolveSync(base,null,initial,remote(a)).kind).toBe("pull");
  expect(resolveSync(base,null,b,remote(a)).kind).toBe("conflict");
  expect(resolveSync(base,b,b,remote(a)).kind).toBe("conflict");
});

it("preserva la edición posterior al envío y recupera una confirmación perdida",() => {
  expect(resolveSync(base,a,b,remote(null,2,true))).toEqual({kind:"saved",base:{revision:2,snapshot:a}});
  expect(resolveSync(base,a,a,remote(a)).kind).toBe("same");
});

it("una creación simultánea no sobrescribe la otra",() => {
  const empty = {revision:0,snapshot:""};
  expect(resolveSync(empty,a,a,remote(b,1)).kind).toBe("conflict");
});

it("rechaza datos incompatibles, respuestas parciales y revisiones anteriores",() => {
  expect(() => resolveSync(base,null,initial,remote(null,0))).toThrow();
  expect(() => resolveSync(base,null,initial,remote(null,2))).toThrow();
  expect(() => readRemote(JSON.stringify({...data,version:999}))).toThrow("UNSUPPORTED_VERSION");
  expect(() => readRemote(JSON.stringify({...data,clients:null}))).toThrow();
});
