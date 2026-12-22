import type { WorkspaceRepository } from "../storage/repository";
import { useDrive } from "./useDrive";
import { useSyncExternalStore } from "react";
import { access, observePlan } from "../plans";
import { AccountProvider } from "../features/Account";
import { useWorkspace } from "./useWorkspace";
import { Shell } from "./Shell";
import { Onboarding } from "../features/Onboarding";
import { starterData, STORAGE_KEY } from "../dataModel";
import { browserPlatform } from "../platform/browser";
import { usePlatform } from "../platform";
import { useDocuments } from "../services/useDocuments";

export function WorkspaceRoot({ repository }: { repository: WorkspaceRepository }) {
  useSyncExternalStore(observePlan, () => access);
  const workspace = useWorkspace(repository);
  const platform = usePlatform();
  const { data, loadError, loading, clearing, unsaved, clear, commit } = workspace;
  const { drive, save, endSession, recover } = useDrive(workspace);
  const { downloadBackup } = useDocuments(data?.preferences.currency || "EUR");
  if (loading || clearing)
    return <main role="status">{clearing ? "Cerrando espacio…" : "Abriendo Freelio…"}</main>;
  if (loadError)
    return (
      <main className="page">
        <section className="panel" role="alert">
          <h1>No se pudo abrir Freelio</h1>
          <p>{loadError}</p>
          <button className="pill-btn" onClick={() => location.reload()}>
            Reintentar
          </button>
          {platform === browserPlatform && <>
            <button className="settings-backup" onClick={() => {
              try {
                const raw = window.localStorage.getItem(STORAGE_KEY);
                if (raw === null) return alert("No hay una copia guardada en este navegador.");
                platform.download("freelio-copia-original.json",raw,"application/json");
              } catch {
                alert("El navegador no permite acceder a la copia. Revisa los permisos del sitio.");
              }
            }}>Descargar datos originales</button>
            <p>Puedes probar Freelio en un espacio temporal sin modificar tus datos.</p>
            <a href="?prueba=temporal">Abrir prueba temporal</a>
          </>}
        </section>
      </main>
    );
  if (!data)
    return (
      <Onboarding
        onFinish={(p) => void save(starterData(p))}
        onGoogle={recover}
        googleBusy={drive.state === "connecting"}
        googleConfigured={drive.configured}
      />
    );
  async function exit(stopSync?: () => void) {
    if (!confirm("¿Cerrar y borrar este espacio local? Se conservarán las copias de Freelio y Google Drive.")) return;
    stopSync?.();
    endSession();
    await clear();
  }
  return (
    <>
      <AccountProvider workspace={workspace}>
        <Shell data={data} setData={save} drive={drive} onExit={exit} unsaved={unsaved} />
      </AccountProvider>
      {unsaved && (
        <div className="time-toast" role="alert">
          Hay cambios sin guardar en este dispositivo.
          <button onClick={() => downloadBackup(data)}>Exportar copia</button>
          <button onClick={() => void commit(data)}>Reintentar</button>
        </div>
      )}
    </>
  );
}
