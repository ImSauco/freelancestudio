import { useCreateGuard } from "../PlanUI";
import { usePlanNotice } from "../PlanUI";
import { access, blockedChange } from "../plans";
import { Modal, PageTitle } from "../SharedUI";
import { kinds, kindOf, normalizeKind, matchText } from "../directory";
import { FormEvent, useRef, useState } from "react";
import { parseCsv, parseSpanishNumber } from "../business";
import { createId as id } from "../dataModel";
import type { AppData, Product, StockMovement } from "../types";
import { BriefcaseBusiness, Clock3, FileText, Plus, Package, Trash2 } from "lucide-react";
import type { InvoiceStart } from "../workspace/navigation";
import { moneyFormatter } from "../format";
export function Products({
  data,
  save,
  invoice,
}: {
  invoice: (value: InvoiceStart) => void;
  data: AppData;
  save: (d: AppData) => Promise<boolean>;
}) {
  const money = moneyFormatter(data.preferences.currency);

  const products = data.products || [];
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const csv = useRef<HTMLInputElement>(null);
  const empty: Product = {
    kind: "physical",
    id: "",
    reference: "",
    name: "",
    activity: "",
    description: "",
    price: 0,
    irpf: 0,
    unlimited: false,
    stock: 0,
  };
  const [draft, setDraft] = useState<Product>(empty);
  const show = usePlanNotice();
  const allow = useCreateGuard(data);
  const open = (product?: Product) => {
    if (!product && !allow("products")) return;
    setDraft(product ? { ...product } : { ...empty, id: id() });
    setEditing(product || null);
    setCreating(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (
      !draft.reference.trim() ||
      !draft.name.trim() ||
      !draft.activity.trim() ||
      !draft.description.trim() ||
      draft.price < 0 ||
      draft.irpf < 0 ||
      (!draft.unlimited && draft.stock < 0)
    )
      return;
    const duplicate = products.some(
      (p) => p.reference.toLowerCase() === draft.reference.trim().toLowerCase() && p.id !== draft.id,
    );
    if (duplicate) {
      alert("Ya existe un producto con esa referencia");
      return;
    }
    const product = {
        ...draft,
        reference: draft.reference.trim(),
        name: draft.name.trim(),
        activity: draft.activity.trim(),
        description: draft.description.trim(),
        stock: draft.unlimited ? 0 : Math.floor(draft.stock),
      },
      difference = editing && !editing.unlimited && !product.unlimited ? product.stock - editing.stock : 0,
      movement: StockMovement | undefined = difference
        ? {
            id: id(),
            productId: product.id,
            quantity: difference,
            date: new Date().toISOString(),
            reason: "adjustment",
          }
        : undefined;
    save({
      ...data,
      stockMovements: movement ? [movement, ...(data.stockMovements || [])] : data.stockMovements,
      products: editing ? products.map((p) => (p.id === product.id ? product : p)) : [product, ...products],
    });
    setCreating(false);
    reset();
  };
  const importProducts = async (file?: File) => {
    if (!file) return;
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) throw new Error("El CSV no contiene productos");
      const key = (value: string) =>
          value
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim()
            .toUpperCase(),
        headers = rows[0].map(key),
        column = (...names: string[]) => headers.findIndex((header) => names.includes(header));
      const reference = column("REFERENCIA", "REF"),
        activity = column("ACTIVIDAD"),
        description = column("DESCRIPCION DEL ELEMENTO", "DESCRIPCION"),
        name = column("NOMBRE"),
        price = column("PRECIO SIN IVA", "PRECIO"),
        irpf = column("IRPF"),
        kindColumn = column("TIPO"),
        stock = column("STOCK", "EXISTENCIAS");
      if (reference < 0 || description < 0 || price < 0)
        throw new Error("Faltan las columnas REFERENCIA, Descripción del elemento o PRECIO SIN IVA");
      const imported = rows
        .slice(1)
        .filter((row) => row[reference]?.trim())
        .map((row) => {
          const full = row[description]?.trim() || "Producto";
          const raw = key(row[kindColumn] || "");
          const kind =
            normalizeKind(raw.toLowerCase()) ||
            normalizeKind(Object.entries(kinds).find(([, label]) => key(label) === raw)?.[0]);
          if (raw && !kind) throw Error("Tipo desconocido: " + raw);
          return {
            id: id(),
            kind,
            reference: row[reference].trim(),
            name: name >= 0 && row[name]?.trim() ? row[name].trim() : full.split(/\r?\n/)[0],
            activity: activity >= 0 ? row[activity]?.trim() || "Sin actividad" : "Sin actividad",
            description: full,
            price: parseSpanishNumber(row[price] || "0"),
            irpf: irpf >= 0 ? parseSpanishNumber(row[irpf] || "0") : 0,
            unlimited: stock < 0 || /ilimitado/i.test(row[stock] || ""),
            stock: stock >= 0 ? Math.max(0, Math.floor(parseSpanishNumber(row[stock] || "0"))) : 0,
          } satisfies Product;
        });
      const merged = [...products];
      imported.forEach((product) => {
        const index = merged.findIndex(
          (current) => current.reference.toLowerCase() === product.reference.toLowerCase(),
        );
        const old = merged[index],
          kind = product.kind ?? old?.kind;
        const unlimited = kind && kind !== "physical" ? true : product.unlimited;
        const next = { ...product, kind, unlimited, stock: unlimited ? 0 : product.stock };
        if (old) merged[index] = { ...next, id: old.id };
        else merged.push(next);
      });
      const next = { ...data, products: merged };
      const reason = blockedChange(data, next, access);
      if (reason) return show(reason);
      if (!(await save(next))) return;
      alert(`${imported.length} productos importados o actualizados`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo importar el CSV");
    }
  };
  const [kind, setKind] = useState(""),
    [availability, setAvailability] = useState("");
  const filtered = products.filter(
    (p) =>
      matchText([p.reference, p.name, p.description, p.activity].join(" "), search) &&
      (!kind || kindOf(p) === kind) &&
      (!availability ||
        (availability === "out"
          ? !p.unlimited && p.stock === 0
          : availability === "low"
            ? !p.unlimited && p.stock > 0 && p.stock <= 5
            : p.unlimited || p.stock > 0)),
  );
  const recentMovements = data.stockMovements
    .filter((m) => !products.some((p) => p.id === m.productId && p.unlimited))
    .slice(0, 12);
  const reset = () => {
    setSearch("");
    setKind("");
    setAvailability("");
  };
  const duplicate = (p: Product) => {
    if (!allow("products")) return;
    setDraft({ ...p, id: id(), reference: "", name: p.name + " · Copia", stock: 0 });
    setEditing(null);
    setCreating(true);
  };
  return (
    <section className="page directory">
      <PageTitle kicker="Catálogo" title="Productos y servicios">
        <div className="ledger-buttons">
          <button onClick={() => csv.current?.click()}>Importar CSV</button>
          <input
            hidden
            ref={csv}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              void importProducts(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button onClick={() => open()}>
            <Plus />
            Añadir al catálogo
          </button>
        </div>
      </PageTitle>
      <div className="ledger-stats">
        <article>
          Referencias<strong>{products.length}</strong>
        </article>
        <article>
          Servicios y tarifas
          <strong>{products.filter((p) => p.kind === "service" || p.kind === "hourly").length}</strong>
        </article>
        <article>
          Stock bajo · 1 a 5 uds.
          <strong>{products.filter((p) => !p.unlimited && p.stock > 0 && p.stock <= 5).length}</strong>
        </article>
        <article>
          Agotados<strong>{products.filter((p) => !p.unlimited && !p.stock).length}</strong>
        </article>
      </div>
      <div className="dir-tools">
        <input
          type="search"
          aria-label="Buscar en el catálogo"
          placeholder="Referencia, nombre o actividad"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Tipo de elemento" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Todos los tipos</option>
          {Object.entries(kinds).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
          <option value="legacy">Sin clasificar</option>
        </select>
        <select
          aria-label="Disponibilidad"
          value={availability}
          onChange={(e) => setAvailability(e.target.value)}
        >
          <option value="">Todo el stock</option>
          <option value="available">Disponible</option>
          <option value="low">Stock bajo</option>
          <option value="out">Agotado</option>
        </select>
        <small>
          {filtered.length} de {products.length}
        </small>
      </div>
      <div className="dir-grid">
        {filtered.map((p) => {
          const k = kindOf(p),
            Icon =
              k === "hourly"
                ? Clock3
                : k === "service"
                  ? BriefcaseBusiness
                  : k === "digital"
                    ? FileText
                    : Package;
          return (
            <article key={p.id} className="catalog-tile">
              <div className="dir-name">
                <i>
                  <Icon />
                </i>
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.reference} · {k === "legacy" ? "Sin clasificar" : kinds[k]}
                  </small>
                </span>
              </div>
              <p>
                {p.activity} · {p.description}
              </p>
              <div className="dir-data">
                <span>
                  Sin IVA · IRPF {p.irpf}%
                  <b>
                    {money(p.price)}
                    {k === "hourly" ? " / h" : ""}
                  </b>
                </span>
                <span>
                  Disponibilidad
                  <b className={!p.unlimited && p.stock <= 5 ? "warn" : ""}>
                    {p.unlimited ? "Ilimitada" : p.stock ? p.stock + " uds." : "Agotado"}
                  </b>
                </span>
              </div>
              <div className="dir-actions">
                <button disabled={!p.unlimited && !p.stock} onClick={() => invoice({ product: p })}>
                  Facturar
                </button>
                <button onClick={() => open(p)}>Editar</button>
                <button onClick={() => duplicate(p)}>Duplicar</button>
                <button
                  title="Eliminar del catálogo"
                  onClick={() => {
                    if (confirm("¿Eliminar " + p.name + " del catálogo?"))
                      save({ ...data, products: products.filter((x) => x.id !== p.id) });
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!filtered.length && (
        <div className="dir-empty">
          <Package />
          <h2>{products.length ? "Sin coincidencias" : "Crea tu catálogo"}</h2>
          {products.length ? (
            <button onClick={reset}>Limpiar filtros</button>
          ) : (
            <>
              <p>Guarda precios y referencias para reutilizarlos en las facturas.</p>
              <button onClick={() => open()}>Añadir producto o servicio</button>
            </>
          )}
        </div>
      )}
      {recentMovements.length > 0 && (
        <div className="panel stock-history">
          <div className="panel-head">
            <span>Últimos movimientos de stock</span>
            <small>{recentMovements.length} movimientos</small>
          </div>
          {recentMovements.map((movement) => {
            const product = products.find((p) => p.id === movement.productId);
            return (
              <div className="stock-movement" key={movement.id}>
                <span>
                  <b>{product?.name || "Producto eliminado"}</b>
                  <small>
                    {movement.reason === "invoice"
                      ? "Venta en factura"
                      : movement.reason === "invoice-cancelled"
                        ? "Factura anulada"
                        : "Ajuste manual"}{" "}
                    · {new Date(movement.date).toLocaleString("es-ES")}
                  </small>
                </span>
                <strong className={movement.quantity < 0 ? "negative" : "positive"}>
                  {movement.quantity > 0 ? "+" : ""}
                  {movement.quantity}
                </strong>
              </div>
            );
          })}
        </div>
      )}
      {creating && (
        <Modal title={editing ? "Editar elemento" : "Añadir al catálogo"} close={() => setCreating(false)}>
          <form className="modal-form product-form" onSubmit={submit}>
            <label>
              Tipo
              <select
                value={kindOf(draft)}
                onChange={(e) => {
                  const kind = normalizeKind(e.target.value);
                  setDraft({ ...draft, kind, unlimited: kind !== "physical" });
                }}
              >
                {kindOf(draft) === "legacy" && <option value="legacy">Sin clasificar</option>}
                {Object.entries(kinds).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="product-form-row">
              <label>
                Referencia
                <input
                  autoFocus
                  required
                  value={draft.reference}
                  onChange={(e) => setDraft({ ...draft, reference: e.target.value })}
                  placeholder="GOM0001"
                />
              </label>
              <label>
                Actividad
                <input
                  required
                  value={draft.activity}
                  onChange={(e) => setDraft({ ...draft, activity: e.target.value })}
                  placeholder="Product designer"
                />
              </label>
            </div>
            <label>
              Nombre
              <input
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Pack Starter"
              />
            </label>
            <label>
              Descripción del elemento
              <textarea
                required
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Pack Starter, servicio o producto…"
              />
            </label>
            <div className="product-form-row">
              <label>
                {draft.kind === "hourly" ? "Precio por hora" : "Precio"} sin IVA ({data.preferences.currency})
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: +e.target.value })}
                />
              </label>
              <label>
                IRPF (%)
                <input
                  required
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={draft.irpf}
                  onChange={(e) => setDraft({ ...draft, irpf: +e.target.value })}
                />
              </label>
            </div>
            {kindOf(draft) === "physical" && (
              <label className="stock-unlimited">
                <input
                  type="checkbox"
                  checked={draft.unlimited}
                  onChange={(e) => setDraft({ ...draft, unlimited: e.target.checked })}
                />{" "}
                Stock ilimitado
              </label>
            )}
            {!draft.unlimited && (
              <label>
                Unidades disponibles
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={draft.stock}
                  onChange={(e) => setDraft({ ...draft, stock: +e.target.value })}
                />
              </label>
            )}
            <button className="primary-art">Guardar en catálogo</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
