export const publicKey = import.meta.env.VITE_PRO_PUBLIC_KEY as string | undefined;
export const licenseKey = "freelio.pro.v1";

function bytes(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

export type License = { id: string; accountId?: string };

export async function inspectPro(token: string, key = publicKey): Promise<License | false> {
  if (!key || !token || token.length > 4096) return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const payload = bytes(parts[0]);
    const issuer = await crypto.subtle.importKey("spki", bytes(key), "Ed25519", false, ["verify"]);
    if (!(await crypto.subtle.verify("Ed25519", issuer, bytes(parts[1]), payload))) return false;
    const claim = JSON.parse(new TextDecoder().decode(payload));
    if (claim.product !== "freelio" || claim.version !== 1 || claim.plan !== "pro" ||
        typeof claim.id !== "string" || !claim.id.trim()) return false;
    if (claim.accountId !== undefined && (typeof claim.accountId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(claim.accountId))) return false;
    return { id: claim.id, accountId: claim.accountId };
  } catch {
    return false;
  }
}

export async function verifyPro(token: string, key = publicKey) {
  return Boolean(await inspectPro(token, key));
}

export async function readLicense(): Promise<License | "empty" | "invalid" | "unavailable"> {
  try {
    const token = localStorage.getItem(licenseKey);
    if (!token) return "empty";
    return (await inspectPro(token)) || "invalid";
  } catch {
    return "unavailable";
  }
}
