const { DatabaseSync } = require("node:sqlite");

function openWorkspace(filename) {
  const db = new DatabaseSync(filename);
  try {
    const version = db.prepare("PRAGMA user_version").get().user_version;
    if (version > 1) throw Error("Unsupported database version");
    if (!version) db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE workspace (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        snapshot TEXT CHECK(snapshot IS NULL OR json_valid(snapshot))
      );
      PRAGMA user_version = 1;
      COMMIT;
    `);
    const select = db.prepare("SELECT snapshot FROM workspace WHERE id = 1");
    const save = db.prepare("INSERT OR REPLACE INTO workspace VALUES (1, ?)");
    function read() {
      const row = select.get();
      // An absent row allows migration. A null snapshot means explicitly cleared.
      return row ? { initialized: true, snapshot: row.snapshot } : { initialized: false };
    }
    function write(snapshot, initial = false) {
      if (typeof snapshot !== "string" || !JSON.parse(snapshot)?.profile?.name)
        throw Error("Invalid workspace");
      if (!initial) {
        save.run(snapshot);
        return;
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        const existing = select.get();
        if (!existing) save.run(snapshot);
        const stored = read();
        if (!existing && stored.snapshot !== snapshot) throw Error("Migration verification failed");
        db.exec("COMMIT");
        return stored;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
    return {
      read,
      write: snapshot => write(snapshot),
      migrate: snapshot => write(snapshot, true),
      clear: () => { save.run(null); },
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
module.exports = { openWorkspace };
