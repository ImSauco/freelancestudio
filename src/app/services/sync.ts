import type { AppData } from "../types";
import { normalizeData } from "../dataModel";
import type { Session } from "./account";

export type Remote = {revision:number; snapshot:string; changedAt:string};
export type Base = {revision:number; snapshot:string};
type Reply = {revision:number; applied:boolean; snapshot:string | null; changedAt:string | null};

export function snapshot(data: AppData) {
  const clean = normalizeData(data);
  clean.preferences.syncMode = "local";
  delete clean.preferences.driveFileId;
  delete clean.preferences.driveModifiedTime;
  return JSON.stringify(clean);
}

export function readRemote(text:string) {
  const raw = JSON.parse(text);
  const data = normalizeData(raw);
  for (const [key,value] of Object.entries(data)) {
    if (Array.isArray(value) && (!Array.isArray(raw[key]) || raw[key].length !== value.length))
      throw Error("invalid");
  }
  if (!raw.preferences || !raw.workday || !raw.version) throw Error("invalid");
  return snapshot(data);
}

export async function exchange(session:Session, expected:number, incoming:string | null, signal:AbortSignal):Promise<Reply> {
  if (session.expires <= Date.now()) throw Error("expired");
  if (incoming && new Blob([incoming]).size > 5242880) throw Error("size");
  const response = await fetch(import.meta.env.VITE_SUPABASE_URL + "/rest/v1/rpc/sync_workspace", {
    method:"POST", credentials:"omit", redirect:"error", signal:AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    headers: {Authorization:"Bearer " + session.token, apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type":"application/json"},
    body:JSON.stringify({expected,incoming}),
  });
  if (!response.ok) throw Error([401,403].includes(response.status) ? "expired" : "network");
  return response.json();
}

// Compare against the last common revision, including edits made while the request was in flight.
export function resolveSync(base:Base | null, sent:string | null, local:string, reply:Reply) {
  const expected = base?.revision ?? 0;
  const {revision,applied,changedAt} = reply;
  if (!Number.isSafeInteger(revision) || revision < expected || typeof applied !== "boolean") throw Error("invalid");
  if (applied) {
    if (!sent || revision !== expected + 1) throw Error("invalid");
    return {kind:"saved", base:{revision,snapshot:sent}} as const;
  }
  if (revision === expected) {
    if (sent || reply.snapshot !== null) throw Error("invalid");
    return {kind:"same", base:base ?? {revision:0,snapshot:""}} as const;
  }
  if (!reply.snapshot || !changedAt || !Number.isFinite(Date.parse(changedAt))) throw Error("invalid");
  const remote = {revision,snapshot:readRemote(reply.snapshot),changedAt};
  if (remote.snapshot === local) return {kind:"same",base:remote} as const;
  if (base && base.snapshot === local && !sent) return {kind:"pull",remote} as const;
  return {kind:"conflict",remote} as const;
}
