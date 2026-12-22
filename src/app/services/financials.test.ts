import { it, expect } from "vitest";
import { lineTotals, shiftDue } from "./financials";
it("aplica descuentos antes del IVA y la retención", () => {
  expect(
    lineTotals([{ id: "1", description: "Diseño", quantity: 2, unitPrice: 100 }], 21, 10, 5, 15),
  ).toMatchObject({ subtotal: 200, base: 170, iva: 35.7, irpf: 25.5, total: 180.2 });
});
it("conserva el plazo de pago al duplicar", () => {
  expect(shiftDue({ date: "2026-01-01", dueDate: "2026-01-11" }, "2026-12-25")).toBe("2027-01-04");
});
