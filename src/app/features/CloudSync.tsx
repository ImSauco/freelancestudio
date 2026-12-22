import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { useWorkspace } from "../workspace/useWorkspace";
import type { Session } from "../services/account";
import { exchange, resolveSync, snapshot, type Base, type Remote } from "../services/sync";
import { usePlatform } from "../platform";
import { access } from "../plans";

type Workspace = ReturnType<typeof useWorkspace>;
type Choice = "local" | "remote";
const labels = {
  off:"Sincronización desactivada", checking:"Sincronizando…", pending:"Cambios locales pendientes",
  synced:"Espacio sincronizado con la cuenta", network:"Sin conexión con el servidor. Se volverá a intentar.",
  conflict:"Hay dos versiones. Elige una en Ajustes.", size:"La copia supera el límite de 5 MB.",
  invalid:"Copia incompatible. Actualiza Freelio antes de continuar.",
  expired:"No se pudo verificar el acceso. Renueva la sesión o actualiza el plan.",
  unsaved:"Guarda los cambios locales antes de sincronizar.",
};
type Status = keyof typeof labels;
const Cloud = createContext<ReturnType<typeof useCloud> | null>(null);

function useCloud(workspace:Workspace, session:Session | null) {
  const {current,commit,data,unsaved} = workspace;
  const [enabled,setEnabled] = useState(false);
  const [status,setStatus] = useState<Status>("off");
  const [conflict,setConflict] = useState<Remote>();
  const [revision,setRevision] = useState(0);
  const base = useRef<Base | null>(null);
  const request = useRef<AbortController | null>(null);
  const drive = data?.preferences.syncMode === "google";

  function stop() {
    request.current?.abort();
    request.current = null;
    base.current = null;
    setConflict(undefined);
    setRevision(0);
    setEnabled(false);
    setStatus("off");
  }

  async function check(choice?:Choice) {
    if (!session || !enabled || request.current || !current.current || unsaved || drive || !access.sync) return;
    if (conflict && !choice) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("checking");
    const start = base.current;
    try {
      const before = snapshot(current.current);
      const expected = choice && conflict ? conflict : start;
      const send = choice === "local" || (!choice && start && start.snapshot !== before) ? before : null;
      const reply = await exchange(session,expected?.revision ?? 0,send,controller.signal);
      if (controller.signal.aborted || !access.sync || session.expires <= Date.now() ||
          !current.current || current.current.preferences.syncMode === "google") return;
      const local = snapshot(current.current);
      const result = resolveSync(expected,send,local,reply);
      let next:Base;
      if (choice === "remote" && conflict && result.kind === "same" && reply.revision === conflict.revision) {
        if (local !== before) {
          setStatus("conflict");
          return;
        }
        next = conflict;
        await commit(JSON.parse(next.snapshot));
      } else if (result.kind === "conflict" || result.kind === "pull") {
        if (result.kind === "conflict" || choice || document.querySelector(".modal-back, input:focus, textarea:focus, [contenteditable=true]:focus")) {
          setConflict(result.remote);
          setStatus("conflict");
          return;
        }
        next = result.remote;
        await commit(JSON.parse(next.snapshot));
      } else {
        next = result.base;
      }
      if (controller.signal.aborted || !current.current) return;
      base.current = next;
      setRevision(next.revision);
      setConflict(undefined);
      const dirty = snapshot(current.current) !== next.snapshot;
      setStatus(dirty ? "pending" : "synced");
      if (dirty) window.setTimeout(() => {
        if (!controller.signal.aborted && base.current === next) trigger.current();
      }, 1200);
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = error instanceof Error ? error.message : "";
      setStatus(code === "size" || code === "expired" ? code :
        code === "invalid" || code === "UNSUPPORTED_VERSION" || error instanceof SyntaxError ? "invalid" : "network");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const trigger = useRef(() => {});
  trigger.current = () => void check();
  useEffect(() => {
    if (drive) stop();
  },[drive]);
  useEffect(() => {
    if (!enabled) return;
    const run = () => trigger.current();
    run();
    const interval = setInterval(run,15000);
    window.addEventListener("online",run);
    window.addEventListener("focus",run);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online",run);
      window.removeEventListener("focus",run);
      request.current?.abort();
      request.current = null;
      base.current = null;
    };
  },[enabled]);
  useEffect(() => {
    if (!enabled || !data || conflict || unsaved || !base.current || snapshot(data) === base.current.snapshot) return;
    setStatus("pending");
    const timer = setTimeout(() => trigger.current(),1400);
    return () => clearTimeout(timer);
  },[enabled,data,conflict,unsaved]);
  return {enabled,status:enabled && unsaved ? "unsaved" as const : status,revision,conflict,drive,
    start:() => setEnabled(true), stop, check, data, unsaved, email:session?.email};
}

export function CloudProvider({workspace,session,children}: {workspace:Workspace; session:Session | null; children:ReactNode}) {
  const available = !!session && access.sync;
  const cloud = useCloud(workspace,session);
  useEffect(() => { cloud.stop(); },[session,available]);
  return <Cloud.Provider value={available ? cloud : null}>{children}</Cloud.Provider>;
}

export function useActiveCloud() {
  const cloud = useContext(Cloud);
  return cloud?.enabled ? cloud : null;
}

export function CloudIndicator() {
  const cloud = useContext(Cloud);
  return cloud?.enabled ? <span className="save-state" role="status">{labels[cloud.status]}</span> : null;
}

export function CloudPanel() {
  const cloud = useContext(Cloud);
  const platform = usePlatform();
  if (!cloud?.data) return null;
  const {data,enabled,conflict,status,drive,unsaved} = cloud;
  const remote = conflict && JSON.parse(conflict.snapshot);
  function choose(choice:Choice) {
    const target = choice === "local" ? "la copia de la cuenta" : "los datos de este dispositivo";
    if (confirm("Se reemplazará " + target + ". Descarga antes ambas copias si quieres conservarlas. ¿Continuar?"))
      void cloud?.check(choice);
  }
  return <section className="panel plan-summary">
    <h3>Sincronización entre dispositivos</h3>
    <small>Una copia por cuenta · {cloud.email} · Hasta 5 MB</small>
    {drive ? <p>Desconecta Drive antes de sincronizar con tu cuenta de Freelio.</p> :
      !enabled ? <>
        <p>Al activar esta opción compartirás todo el espacio, incluidos los datos de clientes y facturas, con tus dispositivos conectados a esta cuenta. Se desactiva al cerrar sesión.</p>
        <button className="settings-backup" disabled={unsaved} onClick={cloud.start}>Activar sincronización</button>
      </> : <>
        <small role="status">{labels[status]} {cloud.revision > 0 && " · Revisión " + cloud.revision}</small>
        {conflict && remote ? <>
          <p>Las copias son distintas. La sincronización está en pausa. Elige qué versión conservar.</p>
          <small>Este dispositivo · {data.profile.business} · {data.clients.length} clientes · {data.projects.length} proyectos</small>
          <button className="settings-backup" onClick={() => platform.download("freelio-local.json",snapshot(data),"application/json")}>Descargar copia local</button>
          <small>Cuenta · {remote.profile.business} · {remote.clients.length} clientes · {remote.projects.length} proyectos · {new Date(conflict.changedAt).toLocaleString("es-ES")}</small>
          <button className="settings-backup" onClick={() => platform.download("freelio-cuenta.json",conflict.snapshot,"application/json")}>Descargar copia de la cuenta</button>
          <button className="settings-backup" disabled={unsaved || status === "checking"} onClick={() => choose("remote")}>Usar la copia de la cuenta</button>
          <button className="settings-backup" disabled={unsaved || status === "checking"} onClick={() => choose("local")}>Conservar este dispositivo</button>
        </> : <button className="settings-backup" disabled={unsaved || status === "checking"} onClick={() => void cloud.check()}>Sincronizar ahora</button>}
        <button className="settings-backup" onClick={cloud.stop}>Detener sincronización</button>
      </>}
  </section>;
}
