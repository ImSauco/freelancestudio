import { it, expect } from "vitest";
import { starterData } from "./dataModel";
import { permissions, blockedChange, limits, resources } from "./plans";

const empty = starterData({
  name: "Ana",
  business: "Estudio",
  activity: "Arte",
  hourlyRate: 50,
  monthlyGoal: 3000,
});
const free = permissions("free");
const pro = permissions("pro");
it.each(resources)("controla ampliaciones y restauraciones de %s", (key) => {
  const make = (count: number) => ({
    ...empty,
    [key]: Array.from({ length: count }, (_, i) => ({ id: String(i) })),
  });
  const full = make(limits[key]);
  const over = make(limits[key] + 1);
  expect(blockedChange(empty, full, free)).toBeUndefined();
  expect(blockedChange(full, over, free)).toBe(key);
  expect(blockedChange(empty, over, free, true)).toBe(key);
  expect(blockedChange(over, { ...over, profile: { ...over.profile, name: "Eva" } }, free)).toBeUndefined();
  expect(blockedChange(over, full, free)).toBeUndefined();
  expect(blockedChange(full, over, pro)).toBeUndefined();
  expect(blockedChange(full, over, permissions("subscription"))).toBeUndefined();
});
it("separa Drive manual de sincronización con cuenta", () => {
  expect(free).toMatchObject({ drive: false, sync: false });
  expect(pro).toMatchObject({ drive: true, sync: false });
  expect(permissions("subscription").sync).toBe(false);
  expect(permissions("subscription", true).sync).toBe(true);
});
it("requiere suscripción, cuenta y certificado para cambiar facturas", () => {
  const expense = {
    type: "expense" as const,
    id: "e",
    amount: 5,
    date: "2026-01-01",
    concept: "Test",
    paid: false,
  };
  const invoice = { ...expense, type: "invoice" as const };
  const history = { ...empty, money: [invoice] };
  for (const rights of [
    free,
    permissions("pro", true, true),
    permissions("subscription", false, true),
    permissions("subscription", true),
  ]) {
    expect(blockedChange(empty, history, rights)).toBe("billing");
    expect(blockedChange(history, empty, rights)).toBe("billing");
    expect(blockedChange(history, { ...history, money: [{ ...invoice, paid: true }] }, rights)).toBe(
      "billing",
    );
    expect(blockedChange(history, { ...history, money: [invoice, expense] }, rights)).toBeUndefined();
    expect(blockedChange(empty, history, rights, true)).toBeUndefined();
  }
  expect(blockedChange(empty, history, permissions("subscription", true, true))).toBeUndefined();
  const authorized = permissions("subscription",true,true);
  expect(blockedChange(history,empty,authorized)).toBe("billing");
  expect(blockedChange(history,{...history,money:[{...invoice,amount:6}]},authorized)).toBe("billing");
  expect(blockedChange(history,{...history,money:[{...invoice,status:"draft"}]},authorized)).toBe("billing");
  expect(blockedChange(history,{...history,money:[{...invoice,paid:true}]},authorized)).toBeUndefined();
});
