import { createPrivateKey, createPublicKey, randomUUID, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [, , file, destination, accountId] = process.argv;
if (accountId !== undefined && !/^[a-zA-Z0-9_-]{1,64}$/.test(accountId))
  throw new Error("Usa un identificador de cuenta de hasta 64 letras, números, guiones o guiones bajos.");
if (!file) throw new Error("Indica la ruta de la clave privada Ed25519.");
const key = createPrivateKey(readFileSync(file));
if (key.asymmetricKeyType !== "ed25519") throw new Error("Se requiere Ed25519.");
if (!destination) {
  console.log("VITE_PRO_PUBLIC_KEY=" + createPublicKey(key).export({format:"der", type:"spki"}).toString("base64"));
} else {
  const payload = Buffer.from(JSON.stringify({ product: "freelio", version: 1, plan: "pro", id: randomUUID(), accountId }));
  const token = payload.toString("base64") + "." + sign(null, payload, key).toString("base64");
  writeFileSync(destination, token, { flag: "wx", mode: 0o600 });
}
