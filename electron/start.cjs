const { spawnSync } = require("node:child_process");
const env = { ...process.env };
// Editor terminals can inherit this flag and launch Node instead of the Electron UI.
delete env.ELECTRON_RUN_AS_NODE;
const result = spawnSync(require("electron"), ["."], { env, stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
