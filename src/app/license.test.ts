import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { inspectPro, verifyPro, licenseKey } from "./license";

const issuer = generateKeyPairSync("ed25519");
const key = issuer.publicKey.export({ format: "der", type: "spki" }).toString("base64");
const claim = { product: "freelio", version: 1, plan: "pro", id: "test" };
function issue(data = claim, signer = issuer.privateKey) {
  const body = Buffer.from(JSON.stringify(data));
  return body.toString("base64") + "." + sign(null, body, signer).toString("base64");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("rechaza firmas ajenas, alteraciones y formatos no admitidos", async () => {
  const token = issue();
  expect(await verifyPro(token, key)).toBe(true);
  for (const invalid of [
    issue(claim, generateKeyPairSync("ed25519").privateKey),
    issue({...claim, id: "other"}).split(".")[0] + "." + token.split(".")[1],
    issue({...claim, product: "other"}), issue({...claim, version: 2}),
    issue({...claim, plan: "subscription"}), issue({...claim, id: ""}), "x.y", token + ".extra",
  ]) expect(await verifyPro(invalid, key)).toBe(false);
  expect(await verifyPro(token, "")).toBe(false);
});

it("admite licencias anteriores y solo muestra referencias firmadas válidas", async () => {
  expect(await inspectPro(issue(), key)).toEqual({id: "test"});
  const linked = {...claim, accountId: "acct_42"};
  expect(await inspectPro(issue(linked), key)).toEqual({id: "test", accountId: "acct_42"});
  const invalid = {...claim, accountId: "a@b.es"};
  expect(await inspectPro(issue(invalid), key)).toBe(false);
  const modified = issue(linked).split(".")[0] + "." + issue().split(".")[1];
  expect(await inspectPro(modified, key)).toBe(false);
});

it("revalida Pro al abrir y vuelve a Free si falla la lectura", async () => {
  vi.resetModules();
  vi.stubEnv("VITE_PREVIEW_PLAN", "");
  vi.stubEnv("VITE_PRO_PUBLIC_KEY", key);
  const getItem = vi.fn().mockReturnValueOnce(issue()).mockReturnValueOnce("invalid")
    .mockImplementationOnce(() => { throw Error(); });
  vi.stubGlobal("localStorage", { getItem });
  const plans = await import("./plans");
  await plans.initializePlan();
  expect(getItem).toHaveBeenCalledWith(licenseKey);
  expect(plans.access).toEqual({plan:"pro", drive:true, billing:false, sync:false});
  for (const status of ["invalid", "unavailable", "empty"]) {
    await plans.initializePlan();
    expect(plans.licenseStatus).toBe(status);
    expect(plans.access.plan).toBe("free");
  }
});
