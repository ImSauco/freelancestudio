export const DATA_VERSION = 9;
type Snapshot = Record<string, unknown>;
type Migration = (source: Snapshot) => Snapshot;

// Versions 0–8 shared a permissive reader. Keep its defaults in normalizeData.
const upgrades: Record<number, Migration> = {
  8: (source) => ({ ...source, appointments: source.appointments ?? [] }),
};
export function migrateSnapshot(input: unknown): Snapshot {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("invalid");
  let source = input as Snapshot;
  const version = source.version ?? 0;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) throw new Error("invalid");
  if (version > DATA_VERSION) throw new Error("UNSUPPORTED_VERSION");
  for (let from = Math.max(8, version); from < DATA_VERSION; from++) {
    const migrate = upgrades[from];
    if (!migrate) throw new Error("MISSING_MIGRATION");
    source = { ...migrate(source), version: from + 1 };
  }
  return source;
}
