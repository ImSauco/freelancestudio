import { useCreateGuard } from "../PlanUI";
import { Modal, PageTitle } from "../SharedUI";
import { labels, state } from "../ledger";
import { matchText, clientDetails, updateClient } from "../directory";
import { FormEvent, useState } from "react";
import { COLORS, createId as id } from "../dataModel";
import type { AppData, Client } from "../types";
import { ChevronRight, FileText, Pencil, Plus, Trash2, Users } from "lucide-react";
import type { InvoiceStart } from "../workspace/navigation";
import { moneyFormatter } from "../format";
import { useDocuments } from "../services/useDocuments";
export function Clients({
  data,
  save,
  create,
  invoice,
  hours: openHours,
}: {
  hours: (id: string) => void;
  invoice: (value: InvoiceStart) => void;
  create: boolean;
  data: AppData;
  save: (d: AppData) => void;
}) {
  const { printInvoice } = useDocuments(data.preferences.currency);

  const money = moneyFormatter(data.preferences.currency);

  const empty = {
      id: "",
      name: "",
      email: "",
      taxId: "",
      address: "",
      phone: "",
      notes: "",
      paymentTerms: 30,
      color: COLORS[0],
    },
    [open, setOpen] = useState(create),
    [f, setF] = useState(() =>
      create ? { ...empty, id: id(), color: COLORS[data.clients.length % COLORS.length] } : empty,
    ),
    [editing, setEditing] = useState(false);
  const allow = useCreateGuard(data);
  const edit = (client?: Client) => {
    if (!client && !allow("clients")) return;
    setF(
      client
        ? { ...empty, ...client }
        : { ...empty, id: id(), color: COLORS[data.clients.length % COLORS.length] },
    );
    setEditing(!!client);
    setOpen(true);
  };
  const [selected, select] = useState(""),
    [query, search] = useState(""),
    [filter, setFilter] = useState(""),
    [tab, setTab] = useState("Resumen");
  const rows = data.clients.map((c) => clientDetails(data, c));
  const current = rows.find((row) => row.c.id === selected);
  const visible = rows.filter(
    ({ c, pending, projects, bags }) =>
      matchText([c.name, c.taxId, c.email, c.phone].join(" "), query) &&
      (!filter ||
        (filter === "pending"
          ? pending > 0
          : filter === "projects"
            ? projects.some((p) => p.status === "active")
            : bags.length > 0)),
  );
  const add = (e: FormEvent) => {
    e.preventDefault();
    const client = { ...f, name: f.name.trim() };
    if (
      !client.name ||
      data.clients.some(
        (c) => c.id !== client.id && c.name.trim().toLowerCase() === client.name.toLowerCase(),
      )
    ) {
      alert("Escribe un nombre de cliente único.");
      return;
    }
    save(updateClient(data, client));
    setOpen(false);
    setF(empty);
    select(client.id);
    setTab("Resumen");
  };
  const removeClient = (client: Client) => {
    if (current?.bags.length || current?.projects.length || current?.invoices.length) {
      alert(
        "Este cliente tiene facturas, proyectos o bolsas vinculadas. Se conserva para mantener su historial.",
      );
      return;
    }
    if (confirm("¿Eliminar a " + client.name + "?")) {
      save({ ...data, clients: data.clients.filter((c) => c.id !== client.id) });
      select("");
    }
  };
  const hours = (value: number) =>
    (value / 3600).toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " h";
  return (
    <section className="page directory">
      {current ? (
        <div>
          <button className="dir-back" onClick={() => select("")}>
            ← Todos los clientes
          </button>
          <PageTitle kicker="Ficha de cliente" title={current.c.name}>
            <div className="ledger-buttons">
              <button title="Eliminar cliente" onClick={() => removeClient(current.c)}>
                <Trash2 />
              </button>
              <button onClick={() => edit(current.c)}>
                <Pencil />
                Editar
              </button>
              <button onClick={() => invoice({ client: current.c })}>
                <Plus />
                Nueva factura
              </button>
            </div>
          </PageTitle>
          <div className="ledger-stats">
            <article>
              Facturado<strong>{money(current.billed)}</strong>
            </article>
            <article>
              Horas disponibles<strong>{hours(current.remaining)}</strong>
            </article>
            <article>
              Por cobrar<strong>{money(current.pending)}</strong>
            </article>
          </div>
          <div className="ledger-tabs">
            {["Resumen", "Facturas", "Proyectos", "Horas", "Notas"].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          <div className="dir-sheet">
            {tab === "Resumen" && (
              <div className="dir-contact">
                <div>
                  <h2>Contacto</h2>
                  <p>{current.c.email || "Sin correo electrónico"}</p>
                  <p>{current.c.phone || "Sin teléfono"}</p>
                </div>
                <div>
                  <h2>Datos de facturación</h2>
                  <p>{current.c.taxId || "Sin NIF / CIF"}</p>
                  <p>{current.c.address || "Sin dirección fiscal"}</p>
                  <p>Plazo de pago · {current.c.paymentTerms ?? 30} días</p>
                </div>
                <div>
                  <h2>Actividad</h2>
                  {[
                    ["Facturas", current.invoices.length],
                    ["Proyectos", current.projects.length],
                    ["Horas", hours(current.remaining)],
                  ].map(([label, count]) => (
                    <button key={label} onClick={() => setTab(String(label))}>
                      {label} · {count} <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {tab === "Facturas" &&
              (current.invoices.length ? (
                current.invoices.map((x) => (
                  <div key={x.id} className="dir-line">
                    <span>
                      <b>{x.number || x.concept}</b>
                      <small>
                        {x.date.split("-").reverse().join("/")} ·{" "}
                        {labels[state(x, new Date().toLocaleDateString("sv-SE"))]}
                      </small>
                    </span>
                    <strong>{money(x.amount, x.currency)}</strong>
                    <button title="Imprimir o guardar PDF" onClick={() => printInvoice(x, data.profile)}>
                      <FileText size={18} />
                    </button>
                  </div>
                ))
              ) : (
                <p>Aún no hay facturas para este cliente.</p>
              ))}
            {tab === "Proyectos" &&
              (current.projects.length ? (
                current.projects.map((p) => (
                  <div key={p.id} className="dir-line">
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {{ proposal: "Propuesta", active: "Activo", done: "Finalizado" }[p.status]} ·{" "}
                        {p.deadline}
                      </small>
                    </span>
                    <strong>{money(p.price)}</strong>
                  </div>
                ))
              ) : (
                <p>Sin proyectos vinculados.</p>
              ))}
            {tab === "Horas" && (
              <button onClick={() => openHours(current.c.id)}>Nueva bolsa para este cliente</button>
            )}
            {tab === "Horas" &&
              (current.bags.length ? (
                current.bags.map((b) => (
                  <div key={b.id} className="dir-line">
                    <span>
                      <b>{b.name}</b>
                      <small>
                        {hours(b.used)} de {hours(b.total)} utilizadas
                      </small>
                    </span>
                    <strong>{hours(Math.max(0, b.total - b.used))} libres</strong>
                  </div>
                ))
              ) : (
                <p>Sin bolsas de horas contratadas.</p>
              ))}
            {tab === "Notas" && (
              <>
                <p style={{ whiteSpace: "pre-wrap" }}>
                  {current.c.notes || "Guarda aquí preferencias y acuerdos del cliente."}
                </p>
                <button onClick={() => edit(current.c)}>Editar notas</button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          <PageTitle kicker="Negocio" title="Clientes">
            <div className="ledger-buttons">
              <button onClick={() => edit()}>
                <Plus />
                Nuevo cliente
              </button>
            </div>
          </PageTitle>
          <div className="ledger-stats">
            <article>
              Clientes<strong>{rows.length}</strong>
            </article>
            <article>
              Facturado<strong>{money(rows.reduce((s, r) => s + r.billed, 0))}</strong>
            </article>
            <article>
              Por cobrar<strong>{money(rows.reduce((s, r) => s + r.pending, 0))}</strong>
            </article>
          </div>
          <div className="dir-tools">
            <input
              type="search"
              aria-label="Buscar clientes"
              placeholder="Nombre, NIF, correo o teléfono"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="Filtrar clientes" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">Todos los clientes</option>
              <option value="pending">Con cobros pendientes</option>
              <option value="projects">Con proyectos activos</option>
              <option value="hours">Con bolsas de horas</option>
            </select>
            <small>
              {visible.length} de {rows.length}
            </small>
          </div>
          <div className="dir-grid">
            {visible.map(({ c, pending, billed, projects, remaining }) => (
              <button
                key={c.id}
                className="client-tile"
                onClick={() => {
                  select(c.id);
                  setTab("Resumen");
                }}
              >
                <span className="dir-name">
                  <i style={{ background: c.color }}>{c.name[0]}</i>
                  <span>
                    <b>{c.name}</b>
                    <small>{c.email || c.phone || c.taxId || "Sin contacto"}</small>
                  </span>
                  <ChevronRight />
                </span>
                <span className="dir-data">
                  <span>
                    Facturado<b>{money(billed)}</b>
                  </span>
                  <span>
                    Por cobrar<b>{money(pending)}</b>
                  </span>
                </span>
                <small>
                  {projects.length} proyectos · {hours(remaining)} disponibles
                </small>
              </button>
            ))}
          </div>
          {!visible.length && (
            <div className="dir-empty">
              <Users />
              <h2>{rows.length ? "Sin coincidencias" : "Añade tu primer cliente"}</h2>
              {rows.length ? (
                <button
                  onClick={() => {
                    search("");
                    setFilter("");
                  }}
                >
                  Limpiar filtros
                </button>
              ) : (
                <>
                  <p>Consulta sus proyectos, facturas, horas y notas desde una sola ficha.</p>
                  <button onClick={() => edit()}>Añadir cliente</button>
                </>
              )}
            </div>
          )}
        </>
      )}
      {open && (
        <Modal title={editing ? "Editar cliente" : "Nuevo cliente"} close={() => setOpen(false)}>
          <form className="modal-form" onSubmit={add}>
            <label>
              Nombre o empresa
              <input
                required
                autoFocus
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </label>
            <div className="profile-numbers">
              <label>
                NIF / CIF
                <input value={f.taxId} onChange={(e) => setF({ ...f, taxId: e.target.value })} />
              </label>
              <label>
                Teléfono
                <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
              </label>
            </div>
            <label>
              Dirección fiscal
              <input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
            </label>
            <label>
              Email
              <input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </label>
            <label>
              Plazo de pago habitual (días)
              <input
                type="number"
                min="0"
                value={f.paymentTerms}
                onChange={(e) => setF({ ...f, paymentTerms: +e.target.value })}
              />
            </label>
            <label>
              Notas CRM
              <textarea
                value={f.notes}
                onChange={(e) => setF({ ...f, notes: e.target.value })}
                placeholder="Preferencias, acuerdos, contexto…"
              />
            </label>
            <button className="primary-art">Guardar cliente</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
