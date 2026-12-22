import type { AppData, InvoiceLine, MoneyItem } from "../types";
export function shiftDue(item: Pick<MoneyItem, "date" | "dueDate">, date: string) {
  const days = Math.max(0, Date.parse(item.dueDate || item.date) - Date.parse(item.date)) || 0;
  return new Date(Date.parse(date) + days).toISOString().slice(0, 10);
}

export function lineTotals(
  lines: InvoiceLine[],
  tax: number,
  discount: number,
  personalDiscount: number,
  withholding: number,
) {
  const subtotal = lines.reduce((a, l) => a + l.quantity * l.unitPrice, 0),
    discountAmount = (subtotal * discount) / 100,
    personalAmount = (subtotal * personalDiscount) / 100,
    base = subtotal - discountAmount - personalAmount,
    irpf = (base * withholding) / 100,
    iva = (base * tax) / 100,
    total = base - irpf + iva;
  return { subtotal, discountAmount, personalAmount, base, irpf, iva, total };
}
export function dashboardSummary(data: AppData, now: Date) {
  const month = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  const invoices = data.money.filter(
    (x) => x.type === "invoice" && x.status !== "cancelled" && x.status !== "draft",
  );
  const monthlyTotal = (items: MoneyItem[]) =>
    items.reduce((sum, x) => sum + (x.date.startsWith(month) ? x.amount : 0), 0);
  const billed = monthlyTotal(invoices);
  const expenses = monthlyTotal(data.money.filter((x) => x.type === "expense"));
  const outstanding = invoices
    .map((x) => ({ ...x, left: x.amount - (x.paidAmount ?? (x.paid ? x.amount : 0)) }))
    .filter((x) => x.left >= 0.005)
    .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const pending = outstanding.reduce((sum, x) => sum + x.left, 0);
  const tasks = data.tasks.filter((t) => !t.done);
  const goal = data.profile.monthlyGoal;
  const percent = goal > 0 ? Math.max(0, Math.round((billed / goal) * 100)) : 0;

  return {
    billed,
    expenses,
    outstanding,
    pending,
    tasks,
    goal,
    percent,
    monthPending: monthlyTotal(outstanding.map((x) => ({ ...x, amount: x.left }))),
  };
}
export function quarterlySummary(data: AppData, now: Date) {
  const quarter = Math.floor(now.getMonth() / 3),
    start = new Date(now.getFullYear(), quarter * 3, 1).toISOString().slice(0, 10),
    end = new Date(now.getFullYear(), quarter * 3 + 3, 0).toISOString().slice(0, 10),
    items = data.money.filter(
      (item) => item.date >= start && item.date <= end && item.status !== "cancelled",
    ),
    invoices = items.filter((item) => item.type === "invoice"),
    expenses = items.filter((item) => item.type === "expense"),
    base = (invoice: MoneyItem) => {
      const subtotal = (invoice.lines || []).reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
      return subtotal * (1 - ((invoice.discount || 0) + (invoice.personalDiscount || 0)) / 100);
    },
    vatInvoiced = invoices.reduce((sum, invoice) => sum + (base(invoice) * (invoice.tax || 0)) / 100, 0),
    vatDeductible = expenses.reduce(
      (sum, expense) =>
        sum +
        ((((expense.baseAmount || 0) * (expense.tax || 0)) / 100) * (expense.deductibleTax ?? 100)) / 100,
      0,
    ),
    withheld = invoices.reduce((sum, invoice) => sum + (base(invoice) * (invoice.withholding || 0)) / 100, 0),
    collected = data.money
      .filter((item) => item.type === "invoice" && item.status !== "cancelled")
      .reduce((sum, item) => sum + (item.paidAmount ?? (item.paid ? item.amount : 0)), 0),
    paidExpenses = data.money
      .filter((item) => item.type === "expense" && item.paid)
      .reduce((sum, item) => sum + item.amount, 0),
    pending = data.money
      .filter((item) => item.type === "invoice" && item.status !== "paid" && item.status !== "cancelled")
      .reduce((sum, item) => sum + Math.max(0, item.amount - (item.paidAmount || 0)), 0),
    vatResult = Math.max(0, vatInvoiced - vatDeductible),
    available = Math.max(0, collected - paidExpenses - vatResult);
  return {
    quarter,
    start,
    end,
    vatInvoiced,
    vatDeductible,
    withheld,
    collected,
    paidExpenses,
    pending,
    vatResult,
    available,
  };
}
