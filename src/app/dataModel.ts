import {DATA_VERSION,migrateSnapshot} from "./storage/migrations";
import {validAppointment} from "./calendar";
import {normalizeKind} from "./directory";
import type { AppData, Preferences, Profile } from "./types";

export {DATA_VERSION};
export const STORAGE_KEY = "tempo-data";
export const COLORS = ["#ff6b55", "#8b7cff", "#39d6a4", "#f4c95d", "#57b8ff", "#ef71b8"];

export const createId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function starterData(profile: Profile): AppData {
  return {
    version: DATA_VERSION,
    profile,
    appointments: [], bags: [],
    money: [], clients: [], products: [], stockMovements: [], invoiceAudit: [], sessions: [], projects: [], workdayRecords: [],
    tasks: [
      { id:createId(), title:"Completar mis datos fiscales", done:false, priority:"alta" },
      { id:createId(), title:"Crear mi primera factura", done:false, priority:"media" },
    ],
    preferences: { currency:"EUR", workdayHours:6, syncMode:"local" },
    workday: { running:false, elapsed:0, targetSeconds:6*3600, warningSent:false },
  };
}

export function normalizeData(raw: unknown): AppData {
  const source = migrateSnapshot(raw) as Record<string, any>;
  if (!source.profile?.name) throw new Error("invalid");
  const legacyPreferences = source.preferences || {};
  const preferences = { currency:legacyPreferences.currency||"EUR", workdayHours:Number(legacyPreferences.workdayHours)||6, syncMode:legacyPreferences.syncMode||"local", driveFileId:legacyPreferences.driveFileId, driveModifiedTime:legacyPreferences.driveModifiedTime, invoiceCounters:legacyPreferences.invoiceCounters, invoicePrimary:legacyPreferences.invoicePrimary, invoiceAccent:legacyPreferences.invoiceAccent } as Preferences;
  if ((preferences.syncMode as string) === "ready") preferences.syncMode = "local";
  const clients = Array.isArray(source.clients)?source.clients:[];
  const bags = Array.isArray(source.bags)?source.bags.map((bag:any)=>({...bag,clientId:bag.clientId||clients.find((client:any)=>client.name===bag.client)?.id})):[];
  return {
    version: DATA_VERSION,
    profile: { name:String(source.profile.name), business:String(source.profile.business||"Mi negocio"), activity:String(source.profile.activity||"Autónomo"), hourlyRate:Number(source.profile.hourlyRate)||1, monthlyGoal:Number(source.profile.monthlyGoal)||1, avatar:source.profile.avatar, logo:source.profile.logo, taxId:source.profile.taxId, address:source.profile.address, city:source.profile.city, phone:source.profile.phone },
    appointments:Array.isArray(source.appointments)?source.appointments.filter(validAppointment):[],
    bags, money:Array.isArray(source.money)?source.money:[], clients,
    products:Array.isArray(source.products)?source.products.map((p:any)=>({ kind:normalizeKind(p.kind),id:String(p.id||createId()), reference:String(p.reference||""), name:String(p.name||p.description||"Producto").split(/\r?\n/)[0], activity:String(p.activity||""), description:String(p.description||p.name||"Producto"), price:Math.max(0,Number(p.price)||0), irpf:Math.max(0,Number(p.irpf)||0), unlimited:!!p.unlimited, stock:Math.max(0,Math.floor(Number(p.stock)||0)) })):[],
    stockMovements:Array.isArray(source.stockMovements)?source.stockMovements:[], invoiceAudit:Array.isArray(source.invoiceAudit)?source.invoiceAudit:[], tasks:Array.isArray(source.tasks)?source.tasks:[], sessions:Array.isArray(source.sessions)?source.sessions:[], projects:Array.isArray(source.projects)?source.projects:[], preferences,
    workday:source.workday&&typeof source.workday==="object"?{ running:!!source.workday.running, elapsed:Number(source.workday.elapsed)||0, targetSeconds:Number(source.workday.targetSeconds)||preferences.workdayHours*3600, startedAt:source.workday.startedAt, startedElapsed:Number(source.workday.startedElapsed)||0, warningSent:!!source.workday.warningSent }:{ running:false, elapsed:0, targetSeconds:preferences.workdayHours*3600, warningSent:false },
    workdayRecords:Array.isArray(source.workdayRecords)?source.workdayRecords:[],
  };
}

export function serializeBackup(data: AppData, exportedAt = new Date().toISOString()) {
  return JSON.stringify({ ...data, version:DATA_VERSION, exportedAt }, null, 2);
}
