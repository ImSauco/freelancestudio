import { access } from "../plans";
import { usePlanNotice } from "../PlanUI";
import { Modal, PageTitle } from "../SharedUI";
import { paid } from "../ledger";
import { FinancePanel, categories, categoryColor } from "../FinancePanel";
import { FormEvent, useRef, useState } from "react";
import {
  applyStock,
  insufficientProduct,
  invoiceSequence,
  nextInvoiceNumber,
  nextRecurringDate,
  sha256,
} from "../business";
import { createId as id } from "../dataModel";
import type { AppData, InvoiceAuditRecord, MoneyItem, StockMovement } from "../types";
import { Plus, Receipt } from "lucide-react";
import type { InvoiceStart } from "../workspace/navigation";
import { editableNumber, moneyFormatter } from "../format";
import { usePlatform } from "../platform";
import { useDocuments } from "../services/useDocuments";
import { InvoiceEditor } from "../features/InvoiceEditor";
import { shiftDue } from "../services/financials";
import { FiscalBook } from "./FiscalBook";
export function Finance({
  data,
  save,
  initial,
  start,
}: {
  start?: InvoiceStart;
  initial: "invoice" | "expense" | null;
  data: AppData;
  save: (d: AppData) => void;
}) {
  const show = usePlanNotice();
  const locked = () => show("billing");
  const { readAttachment } = usePlatform();

  const { printInvoice } = useDocuments(data.preferences.currency);

  const money = moneyFormatter(data.preferences.currency);

  const [type, setType] = useState<"invoice" | "expense" | null>(initial);
  const invoiceYear = new Date().getFullYear();
  const nextNumber = nextInvoiceNumber(
    data.money,
    invoiceYear,
    data.preferences.invoiceCounters?.[invoiceYear] || 0,
  );
  const day = new Date().toLocaleDateString("sv-SE");
  const empty = {
    concept: "",
    client: "",
    providerTaxId: "",
    category: categories[0],
    baseAmount: 0,
    date: day,
    tax: 21,
    deductibleTax: 100,
    paymentMethod: "Transferencia",
    paid: true,
    notes: "",
    attachment: "",
  };
  const [tab, setTab] = useState(initial === "expense" ? "Gastos" : "Facturas");
  const [f, setF] = useState(empty);
  const [prefill, setPrefill] = useState(start);
  const [seed, setSeed] = useState<MoneyItem>();
  const [editing, setEditing] = useState(false);
  const [payment, setPayment] = useState<MoneyItem>();
  const [trial, setTrial] = useState<MoneyItem>();
  const [uploading, setUploading] = useState(false);
  const uploadId = useRef(0);
  const close = () => {
    setPrefill(undefined);
    uploadId.current++;
    setUploading(false);
    setType(null);
    setSeed(undefined);
    setEditing(false);
    setF(empty);
  };
  const open = (kind: "invoice" | "expense", item?: MoneyItem, duplicate = false) => {
    if (kind === "invoice" && !access.billing) return locked();
    if (kind === "invoice" && item && !duplicate && item.status !== "draft") {
      alert("Solo puedes editar borradores. La factura emitida se conserva en el historial.");
      return;
    }
    setSeed(item);
    setEditing(!!item && !duplicate);
    setType(kind);
    if (kind === "expense" && item) {
      const tax = item.tax ?? 0;
      setF({
        ...empty,
        concept: item.concept,
        client: item.client || "",
        providerTaxId: item.providerTaxId || "",
        category: item.category || "Otros",
        tax,
        baseAmount: item.baseAmount ?? +(item.amount / (1 + tax / 100)).toFixed(2),
        date: duplicate ? day : item.date,
        deductibleTax: item.deductibleTax ?? 100,
        paymentMethod: item.paymentMethod || empty.paymentMethod,
        paid: item.paid,
        notes: item.notes || "",
        attachment: duplicate ? "" : item.attachment || "",
      });
    }
  };
  const attach = async (file?: File) => {
    if (!file) return;
    const token = ++uploadId.current;
    setUploading(true);
    try {
      if (!["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(file.type))
        throw Error("Elige una imagen JPG, PNG, WebP o un PDF.");
      if (file.size > 1024 * 1024) throw Error("El justificante supera 1 MB. Elige un archivo más pequeño.");
      const attachment = await readAttachment(file);
      if (token === uploadId.current) setF((prev) => ({ ...prev, attachment }));
    } catch (error) {
      if (token === uploadId.current) alert((error as Error).message);
    } finally {
      if (token === uploadId.current) setUploading(false);
    }
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const amount = +(f.baseAmount * (1 + f.tax / 100)).toFixed(2);
    const item: MoneyItem = {
      ...(editing ? seed : {}),
      id: editing ? seed!.id : id(),
      ...f,
      currency: editing ? seed?.currency : data.preferences.currency,
      amount,
      type: "expense",
      status: f.paid ? "paid" : "sent",
      paidAmount: f.paid ? amount : 0,
    };
    save({
      ...data,
      money: editing ? data.money.map((x) => (x.id === item.id ? item : x)) : [item, ...data.money],
    });
    setTab("Gastos");
    close();
  };
  const updateItem = (item: MoneyItem) =>
    save({ ...data, money: data.money.map((x) => (x.id === item.id ? item : x)) });
  const collect = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!payment) return;
    const amount = Number(new FormData(e.currentTarget).get("amount"));
    const value = +(paid(payment) + amount).toFixed(2);
    if (!Number.isFinite(value) || amount <= 0 || value > payment.amount) return;
    const full = value === payment.amount;
    updateItem({
      ...payment,
      status: full ? "paid" : "partial",
      paid: full,
      paidAmount: value,
      paidDate: day,
    });
    setPayment(undefined);
  };
  const createAudit = async (item: MoneyItem, kind: "alta" | "anulacion" | "edicion") => {
    const previous = (data.invoiceAudit || [])[0]?.hash || "",
      createdAt = new Date().toISOString(),
      hash = await sha256(
        JSON.stringify({
          invoiceId: item.id,
          kind,
          createdAt,
          previous,
          number: item.number,
          amount: item.amount,
        }),
      );
    return {
      id: id(),
      invoiceId: item.id,
      kind,
      createdAt,
      previousHash: previous,
      hash,
      number: item.number,
      amount: item.amount,
    } satisfies InvoiceAuditRecord;
  };
  const recordInvoice = async (item: MoneyItem, recurringSourceId?: string) => {
    const prior = editing ? seed : undefined;
    const available = prior ? applyStock(data.products, prior.lines, 1) : data.products;
    const unavailable = insufficientProduct(available, item.lines || []);
    if (unavailable) {
      alert("Stock insuficiente de " + unavailable.name);
      return;
    }
    const products = applyStock(available, item.lines, -1);
    const delta = new Map<string, number>();
    for (const l of prior?.lines || [])
      if (l.productId) delta.set(l.productId, (delta.get(l.productId) || 0) + l.quantity);
    for (const l of item.lines || [])
      if (l.productId) delta.set(l.productId, (delta.get(l.productId) || 0) - l.quantity);
    const movements: StockMovement[] = Array.from(delta)
      .filter(([pid, q]) => q !== 0 && products.some((p) => p.id === pid && !p.unlimited))
      .map(([productId, quantity]) => ({
        id: id(),
        productId,
        quantity,
        date: new Date().toISOString(),
        reason: prior ? "adjustment" : "invoice",
        invoiceId: item.id,
      }));
    const audit = await createAudit(item, prior ? "edicion" : "alta");
    const existing = data.money.map((m) =>
      m.id === recurringSourceId && m.recurrence
        ? { ...m, nextIssueDate: nextRecurringDate(m.nextIssueDate || m.date, m.recurrence) }
        : m,
    );
    const year = Number(item.date.slice(0, 4));
    const sequence = invoiceSequence(item.number, year);
    const invoice = {
      ...prior,
      ...item,
      currency: prior?.currency || data.preferences.currency,
      paidAmount: 0,
    };
    const projects = invoice.projectId
      ? data.projects.map((p) => (p.id === invoice.projectId ? { ...p, invoiceId: invoice.id } : p))
      : data.projects;
    save({
      ...data,
      projects,
      products,
      stockMovements: [...movements, ...data.stockMovements],
      invoiceAudit: [audit, ...data.invoiceAudit],
      preferences: {
        ...data.preferences,
        invoiceCounters: {
          ...data.preferences.invoiceCounters,
          [year]: Math.max(sequence, data.preferences.invoiceCounters?.[year] || 0),
        },
      },
      money: prior ? existing.map((x) => (x.id === prior.id ? invoice : x)) : [invoice, ...existing],
    });
    if (!recurringSourceId) setTab("Facturas");
    close();
  };
  const deleteMovement = async (item: MoneyItem) => {
    if (item.type === "expense") {
      if (confirm("¿Eliminar este gasto?"))
        save({ ...data, money: data.money.filter((m) => m.id !== item.id) });
      return;
    }
    if (
      item.status === "cancelled" ||
      !confirm("¿Anular esta factura? Se conservará el registro y se restaurará el stock.")
    )
      return;
    const products = applyStock(data.products || [], item.lines || [], 1),
      reversals: StockMovement[] = (item.lines || [])
        .filter((line) => products.some((p) => p.id === line.productId && !p.unlimited))
        .map((line) => ({
          id: id(),
          productId: line.productId!,
          quantity: line.quantity,
          date: new Date().toISOString(),
          reason: "invoice-cancelled",
          invoiceId: item.id,
        })),
      audit = await createAudit(item, "anulacion");
    save({
      ...data,
      products,
      stockMovements: [...reversals, ...(data.stockMovements || [])],
      invoiceAudit: [audit, ...(data.invoiceAudit || [])],
      money: data.money.map((m) =>
        m.id === item.id ? { ...m, status: "cancelled", cancelledAt: new Date().toISOString() } : m,
      ),
    });
  };
  const emitRecurring = (source: MoneyItem) => {
    if (!source.recurrence) return;
    const date = source.nextIssueDate || nextRecurringDate(source.date, source.recurrence);
    const year = Number(date.slice(0, 4));
    const number = nextInvoiceNumber(data.money, year, data.preferences.invoiceCounters?.[year] || 0);
    if (!confirm("¿Crear el borrador " + number + " con fecha " + date + "?")) return;
    void recordInvoice(
      {
        ...source,
        id: id(),
        number,
        date,
        projectId: undefined,
        dueDate: shiftDue(source, date),
        recurrence: undefined,
        nextIssueDate: undefined,
        status: "draft",
        paid: false,
        paidAmount: 0,
        paidDate: undefined,
        cancelledAt: undefined,
      },
      source.id,
    );
  };
  return (
    <section className="page finance-page">
      <PageTitle kicker="Finanzas" title="Facturación y gastos">
        <div className="ledger-buttons">
          <button onClick={() => open("expense")}>
            <Receipt />
            Nuevo gasto
          </button>
          <button onClick={() => open("invoice")}>
            <Plus />
            {access.billing ? "Nueva factura" : "Nueva factura · Suscripción"}
          </button>
        </div>
      </PageTitle>
      <FinancePanel
        key={tab}
        items={data.money}
        day={day}
        tab={tab}
        switchTab={setTab}
        money={money}
        edit={(x, duplicate) => open(x.type, x, duplicate)}
        remove={(x) => (x.type === "invoice" && !access.billing ? locked() : deleteMovement(x))}
        print={(x) => printInvoice(x, data.profile)}
        emit={access.billing ? emitRecurring : locked}
        collect={access.billing ? setPayment : locked}
        send={(x) => (!access.billing ? locked() : updateItem({ ...x, status: "sent" }))}
        trial={window.freelioFiscal ? setTrial : undefined}
      />
      {trial && window.freelioFiscal && (
        <Modal title="Emisión de prueba · Sin validez fiscal" close={() => setTrial(undefined)}>
          <div className="fiscal-trial panel">
            <b>Borrador · {trial.number} · {trial.client}</b>
            <FiscalBook item={trial} />
          </div>
        </Modal>
      )}
      {payment && (
        <Modal title="Registrar cobro" close={() => setPayment(undefined)}>
          <form className="modal-form" onSubmit={collect}>
            <p>
              {payment.number} · {payment.client}
            </p>
            <p>
              Ya cobrado {money(paid(payment))} de {money(payment.amount)}
            </p>
            <label>
              Importe recibido
              <input
                name="amount"
                type="number"
                autoFocus
                required
                step="0.01"
                min="0.01"
                max={(payment.amount - paid(payment)).toFixed(2)}
                defaultValue={(payment.amount - paid(payment)).toFixed(2)}
              />
            </label>
            <button className="primary-art">Registrar cobro</button>
          </form>
        </Modal>
      )}
      {access.billing && type === "invoice" && (
        <InvoiceEditor
          prefill={prefill}
          data={data}
          number={nextNumber}
          seed={seed}
          editing={editing}
          close={close}
          setDefaults={(invoicePrimary, invoiceAccent) =>
            save({ ...data, preferences: { ...data.preferences, invoicePrimary, invoiceAccent } })
          }
          saveClientScheme={(clientName, invoiceScheme) =>
            save({
              ...data,
              clients: data.clients.map((c) => (c.name === clientName ? { ...c, invoiceScheme } : c)),
            })
          }
          save={(item) => void recordInvoice(item)}
        />
      )}
      {type === "expense" && (
        <Modal title={editing ? "Editar gasto" : "Nuevo gasto"} close={close}>
          <form className="modal-form expense-form" onSubmit={add}>
            <label>
              Concepto
              <input
                required
                autoFocus
                value={f.concept}
                onChange={(e) => setF({ ...f, concept: e.target.value })}
              />
            </label>
            <div className="profile-numbers">
              <label>
                Proveedor
                <input value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} />
              </label>
              <label>
                NIF proveedor
                <input
                  value={f.providerTaxId}
                  onChange={(e) => setF({ ...f, providerTaxId: e.target.value })}
                />
              </label>
            </div>
            <fieldset className="expense-categories">
              <legend>Categoría</legend>
              {categories.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === f.category}
                  onClick={() => setF({ ...f, category: name })}
                >
                  <i style={{ background: categoryColor(name) }} />
                  {name}
                </button>
              ))}
            </fieldset>
            <div className="profile-numbers">
              <label>
                Base imponible
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={editableNumber(f.baseAmount)}
                  onChange={(e) => setF({ ...f, baseAmount: +e.target.value })}
                />
              </label>
              <label>
                IVA (%)
                <input
                  type="number"
                  min="0"
                  value={f.tax}
                  onChange={(e) => setF({ ...f, tax: +e.target.value })}
                />
              </label>
            </div>
            <label>
              IVA deducible (%)
              <input
                type="number"
                min="0"
                max="100"
                value={f.deductibleTax}
                onChange={(e) => setF({ ...f, deductibleTax: +e.target.value })}
              />
            </label>
            <div className="profile-numbers">
              <label>
                Fecha
                <input
                  type="date"
                  required
                  value={f.date}
                  onChange={(e) => setF({ ...f, date: e.target.value })}
                />
              </label>
              <label>
                Método de pago
                <select
                  value={f.paymentMethod}
                  onChange={(e) => setF({ ...f, paymentMethod: e.target.value })}
                >
                  <option>Transferencia</option>
                  <option>Tarjeta</option>
                  <option>Domiciliación</option>
                  <option>Efectivo</option>
                </select>
              </label>
            </div>
            <label className="stock-unlimited">
              <input
                type="checkbox"
                checked={f.paid}
                onChange={(e) => setF({ ...f, paid: e.target.checked })}
              />{" "}
              Ya pagado
            </label>
            <label
              className="receipt-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void attach(e.dataTransfer.files[0]);
              }}
            >
              {uploading
                ? "Leyendo…"
                : f.attachment
                  ? "Justificante adjunto · Cambiar"
                  : "Arrastra o elige un justificante"}
              <small>JPG, PNG, WebP o PDF · Máximo 1 MB</small>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(e) => void attach(e.target.files?.[0])}
              />
            </label>
            {f.attachment && (
              <button type="button" onClick={() => setF({ ...f, attachment: "" })}>
                Quitar justificante
              </button>
            )}
            <details>
              <summary>Notas</summary>
              <textarea
                aria-label="Notas"
                value={f.notes}
                onChange={(e) => setF({ ...f, notes: e.target.value })}
              />
            </details>
            <button disabled={uploading} className="primary-art">
              Guardar gasto · {money(f.baseAmount * (1 + f.tax / 100))}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
