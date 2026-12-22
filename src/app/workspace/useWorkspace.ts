import { useEffect, useRef, useState } from "react";
import type { AppData } from "../types";
import { normalizeData } from "../dataModel";
import type { WorkspaceRepository } from "../storage/repository";

export function useWorkspace(repository: WorkspaceRepository) {
  const [data, display] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const [clearing, setClearing] = useState(false);
  const current = useRef<AppData | null>(null);
  const revision = useRef(0);

  useEffect(() => {
    let active = true;
    repository
      .load()
      .then((value) => {
        if (!active) return;
        current.current = value;
        display(value);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error && error.message === "UNSUPPORTED_VERSION"
            ? "Este espacio se guardó con una versión más reciente. Actualiza Freelio para abrirlo."
            : "No se pudo leer el espacio local. Se han conservado los datos originales.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repository]);

  async function commit(value: AppData) {
    const snapshot = normalizeData(value);
    const number = ++revision.current;
    current.current = snapshot;
    display(snapshot);
    try {
      await repository.save(snapshot);
      if (number === revision.current) setUnsaved(false);
      return true;
    } catch {
      if (number === revision.current) setUnsaved(true);
      return false;
    }
  }
  async function clear() {
    setClearing(true);
    try {
      await repository.clear();
      revision.current++;
      current.current = null;
      display(null);
      setUnsaved(false);
      return true;
    } catch {
      alert("No se pudieron eliminar los datos locales.");
      return false;
    } finally {
      setClearing(false);
    }
  }
  return { data, current, loading, loadError, unsaved, clearing, commit, clear };
}
