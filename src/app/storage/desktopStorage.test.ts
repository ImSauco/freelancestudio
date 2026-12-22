import { expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { desktopStorage } from "./desktopStorage";
import { browserStorage } from "./browserStorage";
import { createRepository } from "./repository";
import { DATA_VERSION, starterData } from "../dataModel";

const { openWorkspace } = createRequire(import.meta.url)("../../../electron/database.cjs");
const data = starterData({ name: "Ana", business: "Estudio", activity: "Arte", hourlyRate: 50, monthlyGoal: 3000 });

function fixture(raw: string | null) {
  const legacy = browserStorage(() => ({
    getItem: () => raw,
    setItem: () => { throw Error("Unexpected legacy write"); },
    removeItem: () => { raw = null; },
  }));
  return { legacy, original: () => raw };
}

it("migra una sola vez, persiste en disco y evita recuperar un espacio borrado", async () => {
  const dir = mkdtempSync(join(tmpdir(), "freelio-test-"));
  const file = join(dir, "test.sqlite");
  const raw = JSON.stringify({ ...data, version: 8 });
  const { legacy, original } = fixture(raw);
  let db = openWorkspace(file);
  try {
    const repo = createRepository(desktopStorage(db, legacy));
    expect(await repo.load()).toMatchObject({ version: DATA_VERSION });
    expect(original()).toBe(raw);
    const edited = { ...data, profile: { ...data.profile, name: "María" } };
    await repo.save(edited);
    db.close();
    db = openWorkspace(file);
    const reopened = createRepository(desktopStorage(db, legacy));
    expect(await reopened.load()).toMatchObject({ profile: { name: "María" } });
    expect(() => db.write("null")).toThrow();
    expect(db.migrate(raw).snapshot).toEqual(JSON.stringify(edited));
    await reopened.clear();
    expect(original()).toBeNull();
    expect(await desktopStorage(db, fixture(raw).legacy).read()).toBeNull();
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it.each(["{", "null", JSON.stringify({ ...data, version: DATA_VERSION + 1 })])(
  "conserva el original si no se puede migrar %#", async raw => {
    const db = openWorkspace(":memory:");
    const { legacy, original } = fixture(raw);
    try {
      await expect(desktopStorage(db, legacy).read()).rejects.toThrow();
      expect(db.read().initialized).toBe(false);
      expect(original()).toBe(raw);
    } finally { db.close(); }
  },
);

it("no cambia al almacenamiento web si falla el puente", async () => {
  await expect(desktopStorage(undefined, fixture(null).legacy).read()).rejects.toThrow();
});
