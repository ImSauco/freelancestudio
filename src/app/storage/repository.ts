import type { AppData } from "../types";
import { normalizeData, serializeBackup } from "../dataModel";

export interface WorkspaceStorage {
  read(): Promise<unknown | null>;
  write(data: AppData): Promise<void>;
  clear(): Promise<void>;
}
export function decodeBackup(text: string) {
  return normalizeData(JSON.parse(text));
}
export function createRepository(storage: WorkspaceStorage) {
  // Serialise operations so a slow write cannot undo a later save or deletion.
  let pending = Promise.resolve();
  function enqueue<T>(operation: () => Promise<T>) {
    const result = pending.then(operation);
    pending = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  return {
    load: () =>
      enqueue(async () => {
        const snapshot = await storage.read();
        return snapshot === null ? null : normalizeData(snapshot);
      }),
    save: (data: AppData) => enqueue(() => storage.write(data)),
    clear: () => enqueue(() => storage.clear()),
    exportBackup: serializeBackup,
    importBackup: decodeBackup,
  };
}
export type WorkspaceRepository = ReturnType<typeof createRepository>;
