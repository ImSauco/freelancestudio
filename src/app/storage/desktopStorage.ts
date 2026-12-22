import { normalizeData } from "../dataModel";
import type { WorkspaceStorage } from "./repository";
import { browserStorage } from "./browserStorage";

type Row = { initialized: false } | { initialized: true; snapshot: string | null };
interface Bridge {
  read(): Promise<Row>;
  migrate(snapshot: string): Promise<Row>;
  write(snapshot: string): Promise<void>;
  clear(): Promise<void>;
}
declare global {
  interface Window { freelioStorage?: Bridge }
}
export function desktopStorage(bridge: Bridge | undefined, legacy = browserStorage()): WorkspaceStorage {
  function connection() {
    if (!bridge) throw Error("SQLite unavailable");
    return bridge;
  }
  return {
    async read() {
      const db = connection();
      let row = await db.read();
      if (!row.initialized) {
        const previous = await legacy.read();
        if (previous === null) return null;
        row = await db.migrate(JSON.stringify(normalizeData(previous)));
      }
      if (!row.initialized) throw Error("Incomplete migration");
      if (row.snapshot === null) return null;
      const parsed = JSON.parse(row.snapshot);
      if (parsed === null) throw Error("Invalid snapshot");
      return parsed;
    },
    async write(data) {
      await connection().write(JSON.stringify(data));
    },
    async clear() {
      const db = connection();
      await legacy.clear();
      await db.clear();
    },
  };
}
