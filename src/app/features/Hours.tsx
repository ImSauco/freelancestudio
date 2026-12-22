import { useCreateGuard } from "../PlanUI";
import { Modal, PageTitle } from "../SharedUI";
import { changeClock, recordSession, removeSession, toggleWorkday, localDay } from "../timeTracking";
import { FormEvent, useState } from "react";
import { COLORS, createId as id } from "../dataModel";
import type { AppData, Bag, Session, WorkdayRecord } from "../types";
import { Clock3, Pause, Pencil, Play, Plus, Square, TimerReset, Trash2, Users } from "lucide-react";
import { hms, editableNumber } from "../format";
import { usePlatform } from "../platform";
export function HoursEditor({
  data,
  save,
  clientId,
  createClient,
  createManual,
}: {
  createManual: boolean;
  clientId: string;
  createClient: () => void;
  data: AppData;
  save: (d: AppData) => void;
}) {
  const empty = { name: "", clientId, hours: 10, addHours: 0 };
  const [open, setOpen] = useState(!!clientId);
  const [editingId, setEditingId] = useState<string>();
  const [form, setForm] = useState(empty);
  const allow = useCreateGuard(data);
  const openCreate = () => {
    if (!allow("bags")) return;
    if (!data.clients.length) {
      alert("Primero debes registrar el cliente en la sección Clientes.");
      return;
    }
    setEditingId(undefined);
    setForm({ ...empty, clientId: data.clients[0].id });
    setOpen(true);
  };
  const openEdit = (b: Bag) => {
    setEditingId(b.id);
    setForm({
      name: b.name,
      clientId: b.clientId || data.clients.find((c) => c.name === b.client)?.id || "",
      hours: +(b.total / 3600).toFixed(2),
      addHours: 0,
    });
    setOpen(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const client = data.clients.find((c) => c.id === form.clientId);
    if (!client) {
      alert("Selecciona un cliente registrado.");
      return;
    }
    if (!form.name.trim()) return;
    const current = data.bags.find((b) => b.id === editingId),
      total = Math.round((form.hours + Math.max(0, form.addHours)) * 3600);
    if (total < (current?.used || 0)) {
      alert("Las horas contratadas no pueden ser inferiores a las horas ya utilizadas.");
      return;
    }
    const bag: Bag = current
      ? { ...current, name: form.name.trim(), clientId: client.id, client: client.name, total }
      : {
          id: id(),
          name: form.name.trim(),
          clientId: client.id,
          client: client.name,
          color: COLORS[data.bags.length % COLORS.length],
          total,
          used: 0,
          running: false,
        };
    save({
      ...data,
      bags: current ? data.bags.map((b) => (b.id === current.id ? bag : b)) : [...data.bags, bag],
    });
    setOpen(false);
  };
  const remove = (b: Bag) => {
    if (confirm(`¿Eliminar la bolsa "${b.name}" y todo su historial de sesiones?`))
      save({
        ...data,
        bags: data.bags.filter((x) => x.id !== b.id),
        sessions: data.sessions.filter((s) => s.bagId !== b.id),
      });
  };
  const [manual, setManual] = useState(() =>
      createManual ? data.bags.find((b) => !b.running && b.used < b.total)?.id || "" : "",
    ),
    [note, setNote] = useState<Session>(),
    [filter, setFilter] = useState(""),
    [limit, setLimit] = useState(12);
  const available = data.bags.filter((b) => !b.running && b.used < b.total);
  const sessions = data.sessions
    .filter((s) => !filter || s.bagId === filter)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const addManual = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const seconds = Number(values.get("hours")) * 3600 + Number(values.get("minutes")) * 60;
    const entry = {
      id: id(),
      bagId: manual,
      date: new Date(values.get("date") + "T12:00:00").toISOString(),
      seconds,
      note: String(values.get("note")).trim() || "Registro manual",
    };
    const next = recordSession(data, entry);
    if (next === data) {
      alert("Indica una duración positiva que no supere el saldo de la bolsa.");
      return;
    }
    save(next);
    setManual("");
    setFilter("");
    setLimit(12);
  };
  const toggle = (b: Bag) => save(changeClock(data, b.id, b.running ? "pause" : "start"));
  const active = data.bags.find((b) => b.running);
  return (
    <section className="page time-page">
      <PageTitle kicker="Trabajo" title="Control de tiempo">
        <div className="ledger-buttons">
          {available.length > 0 && (
            <button onClick={() => setManual(available[0].id)}>
              <Pencil />
              Registro manual
            </button>
          )}
          {data.clients.length ? (
            <button onClick={() => openCreate()}>
              <Plus />
              Nueva bolsa
            </button>
          ) : (
            <button onClick={createClient}>
              <Users />
              Nuevo cliente
            </button>
          )}
        </div>
      </PageTitle>
      <WorkdayPanel data={data} save={save} />
      <div className="time-heading">
        <h2>Bolsas de horas</h2>
        <small>{data.bags.length} en total</small>
      </div>
      <p className="time-hint">
        La jornada y las bolsas se miden por separado. Al cambiar de bolsa se guarda la sesión anterior.
      </p>
      {!data.bags.length && (
        <div className="dir-empty">
          <Clock3 />
          <h2>Registra el tiempo de tus proyectos</h2>
          <p>
            {data.clients.length
              ? "Crea una bolsa con las horas contratadas por tu cliente."
              : "Añade un cliente para asignarle su primera bolsa de horas."}
          </p>
          <button onClick={() => (data.clients.length ? openCreate() : createClient())}>
            {data.clients.length ? "Crear primera bolsa" : "Añadir cliente"}
          </button>
        </div>
      )}
      <div className="time-grid">
        {data.bags.map((b) => {
          const remaining = Math.max(0, b.total - b.used),
            low = remaining <= b.total * 0.2;
          return (
            <article className={b.running ? "tracking" : ""} key={b.id}>
              <div className="time-heading">
                <span>{b.client}</span>
                <button title="Editar o añadir horas" disabled={b.running} onClick={() => openEdit(b)}>
                  <Pencil />
                </button>
                <button title="Eliminar bolsa" disabled={b.running} onClick={() => remove(b)}>
                  <Trash2 />
                </button>
              </div>
              <h3>{b.name}</h3>
              <strong>{hms(remaining)}</strong>
              <small className={low ? "time-low" : ""}>
                {!remaining ? "Agotada" : low ? "Saldo bajo · 20 % o menos" : "Tiempo restante"}
              </small>
              <progress aria-label="Tiempo utilizado" value={b.used} max={b.total || 1} />
              <div className="time-heading">
                <small>{hms(b.used)} usadas</small>
                <small>{hms(b.total)} total</small>
              </div>
              <div className="time-buttons">
                {!remaining ? (
                  <button onClick={() => openEdit(b)}>Ampliar bolsa</button>
                ) : (
                  <button onClick={() => toggle(b)}>
                    {b.running ? <Pause /> : <Play />}
                    {b.running
                      ? "Pausar"
                      : b.paused
                        ? "Reanudar"
                        : active
                          ? "Cambiar a esta bolsa"
                          : "Iniciar contador"}
                  </button>
                )}
                {b.running || b.paused ? (
                  <button title="Finalizar contador" onClick={() => save(changeClock(data, b.id, "stop"))}>
                    <Square />
                  </button>
                ) : (
                  remaining > 0 && (
                    <button title="Añadir tiempo manualmente" onClick={() => setManual(b.id)}>
                      <Plus />
                    </button>
                  )
                )}
              </div>
            </article>
          );
        })}
      </div>
      <div className="time-history">
        <div className="time-heading">
          <h2>Historial de sesiones</h2>
          <select
            aria-label="Filtrar por bolsa"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setLimit(12);
            }}
          >
            <option value="">Todas las bolsas</option>
            {data.bags.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · {b.client}
              </option>
            ))}
          </select>
        </div>
        {!sessions.length && <p>Las sesiones aparecerán aquí al pausar o detener el contador.</p>}
        {sessions.slice(0, limit).map((s) => {
          const b = data.bags.find((x) => x.id === s.bagId);
          return (
            <div key={s.id} className="time-row">
              <div>
                <b>
                  {b?.name} · {b?.client}
                </b>
                <small>
                  {new Date(s.date).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                  {s.note}
                </small>
              </div>
              <strong>{hms(s.seconds)}</strong>
              <button title="Editar nota" onClick={() => setNote(s)}>
                <Pencil />
              </button>
              <button
                title="Eliminar sesión y devolver tiempo"
                disabled={b?.running}
                onClick={() => {
                  if (confirm("¿Eliminar la sesión y devolver el tiempo a la bolsa?"))
                    save(removeSession(data, s.id));
                }}
              >
                <Trash2 />
              </button>
            </div>
          );
        })}
        {sessions.length > limit && <button onClick={() => setLimit(limit + 12)}>Ver más sesiones</button>}
      </div>
      {manual && (
        <Modal title="Registro manual" close={() => setManual("")}>
          <form className="modal-form" onSubmit={addManual}>
            <label>
              Bolsa
              <select value={manual} onChange={(e) => setManual(e.target.value)}>
                {available.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} · {b.client} · {hms(b.total - b.used)} disponibles
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fecha
              <input type="date" name="date" required defaultValue={localDay()} max={localDay()} />
            </label>
            <div className="profile-numbers">
              <label>
                Horas
                <input name="hours" type="number" min="0" defaultValue="0" />
              </label>
              <label>
                Minutos
                <input name="minutes" type="number" min="0" max="59" defaultValue="30" />
              </label>
            </div>
            <label>
              Descripción
              <input name="note" placeholder="Trabajo realizado" />
            </label>
            <button className="primary-art">Guardar sesión</button>
          </form>
        </Modal>
      )}
      {note && (
        <Modal title="Editar nota" close={() => setNote(undefined)}>
          <form
            className="modal-form"
            onSubmit={(e) => {
              e.preventDefault();
              save({ ...data, sessions: data.sessions.map((s) => (s.id === note.id ? note : s)) });
              setNote(undefined);
            }}
          >
            <label>
              Trabajo realizado
              <input
                autoFocus
                required
                value={note.note}
                onChange={(e) => setNote({ ...note, note: e.target.value })}
              />
            </label>
            <button className="primary-art">Guardar nota</button>
          </form>
        </Modal>
      )}
      {open && (
        <Modal title={editingId ? "Editar bolsa" : "Nueva bolsa"} close={() => setOpen(false)}>
          <form onSubmit={submit} className="modal-form">
            <label>
              Proyecto
              <input
                required
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              Cliente
              <select
                disabled={!!data.bags.find((b) => b.id === editingId)?.projectId}
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="" disabled>
                  Selecciona un cliente
                </option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Horas contratadas
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={form.hours}
                onChange={(e) => setForm({ ...form, hours: +e.target.value })}
              />
            </label>
            {editingId && (
              <label>
                Añadir horas compradas
                <input
                  type="number"
                  min="0"
                  step="0.25"
                  value={form.addHours}
                  onChange={(e) => setForm({ ...form, addHours: +e.target.value })}
                />
              </label>
            )}
            <button className="primary-art">{editingId ? "Guardar cambios" : "Crear bolsa"}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

function WorkdayPanel({ data, save }: { data: AppData; save: (d: AppData) => void }) {
  const { requestNotifications } = usePlatform();

  const w = data.workday,
    remaining = w.targetSeconds - w.elapsed,
    overtime = Math.max(0, -remaining),
    progress = Math.min(100, (w.elapsed / w.targetSeconds) * 100);
  const [hours, setHours] = useState(Math.floor(w.targetSeconds / 3600));
  const [minutes, setMinutes] = useState(Math.round((w.targetSeconds % 3600) / 60));
  const start = () => {
    if (!w.running) requestNotifications();
    save(toggleWorkday(data));
  };
  const program = () => {
    if (
      hours > 23 ||
      minutes > 59 ||
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      hours < 0 ||
      minutes < 0
    ) {
      alert("Revisa las horas y los minutos.");
      return;
    }
    const target = (Math.max(0, hours) * 60 + Math.max(0, minutes)) * 60;
    if (target < 1800) {
      alert("La jornada debe durar al menos 30 minutos");
      return;
    }
    save({
      ...data,
      preferences: { ...data.preferences, workdayHours: target / 3600 },
      workday: { ...w, targetSeconds: target, warningSent: false },
    });
  };
  const finish = () => {
    if (w.elapsed < 1) return;
    if (
      !confirm(
        `Vas a cerrar la jornada con ${hms(w.elapsed)} trabajadas.${overtime ? ` Has hecho ${hms(overtime)} extra.` : ""}`,
      )
    )
      return;
    const record: WorkdayRecord = {
      id: id(),
      date: localDay(),
      seconds: w.elapsed,
      targetSeconds: w.targetSeconds,
      overtime,
    };
    save({
      ...data,
      workdayRecords: [record, ...data.workdayRecords],
      workday: { running: false, elapsed: 0, targetSeconds: w.targetSeconds, warningSent: false },
    });
  };
  const now = new Date(),
    day = now.getDay() || 7,
    monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(now.getDate() - day + 1);
  const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = localDay(d),
        records = data.workdayRecords.filter((r) => r.date === key);
      if (key === localDay(now) && (w.elapsed || w.running))
        records.push({
          id: "current",
          date: key,
          seconds: w.elapsed,
          targetSeconds: w.targetSeconds,
          overtime,
        });
      return {
        key,
        label: d.toLocaleDateString("es-ES", { weekday: "short", day: "2-digit" }),
        seconds: records.reduce((a, r) => a + r.seconds, 0),
        target: records.reduce((a, r) => a + r.targetSeconds, 0),
        overtime: records.reduce((a, r) => a + r.overtime, 0),
      };
    }),
    weeklyExtra = week.reduce((a, d) => a + d.overtime, 0),
    weeklyTotal = week.reduce((a, d) => a + d.seconds, 0);
  return (
    <div className="workday-section">
      <article className={`workday-clock ${overtime ? "overtime" : ""}`}>
        <div className="workday-clock-head">
          <span>
            <TimerReset /> Jornada laboral
          </span>
          <i>{w.running ? "En curso" : w.elapsed ? "En pausa" : "Sin iniciar"}</i>
        </div>
        <div className="workday-main">
          <div className="workday-progress" style={{ "--work-progress": `${progress * 3.6}deg` } as any}>
            <div>
              <strong>{hms(w.elapsed)}</strong>
              <small>
                {overtime ? `+ ${hms(overtime)} extra` : `${hms(Math.max(0, remaining))} restantes`}
              </small>
            </div>
          </div>
          <div className="workday-controls">
            <span>Programa tu jornada</span>
            <div>
              <label>
                <input
                  aria-label="Horas de jornada"
                  disabled={w.running || w.elapsed > 0}
                  type="number"
                  min="0"
                  max="23"
                  placeholder="0"
                  value={editableNumber(hours)}
                  onChange={(e) => setHours(+e.target.value)}
                />{" "}
                h
              </label>
              <label>
                <input
                  aria-label="Minutos de jornada"
                  disabled={w.running || w.elapsed > 0}
                  type="number"
                  min="0"
                  max="59"
                  placeholder="0"
                  value={editableNumber(minutes)}
                  onChange={(e) => setMinutes(+e.target.value)}
                />{" "}
                min
              </label>
              <button disabled={w.running || w.elapsed > 0} onClick={program}>
                Aplicar
              </button>
            </div>
            <p>Te avisaremos cuando falten 30 minutos. El contador no se detendrá al llegar al límite.</p>
            <div className="workday-actions">
              <button className="workday-start" onClick={start}>
                {w.running ? <Pause /> : <Play />}
                {w.running ? "Pausar jornada" : w.elapsed ? "Continuar" : "Iniciar jornada"}
              </button>
              <button disabled={!w.elapsed} onClick={finish}>
                Finalizar y registrar
              </button>
            </div>
          </div>
        </div>
      </article>
      <article className="weekly-overtime">
        <div className="weekly-head">
          <div>
            <span>Esta semana</span>
            <b>{hms(weeklyTotal)} trabajadas</b>
          </div>
          <strong>+{hms(weeklyExtra)} extra</strong>
        </div>
        <div className="weekly-table">
          <div className="weekly-row weekly-labels">
            <span>Día</span>
            <span>Jornada</span>
            <span>Trabajado</span>
            <span>Extra</span>
          </div>
          {week.map((d) => (
            <div className="weekly-row" key={d.key}>
              <span>{d.label}</span>
              <span>{d.target ? hms(d.target) : "—"}</span>
              <span>{d.seconds ? hms(d.seconds) : "—"}</span>
              <b className={d.overtime ? "has-extra" : ""}>{d.overtime ? `+${hms(d.overtime)}` : "—"}</b>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
