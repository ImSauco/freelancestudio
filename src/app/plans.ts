import type { AppData } from "./types";

import { readLicense } from "./license";

export type Plan = "free" | "pro" | "subscription";
export const titles = { free: "Free", pro: "Pro", subscription: "Pro + Suscripción" };
export const limits = { clients: 3, bags: 1, products: 3 };
export const resources = Object.keys(limits) as Array<keyof typeof limits>;
export const labels = { clients: "Clientes", bags: "Bolsas de trabajo", products: "Productos y servicios" };
export type Feature = keyof typeof limits | "billing" | "drive" | "plans";

export function permissions(plan: Plan, account = false, certificate = false) {
  const sync = plan === "subscription" && account;
  return { plan, drive: plan !== "free", sync, billing: sync && certificate };
}
const preview = import.meta.env.DEV ? import.meta.env.VITE_PREVIEW_PLAN : undefined;
export const simulated = preview === "subscription" || preview === "pro";
export let access = permissions(
  preview === "subscription" || preview === "pro" ? preview : "free",
  preview === "subscription",
  import.meta.env.DEV && import.meta.env.VITE_PREVIEW_CERTIFICATE === "true",
);

export let licenseStatus: Awaited<ReturnType<typeof readLicense>> = "empty";
const listeners = new Set<() => void>();
export function observePlan(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function applyPurchase(plan?: "pro" | "subscription") {
  if (simulated) return;
  const next = plan ?? (typeof licenseStatus === "object" ? "pro" : "free");
  if (access.plan === next) return;
  access = permissions(next, next === "subscription", false);
  listeners.forEach(listener => listener());
}
export async function initializePlan() {
  if (simulated) return;
  licenseStatus = await readLicense();
  access = permissions(typeof licenseStatus === "object" ? "pro" : "free");
}

export function blockedChange(
  before: AppData,
  after: AppData,
  rights: ReturnType<typeof permissions>,
  restore = false,
): Feature | undefined {
  if (rights.plan === "free") {
    for (const key of resources) {
      if (after[key].length <= limits[key]) continue;
      const ids = new Set(before[key].map((item) => item.id));
      if (after[key].length > before[key].length || after[key].some((item) => !ids.has(item.id))) return key;
    }
  }
  if (!rights.billing && !restore) {
    const invoices = (data: AppData) => JSON.stringify(data.money.filter((item) => item.type === "invoice"));
    if (
      invoices(before) !== invoices(after) ||
      JSON.stringify(before.invoiceAudit) !== JSON.stringify(after.invoiceAudit)
    )
      return "billing";
  }
  if (rights.billing && !restore) {
    const issued = before.money.filter(item => item.type === "invoice" && item.status !== "draft");
    const items = new Map(after.money.map(item => [item.id,item]));
    for (const original of issued) {
      const next = items.get(original.id);
      if (!next || next.status === "draft" || (original.status === "cancelled" && next.status !== "cancelled"))
        return "billing";
      const immutable = ({status, paid, paidAmount, paidDate, cancelledAt, nextIssueDate, ...fields}: typeof original) =>
        JSON.stringify(fields);
      if (immutable(next) !== immutable(original)) return "billing";
    }
  }
}
