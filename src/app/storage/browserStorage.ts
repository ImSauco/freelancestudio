import { STORAGE_KEY } from "../dataModel";
import type { WorkspaceStorage } from "./repository";

export function browserStorage(
  getStorage: () => Pick<Storage, "getItem" | "setItem" | "removeItem"> = () => window.localStorage,
): WorkspaceStorage {
  return {
    async read() {
      const raw = getStorage().getItem(STORAGE_KEY);
      if (raw === null) return null;
      const snapshot = JSON.parse(raw);
      if (snapshot === null) throw new Error("invalid");
      return snapshot;
    },
    async write(data) {
      getStorage().setItem(STORAGE_KEY, JSON.stringify(data));
    },
    async clear() {
      getStorage().removeItem(STORAGE_KEY);
    },
  };
}
