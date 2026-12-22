import { describe, expect, it } from "vitest";
import { DATA_VERSION, normalizeData, serializeBackup, starterData } from "./dataModel";

const profile = { name:"Ana", business:"Estudio Ana", activity:"Diseño", hourlyRate:50, monthlyGoal:3000 };

describe("modelo de datos", () => {
  it("crea espacios nuevos con la versión vigente", () => {
    const data = starterData(profile);
    expect(data.version).toBe(DATA_VERSION);
    expect(data.bags).toEqual([]);
  });

  it("vincula bolsas antiguas con el cliente registrado del mismo nombre", () => {
    const migrated = normalizeData({ profile, clients:[{ id:"c1", name:"Cliente Uno" }], bags:[{ id:"b1", name:"Web", client:"Cliente Uno", total:3600, used:0, running:false }] });
    expect(migrated.bags[0].clientId).toBe("c1");
  });

  it("migra una copia antigua y conserva sus colecciones", () => {
    const migrated = normalizeData({ version:2, profile, money:[{ id:"1", type:"expense", concept:"Equipo", amount:10, date:"2026-01-01", paid:true }] });
    expect(migrated.version).toBe(DATA_VERSION);
    expect(migrated.money).toHaveLength(1);
    expect(migrated.products).toEqual([]);
    expect(migrated.preferences.syncMode).toBe("local");
  });

  it("exporta copias con la misma versión que el modelo", () => {
    const backup = JSON.parse(serializeBackup(starterData(profile), "2026-01-01T00:00:00.000Z"));
    expect(backup.version).toBe(DATA_VERSION);
    expect(backup.exportedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("rechaza archivos que no son copias de Freelio", () => {
    expect(() => normalizeData({ hello:"world" })).toThrow("invalid");
  });
});
