import { access, blockedChange } from "../plans";
import { usePlanNotice } from "../PlanUI";
import { useEffect, useRef, useState } from "react";
import type { AppData, DriveControls, SyncState } from "../types";
import { normalizeData } from "../dataModel";
import * as google from "../googleDriveSync";
import type { useWorkspace } from "./useWorkspace";

type DriveApi = Pick<
  typeof google,
  | "hasDriveSession"
  | "authorizeGoogleDrive"
  | "findDriveDataFile"
  | "uploadDriveData"
  | "downloadDriveData"
  | "disconnectGoogleDrive"
  | "googleDriveConfigured"
>;
export function useDrive(workspace: ReturnType<typeof useWorkspace>, api: DriveApi = google) {
  const show = usePlanNotice();
  const { current, commit, data } = workspace;
  const [status, setStatus] = useState<SyncState>("local");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const uploading = useRef(false);
  const dirty = useRef(false);

  function reset() {
    generation.current++;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    dirty.current = false;
    uploading.current = false;
  }
  useEffect(() => reset, []);
  const canSync = access.sync;
  useEffect(() => {
    if (!canSync && (timer.current !== null || uploading.current)) {
      reset();
      setStatus("local");
    }
  }, [canSync]);
  function fail(error: unknown, manual: boolean) {
    const code = error instanceof Error ? error.message : "";
    setStatus(code === "DRIVE_CONFLICT" ? "conflict" : code === "DRIVE_AUTH_REQUIRED" ? "offline" : "error");
    if (manual)
      alert(
        code === "DRIVE_CONFLICT"
          ? "Drive contiene cambios más recientes. Vuelve a conectar para elegir la copia que quieres conservar."
          : code || "No se pudo sincronizar con Google Drive.",
      );
  }
  async function upload(manual = false) {
    if (!access.drive || (!manual && !access.sync)) return;
    if (uploading.current) {
      dirty.current = true;
      return;
    }
    const snapshot = current.current;
    if (!snapshot || snapshot.preferences.syncMode !== "google") return;
    const token = generation.current;
    uploading.current = true;
    dirty.current = false;
    setStatus("saving");
    try {
      const { driveFileId, driveModifiedTime } = snapshot.preferences;
      const remote = driveFileId ? undefined : await api.findDriveDataFile();
      if (token !== generation.current) return;
      const result = await api.uploadDriveData(
        snapshot,
        driveFileId || remote?.id,
        driveModifiedTime || remote?.modifiedTime,
      );
      const latest = current.current;
      if (token !== generation.current || latest?.preferences.syncMode !== "google") return;
      // Only merge remote metadata. Edits made during the upload stay local.
      await commit({
        ...latest,
        preferences: {
          ...latest.preferences,
          driveFileId: result.id,
          driveModifiedTime: result.modifiedTime,
        },
      });
      if (token === generation.current) setStatus("synced");
    } catch (error) {
      if (token === generation.current) {
        dirty.current = false;
        fail(error, manual);
      }
    } finally {
      if (token === generation.current) {
        uploading.current = false;
        if (dirty.current) schedule();
      }
    }
  }
  function schedule() {
    if (!access.sync) return;
    if (!api.hasDriveSession()) {
      setStatus("offline");
      return;
    }
    dirty.current = true;
    setStatus("saving");
    if (timer.current !== null || uploading.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      void upload();
    }, 1800);
  }
  function save(next: AppData, restore = false) {
    const reason = current.current && blockedChange(current.current, next, access, restore);
    if (reason) {
      show(reason);
      return Promise.resolve(false);
    }
    const result = commit(next);
    if (access.sync && next.preferences.syncMode === "google") schedule();
    else if (access.drive && next.preferences.syncMode === "google") return result;
    else if (status !== "local") {
      reset();
      setStatus("local");
    }
    return result;
  }
  async function connect(recover = false) {
    if (!access.drive) return show("drive");
    reset();
    const token = generation.current;
    setStatus("connecting");
    try {
      await api.authorizeGoogleDrive();
      const remote = await api.findDriveDataFile();
      if (token !== generation.current) return;
      if (recover && !remote) {
        alert("No hay ninguna copia de Freelio en esta cuenta de Google.");
        setStatus("local");
        return;
      }
      if (remote && (recover || confirm("¿Quieres cargar los datos de Google Drive en este dispositivo?"))) {
        const restored = normalizeData(await api.downloadDriveData(remote.id));
        if (token !== generation.current) return;
        await commit({
          ...restored,
          preferences: {
            ...restored.preferences,
            syncMode: "google",
            driveFileId: remote.id,
            driveModifiedTime: remote.modifiedTime,
          },
        });
        if (token === generation.current) setStatus("synced");
        return;
      }
      if (remote && !confirm("¿Reemplazar la copia de Drive con los datos de este dispositivo?")) {
        setStatus("local");
        return;
      }
      const latest = current.current;
      if (!latest) throw Error("Crea primero un espacio local.");
      await commit({
        ...latest,
        preferences: {
          ...latest.preferences,
          syncMode: "google",
          driveFileId: remote?.id,
          driveModifiedTime: remote?.modifiedTime,
        },
      });
      if (token === generation.current) await upload(true);
    } catch (error) {
      if (token === generation.current) fail(error, true);
    }
  }
  function endSession() {
    reset();
    api.disconnectGoogleDrive();
    setStatus("local");
  }
  function disconnect() {
    if (!confirm("¿Desconectar Google Drive? Los datos seguirán en este dispositivo.")) return;
    endSession();
    const latest = current.current;
    if (latest)
      void commit({
        ...latest,
        preferences: {
          ...latest.preferences,
          syncMode: "local",
          driveFileId: undefined,
          driveModifiedTime: undefined,
        },
      });
  }
  async function syncNow() {
    if (!access.drive) return show("drive");
    try {
      if (!api.hasDriveSession()) await api.authorizeGoogleDrive("");
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      await upload(true);
    } catch (error) {
      fail(error, true);
    }
  }
  const drive: DriveControls = {
    state: !access.drive
      ? "local"
      : status === "local" && data?.preferences.syncMode === "google"
        ? api.hasDriveSession()
          ? "synced"
          : "offline"
        : status,
    configured: access.drive && api.googleDriveConfigured(),
    connect: () => connect(),
    disconnect,
    syncNow,
  };
  return { drive, save, endSession, recover: () => connect(true) };
}
