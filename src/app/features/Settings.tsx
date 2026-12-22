import { access } from "../plans";
import { PlanSummary, usePlanNotice } from "../PlanUI";
import { PageTitle } from "../SharedUI";
import { AccountPanel } from "./Account";
import { usePlatform } from "../platform";
import { FiscalTrial } from "./FiscalTrial";
import { CloudPanel, useActiveCloud } from "./CloudSync";
import type { AppData, DriveControls, Preferences } from "../types";
import { useDocuments } from "../services/useDocuments";
export function SettingsPage({
  data,
  save,
  drive,
}: {
  data: AppData;
  save: (d: AppData) => void;
  drive: DriveControls;
}) {
  const { downloadBackup } = useDocuments(data.preferences.currency);
  const p = data.preferences;
  const update = (next: Partial<Preferences>) => save({ ...data, preferences: { ...p, ...next } });
  const show = usePlanNotice();
  const connected = p.syncMode === "google";
  const cloud = useActiveCloud();
  const {temporary} = usePlatform();
  const busy = drive.state === "connecting" || drive.state === "saving";
  return (
    <section className="page">
      <PageTitle kicker="Tu manera de trabajar" title="Ajustes" />
      {!temporary && <>
        <PlanSummary data={data} />
        <AccountPanel />
        <CloudPanel />
      </>}
      <FiscalTrial data={data} />
      <div className="settings-grid">
        <div className="panel">
          <h3>Negocio</h3>
          <label>
            Moneda
            <select value={p.currency} onChange={(e) => update({ currency: e.target.value })}>
              <option>EUR</option>
              <option>USD</option>
              <option>GBP</option>
            </select>
          </label>
          <label>
            Jornada habitual (horas)
            <input
              type="number"
              value={p.workdayHours}
              onChange={(e) => update({ workdayHours: +e.target.value })}
            />
          </label>
        </div>
        <div className="panel">
          <h3>Datos y sincronización</h3>
          {temporary ? <p>Descarga una copia si quieres conservar los cambios de esta prueba.</p> :
          cloud ? <p>Detén la sincronización de Freelio para conectar Google Drive.</p> : !access.drive ? (
            <>
              <p>Guardado local. Las copias manuales en Google Drive están disponibles con Pro.</p>
              <button className="google-connect" onClick={() => show("drive")}>
                Google Drive · Pro
              </button>
            </>
          ) : connected ? (
            <>
              <p>
                {access.sync
                  ? "Los cambios se guardan en local y se envían automáticamente a Drive."
                  : "Los cambios se guardan en local. Sube una copia manualmente cuando quieras."}
              </p>
              <div className={`drive-status ${drive.state}`}>
                <b>
                  {drive.state === "synced"
                    ? "Google Drive conectado"
                    : drive.state === "saving"
                      ? "Sincronizando…"
                      : drive.state === "offline"
                        ? "Drive necesita autorización"
                        : drive.state === "conflict"
                          ? "Conflicto entre dispositivos"
                          : drive.state === "error"
                            ? "No se pudo sincronizar"
                            : "Conectando con Google…"}
                </b>
                <small>
                  {drive.state === "offline"
                    ? "Vuelve a conectar para continuar la sincronización."
                    : drive.state === "conflict"
                      ? "Drive contiene una versión más reciente. Desconecta y vuelve a conectar para elegir la copia."
                      : "Tus copias manuales siguen disponibles."}
                </small>
              </div>
              <div className="drive-actions">
                <button disabled={busy} onClick={() => void drive.syncNow()}>
                  {drive.state === "offline" ? "Volver a conectar" : "Sincronizar ahora"}
                </button>
                <button disabled={busy} onClick={() => void drive.connect()}>
                  Importar desde Drive
                </button>
                <button disabled={busy} onClick={drive.disconnect}>
                  Desconectar Drive
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {access.sync
                  ? "Conecta Google Drive para activar las copias automáticas."
                  : "Conecta Drive para importar y exportar copias manualmente."}
              </p>
              <button
                className="google-connect"
                disabled={busy || !drive.configured}
                onClick={() => void drive.connect()}
              >
                <span>G</span>
                {busy ? "Conectando…" : "Conectar con Google Drive"}
              </button>
              {!drive.configured && (
                <small className="config-note">
                  El administrador debe configurar el Client ID de Google para activar esta opción.
                </small>
              )}
            </>
          )}
          <button className="settings-backup" onClick={() => downloadBackup(data)}>
            Descargar copia de seguridad
          </button>
        </div>
      </div>
    </section>
  );
}
