import { dashboardSummary } from "../services/financials";
import { PageTitle } from "../SharedUI";
import type { AppData, View } from "../types";
import {
  ArrowRight,
  Clock3,
  FileText,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  UserRound,
  WalletCards,
} from "lucide-react";
import type { Shortcut } from "../workspace/navigation";
import { hms, moneyFormatter } from "../format";
export function Dashboard({
  data,
  go,
  create,
}: {
  data: AppData;
  go: (v: View) => void;
  create: (action: Shortcut) => void;
}) {
  const money = moneyFormatter(data.preferences.currency);

  const now = new Date();
  const { billed, expenses, outstanding, pending, tasks, goal, percent, monthPending } = dashboardSummary(
    data,
    now,
  );
  const metrics = [
    { label: "Facturado", value: billed, Icon: FileText },
    { label: "Pendiente del mes", value: monthPending, Icon: WalletCards },
    { label: "Gastos", value: expenses, Icon: Receipt },
    { label: "Balance", value: billed - expenses, Icon: TrendingUp },
  ];
  return (
    <section className="page overview">
      <PageTitle
        kicker={now.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}
        title={"Hola, " + data.profile.name.trim().split(" ")[0]}
      >
        <div className="shortcuts">
          <button onClick={() => create("invoice")}>
            <Plus />
            Nueva factura
          </button>
          <button onClick={() => create("expense")}>
            <Receipt />
            Gasto
          </button>
          <button onClick={() => create("client")}>
            <UserRound />
            Cliente
          </button>
        </div>
      </PageTitle>
      <div className="overview-stats">
        {metrics.map(({ label, value, Icon }) => (
          <article key={label}>
            <span>
              <Icon />
              {label}
            </span>
            <strong>{money(value)}</strong>
          </article>
        ))}
      </div>
      <div className="overview-grid">
        <article className="goal-strip">
          <h2>
            <Target />
            Objetivo mensual <b>{goal > 0 ? percent + "%" : "Sin objetivo"}</b>
          </h2>
          <progress max={100} value={percent} aria-label="Objetivo mensual" />
          <span>
            {money(billed)} facturados{goal > 0 ? " de " + money(goal) : ""}
          </span>
        </article>
        <button className="day-strip" onClick={() => go("hours")}>
          <span>
            <Clock3 />
            Jornada laboral <ArrowRight />
          </span>
          <strong>{hms(data.workday.elapsed)}</strong>
          <small>
            {data.workday.running ? "En curso" : data.workday.elapsed ? "En pausa" : "Sin iniciar"} · Control
            de tiempo
          </small>
        </button>
        <article>
          <h2>
            <Target />
            Tareas pendientes <b>{tasks.length}</b>
          </h2>
          {tasks.slice(0, 3).map((t) => (
            <div className="overview-row" key={t.id}>
              <span>{t.title}</span>
              <small>{t.priority}</small>
            </div>
          ))}
          {!tasks.length && <p>No tienes tareas pendientes.</p>}
          <button onClick={() => go("tasks")}>
            Ver tareas <ArrowRight />
          </button>
        </article>
        <article>
          <h2>
            <WalletCards />
            Por cobrar <b>{money(pending)}</b>
          </h2>
          <small>Todos los meses</small>
          {outstanding.slice(0, 3).map((x) => (
            <div className="overview-row" key={x.id}>
              <span>
                {x.client || x.concept || x.number}
                {x.dueDate && <small>Vence el {x.dueDate.split("-").reverse().join("/")}</small>}
              </span>
              <b>{money(x.left)}</b>
            </div>
          ))}
          {!outstanding.length && <p>No hay facturas pendientes de cobro.</p>}
          <button onClick={() => go("finance")}>
            Ver facturación <ArrowRight />
          </button>
        </article>
      </div>
    </section>
  );
}
