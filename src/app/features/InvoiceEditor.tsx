import { shiftDue, lineTotals } from "../services/financials";
import { Dialog } from "../SharedUI";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { applyStock, insufficientProduct, nextInvoiceNumber, nextRecurringDate } from "../business";
import { createId as id } from "../dataModel";
import type { AppData, InvoiceLine, InvoiceScheme, MoneyItem } from "../types";
import { BriefcaseBusiness, Plus, Trash2, X } from "lucide-react";
import type { InvoiceStart } from "../workspace/navigation";
import { editableNumber, moneyFormatter } from "../format";
import { usePlatform } from "../platform";
import { invoiceHtml } from "../services/invoiceHtml";
export function InvoiceEditor({
  prefill,
  seed,
  editing,
  data,
  number,
  close,
  save,
  setDefaults,
  saveClientScheme,
}: {
  prefill?: InvoiceStart;
  seed?: MoneyItem;
  editing: boolean;
  data: AppData;
  number: string;
  close: () => void;
  save: (x: MoneyItem) => void;
  setDefaults: (primary: string, accent: string) => void;
  saveClientScheme: (clientName: string, scheme: InvoiceScheme) => void;
}) {
  const { compressImage } = usePlatform();

  const money = moneyFormatter(data.preferences.currency);

  const products = editing ? applyStock(data.products, seed?.lines, 1) : data.products;
  const [preview, setPreview] = useState(false),
    [custom, setCustom] = useState(false);
  const issueDate = editing && seed ? seed.date : new Date().toLocaleDateString("sv-SE");

  const [client, setClient] = useState(seed?.client ?? "");
  const [clientTaxId, setClientTaxId] = useState(seed?.clientTaxId ?? "");
  const [clientAddress, setClientAddress] = useState(seed?.clientAddress ?? "");
  const [date, setDate] = useState(issueDate);
  const [dueDate, setDueDate] = useState(
    seed ? (editing ? seed.dueDate || issueDate : shiftDue(seed, issueDate)) : issueDate,
  );
  const [notes, setNotes] = useState(seed?.notes ?? "");
  const [recurrence, setRecurrence] = useState<MoneyItem["recurrence"]>(seed?.recurrence);
  const [tax, setTax] = useState(seed?.tax ?? 21);
  const [withholding, setWithholding] = useState(seed?.withholding ?? 0);
  const [discount, setDiscount] = useState(seed?.discount ?? 0);
  const [personalDiscount, setPersonalDiscount] = useState(seed?.personalDiscount ?? 0);
  const [showDiscounts, setShowDiscounts] = useState(!!(seed?.discount || seed?.personalDiscount));
  const [showWithholding, setShowWithholding] = useState(!!seed?.withholding);
  const [lines, setLines] = useState<InvoiceLine[]>(
    seed?.lines?.length
      ? seed.lines
      : seed
        ? [
            {
              id: id(),
              description: seed.concept,
              quantity: 1,
              unitPrice: seed.amount / (1 + (seed.tax || 0) / 100 - (seed.withholding || 0) / 100),
            },
          ]
        : [{ id: id(), description: "", quantity: 1, unitPrice: 0 }],
  );
  const [invoiceNumber, setInvoiceNumber] = useState(editing ? (seed?.number ?? number) : number);
  const [invoiceTitle, setInvoiceTitle] = useState(seed?.invoiceTitle ?? "Factura");
  const [issuerBusiness, setIssuerBusiness] = useState(seed?.issuerBusiness ?? data.profile.business);
  const [issuerName, setIssuerName] = useState(seed?.issuerName ?? data.profile.name);
  const [issuerTaxId, setIssuerTaxId] = useState(seed?.issuerTaxId ?? data.profile.taxId ?? "");
  const [issuerAddress, setIssuerAddress] = useState(
    seed?.issuerAddress ??
      [data.profile.address, data.profile.city, data.profile.phone].filter(Boolean).join("\n"),
  );
  const [issuerLogo, setIssuerLogo] = useState(seed?.issuerLogo ?? data.profile.logo);
  const [primaryColor, setPrimaryColor] = useState(
    seed?.primaryColor ?? data.preferences.invoicePrimary ?? "#6656c9",
  );
  const [accentColor, setAccentColor] = useState(
    seed?.accentColor ?? data.preferences.invoiceAccent ?? "#ed5a45",
  );
  const [defaultsSaved, setDefaultsSaved] = useState(false);
  useEffect(() => {
    document.body.classList.add("invoice-open");
    return () => document.body.classList.remove("invoice-open");
  }, []);
  const chooseClient = (name: string) => {
    setClient(name);
    const c = data.clients.find((x) => x.name === name);
    if (!c) return;
    const s = seed || lines.some((l) => l.productId || l.description.trim()) ? undefined : c.invoiceScheme;
    setClientTaxId(s?.clientTaxId ?? c.taxId ?? "");
    setClientAddress(s?.clientAddress ?? c.address ?? "");
    if (!s) {
      if (!seed)
        setDueDate(
          new Date(Date.parse(date || issueDate) + (c.paymentTerms ?? 0) * 86400000)
            .toISOString()
            .slice(0, 10),
        );
      return;
    }
    setInvoiceTitle(s.title || "Factura");
    setLines((s.lines || []).map((l) => ({ ...l, id: id() })));
    setTax(s.tax ?? 21);
    setWithholding(s.withholding || 0);
    setDiscount(s.discount || 0);
    setPersonalDiscount(s.personalDiscount || 0);
    setShowWithholding(s.showWithholding ?? !!s.withholding);
    setShowDiscounts(s.showDiscounts ?? (!!s.discount || !!s.personalDiscount));
    setDueDate(
      new Date(Date.parse(date || issueDate) + (s.dueDays ?? 0) * 86400000).toISOString().slice(0, 10),
    );
    setNotes(s.notes || "");
    setRecurrence(s.recurrence);
    setIssuerName(s.issuerName ?? data.profile.name);
    setIssuerBusiness(s.issuerBusiness ?? data.profile.business);
    setIssuerTaxId(s.issuerTaxId ?? data.profile.taxId ?? "");
    setIssuerAddress(
      s.issuerAddress ??
        [data.profile.address, data.profile.city, data.profile.phone].filter(Boolean).join("\n"),
    );
    setIssuerLogo(s.issuerLogo ?? data.profile.logo);
    setPrimaryColor(s.primaryColor || data.preferences.invoicePrimary || "#6656c9");
    setAccentColor(s.accentColor || data.preferences.invoiceAccent || "#ed5a45");
  };
  const { subtotal, discountAmount, personalAmount, base, irpf, iva, total } = lineTotals(
    lines,
    tax,
    showDiscounts ? discount : 0,
    showDiscounts ? personalDiscount : 0,
    showWithholding ? withholding : 0,
  );
  const update = (lineId: string, next: Partial<InvoiceLine>) =>
    setLines(lines.map((l) => (l.id === lineId ? { ...l, ...next } : l)));
  const chooseProduct = (lineId: string, productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) {
      update(lineId, { productId: undefined });
      return;
    }
    const otherRates = lines
      .filter((line) => line.id !== lineId && line.productId)
      .map((line) => products.find((p) => p.id === line.productId)?.irpf ?? 0);
    if (otherRates.some((rate) => rate !== product.irpf)) {
      alert(
        "Una factura solo puede aplicar un porcentaje de IRPF. Elige productos con el mismo IRPF o usa una línea libre.",
      );
      return;
    }
    update(lineId, {
      productId: product.id,
      description: product.name + (product.kind === "hourly" ? " (h)" : ""),
      unitPrice: product.price,
    });
    setWithholding(product.irpf);
    setShowWithholding(product.irpf > 0);
  };
  useEffect(() => {
    if (prefill?.client) chooseClient(prefill.client.name);
    if (prefill?.project) {
      const p = prefill.project;
      const c = data.clients.find((item) => item.name === p.client);
      setClient(p.client);
      setClientAddress(c?.address || "");
      setClientTaxId(c?.taxId || "");
      setDueDate(
        new Date(Date.parse(issueDate) + (c?.paymentTerms ?? 30) * 86400000).toISOString().slice(0, 10),
      );
      setLines([{ id: id(), description: p.name, quantity: 1, unitPrice: p.price }]);
    }
    if (prefill?.product) chooseProduct(lines[0].id, prefill.product.id);
  }, []);
  const documentData = (): MoneyItem => ({
    projectId: editing ? seed?.projectId : prefill?.project?.id,
    id: editing ? seed!.id : id(),
    type: "invoice",
    paid: false,
    status: "draft",
    number: invoiceNumber.trim(),
    date,
    dueDate,
    client,
    clientId:
      editing && seed?.client === client && seed.clientId
        ? seed.clientId
        : data.clients.find((c) => c.name === client)?.id,
    clientTaxId,
    clientAddress,
    concept: lines[0]?.description || "",
    lines,
    tax,
    withholding: showWithholding ? withholding : 0,
    discount: showDiscounts ? discount : 0,
    personalDiscount: showDiscounts ? personalDiscount : 0,
    notes,
    recurrence,
    nextIssueDate:
      editing && seed?.recurrence === recurrence && seed?.date === date
        ? seed?.nextIssueDate
        : recurrence
          ? nextRecurringDate(date, recurrence)
          : undefined,
    amount: +total.toFixed(2),
    invoiceTitle,
    issuerName,
    issuerBusiness,
    issuerTaxId,
    issuerAddress,
    issuerLogo,
    primaryColor,
    accentColor,
  });
  const submit = () => {
    if (!client.trim() || !lines.some((l) => l.description.trim() && l.unitPrice > 0)) {
      alert("Añade un cliente y al menos un concepto con precio");
      return;
    }
    if (lines.some((l) => l.quantity <= 0)) {
      alert("Las cantidades deben ser mayores que cero");
      return;
    }
    const unavailable = insufficientProduct(products, lines);
    if (unavailable) {
      alert(`No hay stock suficiente de ${unavailable.name}. Disponible: ${unavailable.stock}`);
      return;
    }
    if (
      !invoiceNumber.trim() ||
      data.money.some(
        (m) => m.type === "invoice" && m.number === invoiceNumber.trim() && (!editing || m.id !== seed?.id),
      )
    ) {
      alert("Indica un número de factura único");
      return;
    }
    if (!date || !dueDate || date > dueDate) {
      alert("Revisa la fecha y el vencimiento");
      return;
    }
    if (
      lines.some((l) => !l.description.trim() || l.unitPrice < 0) ||
      total <= 0 ||
      !Number.isFinite(total)
    ) {
      alert("Revisa los conceptos y el total");
      return;
    }
    save(documentData());
  };
  const storeClientScheme = () => {
    const savedClient = data.clients.find((c) => c.name === client);
    if (!savedClient) {
      alert("Selecciona un cliente guardado antes de guardar el esquema");
      return;
    }
    const dueDays = Math.max(
      0,
      Math.round(
        (new Date(`${dueDate}T12:00:00`).getTime() - new Date(`${date}T12:00:00`).getTime()) / 86400000,
      ),
    );
    saveClientScheme(client, {
      title: invoiceTitle,
      lines: lines.map((l) => ({ ...l, id: id() })),
      tax,
      withholding: showWithholding ? withholding : 0,
      discount: showDiscounts ? discount : 0,
      personalDiscount: showDiscounts ? personalDiscount : 0,
      dueDays,
      notes,
      primaryColor,
      accentColor,
      recurrence,
      issuerName,
      issuerBusiness,
      issuerTaxId,
      issuerAddress,
      issuerLogo,
      clientTaxId,
      clientAddress,
      showWithholding,
      showDiscounts,
    });
    alert(`Esquema completo guardado para ${client}`);
  };
  const uploadLogo = async (file?: File) => {
    if (file)
      try {
        setIssuerLogo(await compressImage(file));
      } catch {
        alert("No se pudo procesar el logotipo");
      }
  };
  return createPortal(
    <Dialog title="Editor de factura" className="invoice-overlay" close={close}>
      <div
        className="invoice-workbench"
        style={{ "--invoice-primary": primaryColor, "--invoice-accent": accentColor } as any}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="bill-bar">
          <button onClick={close} aria-label="Cerrar editor">
            <X />
          </button>
          <button
            onClick={() => {
              setPreview(!preview);
              setCustom(false);
            }}
          >
            {preview ? "Editar" : "Vista previa"}
          </button>
          {!preview && (
            <button aria-expanded={custom} onClick={() => setCustom(!custom)}>
              Diseño
            </button>
          )}
          <strong>Total {money(total)}</strong>
          <button className="bill-save" onClick={submit}>
            {editing ? "Actualizar" : "Guardar borrador"}
          </button>
        </div>
        {custom && (
          <div className="bill-style">
            <label>
              Estructura
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => {
                  setPrimaryColor(e.target.value);
                  setDefaultsSaved(false);
                }}
              />
            </label>
            <label>
              Acento
              <input
                type="color"
                value={accentColor}
                onChange={(e) => {
                  setAccentColor(e.target.value);
                  setDefaultsSaved(false);
                }}
              />
            </label>
            <div className="invoice-logo">
              {issuerLogo ? <img src={issuerLogo} alt="Logo de la empresa" /> : <BriefcaseBusiness />}
              <label>
                {issuerLogo ? "Cambiar logo" : "Añadir logo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => uploadLogo(e.target.files?.[0])}
                />
              </label>
              {issuerLogo && <button onClick={() => setIssuerLogo(undefined)}>Quitar</button>}
            </div>
            <button
              onClick={() => {
                setDefaults(primaryColor, accentColor);
                setDefaultsSaved(true);
              }}
            >
              {defaultsSaved ? "Colores guardados" : "Guardar colores predeterminados"}
            </button>
            <button onClick={storeClientScheme}>Guardar esquema de cliente</button>
          </div>
        )}
        {preview ? (
          <iframe
            className="bill-preview"
            sandbox=""
            title="Vista previa de factura"
            srcDoc={invoiceHtml(documentData(), data.profile, true, data.preferences.currency)}
          />
        ) : (
          <div className="invoice-paper">
            <header className="invoice-paper-head">
              <div className="issuer">
                <input
                  aria-label="Empresa emisora"
                  value={issuerBusiness}
                  onChange={(e) => setIssuerBusiness(e.target.value)}
                  placeholder="Nombre de empresa"
                />
                <input
                  aria-label="Nombre del emisor"
                  className="issuer-person"
                  value={issuerName}
                  onChange={(e) => setIssuerName(e.target.value)}
                  placeholder="Nombre completo"
                />
                <input
                  aria-label="NIF o CIF del emisor"
                  placeholder="NIF / CIF del emisor"
                  value={issuerTaxId}
                  onChange={(e) => setIssuerTaxId(e.target.value)}
                />
                <textarea
                  aria-label="Dirección y teléfono del emisor"
                  placeholder="Dirección, ciudad y teléfono"
                  value={issuerAddress}
                  onChange={(e) => setIssuerAddress(e.target.value)}
                />
              </div>
              <div className="invoice-heading">
                <input
                  aria-label="Título del documento"
                  className="invoice-title-input"
                  value={invoiceTitle}
                  onChange={(e) => setInvoiceTitle(e.target.value)}
                />
                <label>
                  Fecha
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next && date) {
                        setDueDate(shiftDue({ date, dueDate }, next));
                        const year = Number(next.slice(0, 4));
                        if (!editing && year !== Number(date.slice(0, 4)))
                          setInvoiceNumber(
                            nextInvoiceNumber(
                              data.money,
                              year,
                              data.preferences.invoiceCounters?.[year] || 0,
                            ),
                          );
                      }
                      setDate(next);
                    }}
                  />
                </label>
              </div>
            </header>
            <section className="invoice-parties">
              <div>
                <span>A la atención de</span>
                <input
                  aria-label="Nombre o empresa del cliente"
                  readOnly={!!prefill?.project?.client || !!(editing && seed?.projectId && seed.client)}
                  list="invoice-clients"
                  placeholder="Nombre o empresa del cliente"
                  value={client}
                  onChange={(e) => chooseClient(e.target.value)}
                />
                <datalist id="invoice-clients">
                  {data.clients.map((c) => (
                    <option key={c.id}>{c.name}</option>
                  ))}
                </datalist>
                <input
                  aria-label="NIF o CIF del cliente"
                  placeholder="NIF / CIF"
                  value={clientTaxId}
                  onChange={(e) => setClientTaxId(e.target.value)}
                />
                <textarea
                  aria-label="Dirección fiscal del cliente"
                  placeholder="Dirección fiscal"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                />
              </div>
              <div>
                <label>
                  N.º de factura
                  <input
                    readOnly={editing}
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                  />
                </label>
                <label>
                  Fecha de vencimiento
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </label>
              </div>
            </section>
            <section className="invoice-lines">
              <datalist id="catalog-options">
                {products.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.reference}
                  </option>
                ))}
              </datalist>
              <div className="line-head">
                <span>Producto o descripción</span>
                <span>Cantidad</span>
                <span>Precio sin IVA</span>
                <span>Precio total</span>
                <span />
              </div>
              {lines.map((l) => (
                <div className="line-edit" key={l.id}>
                  <div className="invoice-product-field">
                    <select
                      aria-label="Producto del catálogo"
                      value={l.productId || ""}
                      onChange={(e) => chooseProduct(l.id, e.target.value)}
                    >
                      <option value="">Línea libre</option>
                      {products.map((product) => (
                        <option
                          key={product.id}
                          value={product.id}
                          disabled={!product.unlimited && product.stock === 0}
                        >
                          {product.reference} · {product.name} ·{" "}
                          {product.unlimited ? "stock ilimitado" : `${product.stock} uds.`}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label="Descripción del concepto"
                      list="catalog-options"
                      placeholder="Servicio o producto"
                      value={l.description}
                      onChange={(e) => {
                        const value = e.target.value;
                        const product = products.find(
                          (p) => p.name === value || (p.reference && p.reference === value),
                        );
                        if (product) chooseProduct(l.id, product.id);
                        else update(l.id, { description: value, productId: undefined });
                      }}
                    />
                  </div>
                  <input
                    aria-label="Cantidad"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0"
                    value={editableNumber(l.quantity)}
                    onChange={(e) => update(l.id, { quantity: +e.target.value })}
                  />
                  <input
                    aria-label="Precio sin IVA"
                    type="number"
                    min="0"
                    step="0.01"
                    value={editableNumber(l.unitPrice)}
                    placeholder="0,00"
                    onChange={(e) => update(l.id, { unitPrice: +e.target.value })}
                  />
                  <b>{money(l.quantity * l.unitPrice)}</b>
                  <button
                    aria-label="Eliminar línea"
                    onClick={() => setLines(lines.filter((x) => x.id !== l.id))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <button
                className="add-line"
                onClick={() => setLines([...lines, { id: id(), description: "", quantity: 1, unitPrice: 0 }])}
              >
                <Plus /> Añadir línea
              </button>
            </section>
            <section className="invoice-bottom">
              <div className="invoice-options">
                <label>
                  Notas
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Forma de pago, agradecimiento o información adicional…"
                  />
                </label>
                <label>
                  Repetición
                  <select
                    value={recurrence || ""}
                    onChange={(e) => setRecurrence((e.target.value || undefined) as MoneyItem["recurrence"])}
                  >
                    <option value="">No recurrente</option>
                    <option value="monthly">Mensual</option>
                    <option value="quarterly">Trimestral</option>
                    <option value="yearly">Anual</option>
                  </select>
                </label>
              </div>
              <div className="invoice-calcs">
                <p>
                  <span>Subtotal</span>
                  <b>{money(subtotal)}</b>
                </p>
                {showDiscounts ? (
                  <>
                    <p>
                      <label>
                        Descuento plan{" "}
                        <input
                          type="number"
                          min="0"
                          value={discount}
                          onChange={(e) => setDiscount(+e.target.value)}
                        />
                        %
                      </label>
                      <b>-{money(discountAmount)}</b>
                    </p>
                    <p>
                      <label>
                        Descuento personal{" "}
                        <input
                          type="number"
                          min="0"
                          value={personalDiscount}
                          onChange={(e) => setPersonalDiscount(+e.target.value)}
                        />
                        %
                      </label>
                      <b>-{money(personalAmount)}</b>
                    </p>
                    <button
                      className="remove-optional"
                      onClick={() => {
                        setShowDiscounts(false);
                        setDiscount(0);
                        setPersonalDiscount(0);
                      }}
                    >
                      Quitar descuentos
                    </button>
                  </>
                ) : (
                  <button className="add-optional" onClick={() => setShowDiscounts(true)}>
                    <Plus /> Añadir descuentos
                  </button>
                )}
                <p className="base">
                  <span>Base imponible</span>
                  <b>{money(base)}</b>
                </p>
                {showWithholding ? (
                  <>
                    <p>
                      <label>
                        IRPF{" "}
                        <input
                          type="number"
                          min="0"
                          value={withholding}
                          onChange={(e) => setWithholding(+e.target.value)}
                        />
                        %
                      </label>
                      <b>-{money(irpf)}</b>
                    </p>
                    <button
                      className="remove-optional"
                      onClick={() => {
                        setShowWithholding(false);
                        setWithholding(0);
                      }}
                    >
                      Quitar IRPF
                    </button>
                  </>
                ) : (
                  <button className="add-optional" onClick={() => setShowWithholding(true)}>
                    <Plus /> Añadir IRPF
                  </button>
                )}
                <p>
                  <label>
                    IVA <input type="number" value={tax} onChange={(e) => setTax(+e.target.value)} />%
                  </label>
                  <b>{money(iva)}</b>
                </p>
                <p className="grand-total">
                  <span>Total</span>
                  <b>{money(total)}</b>
                </p>
              </div>
            </section>
          </div>
        )}
      </div>
    </Dialog>,
    document.body,
  );
}
