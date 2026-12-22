import { it, expect } from "vitest";
import { DATA_VERSION, starterData } from "../dataModel";
import { createRepository } from "./repository";
import { browserStorage } from "./browserStorage";

const data = starterData({
  name: "Ana",
  business: "Estudio",
  activity: "Arte",
  hourlyRate: 50,
  monthlyGoal: 3000,
});
function fixture(raw: string) {
  const values = new Map([
    ["tempo-data", raw],
    ["other", "keep"],
  ]);
  const repo = createRepository(
    browserStorage(() => ({
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
      removeItem: (key) => {
        values.delete(key);
      },
    })),
  );
  return { repo, values };
}
it("migra en memoria y conserva la clave y las demás preferencias", async () => {
  const raw = JSON.stringify({ ...data, version: 8, appointments: undefined });
  const { repo, values } = fixture(raw);
  const migrated = await repo.load();
  expect(migrated).toMatchObject({ version: DATA_VERSION, appointments: [] });
  expect(values.get("tempo-data")).toBe(raw);
  await repo.save(migrated!);
  expect(await repo.load()).toEqual(migrated);
  await repo.clear();
  expect(await repo.load()).toBeNull();
  expect(values.get("other")).toBe("keep");
});
it.each(["null", "{", JSON.stringify({ ...data, version: DATA_VERSION + 1 })])(
  "preserva copias ilegibles o futuras %#",
  async (raw) => {
    const { repo, values } = fixture(raw);
    await expect(repo.load()).rejects.toThrow();
    expect(values.get("tempo-data")).toBe(raw);
  },
);
it("ordena las operaciones y permite reintentar tras un fallo", async () => {
  const events: string[] = [];
  const repo = createRepository({
    async read() {
      return null;
    },
    async write() {
      await Promise.resolve();
      events.push("write");
      if (events.length === 1) throw Error("quota");
    },
    async clear() {
      events.push("clear");
    },
  });
  const first = repo.save(data);
  const retry = repo.save(data);
  const clear = repo.clear();
  await expect(first).rejects.toThrow("quota");
  await Promise.all([retry, clear]);
  expect(events).toEqual(["write", "write", "clear"]);
});
