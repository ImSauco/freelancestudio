import { quarterlySummary } from "../services/financials";
import { PageTitle } from "../SharedUI";
import type { AppData } from "../types";
import { moneyFormatter } from "../format";
export function Taxes({ data }: { data: AppData }) {
  const money = moneyFormatter(data.preferences.currency);
  const {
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
  } = quarterlySummary(data, new Date());
  return (
    <section className="page">
      <PageTitle kicker={`Trimestre ${quarter + 1} · ${start} / ${end}`} title="Impuestos y tesorería" />
      <p className="page-copy">Estimaciones orientativas. Confirma la presentación fiscal con tu asesoría.</p>
      <div className="tax-grid">
        <article>
          <span>IVA repercutido</span>
          <b>{money(vatInvoiced)}</b>
          <small>IVA de facturas emitidas</small>
        </article>
        <article>
          <span>IVA deducible</span>
          <b>{money(vatDeductible)}</b>
          <small>Según porcentaje marcado en gastos</small>
        </article>
        <article className="reserve">
          <span>IVA a reservar</span>
          <b>{money(vatResult)}</b>
          <small>Estimación para el modelo 303</small>
        </article>
        <article>
          <span>IRPF retenido</span>
          <b>{money(withheld)}</b>
          <small>Retenciones de tus facturas</small>
        </article>
        <article>
          <span>Pendiente de cobro</span>
          <b>{money(pending)}</b>
          <small>Facturas abiertas</small>
        </article>
        <article className="available">
          <span>Disponible estimado</span>
          <b>{money(available)}</b>
          <small>Cobrado menos gastos pagados e IVA reservado</small>
        </article>
      </div>
      <div className="panel">
        <div className="panel-head">
          <span>Resumen de caja</span>
          <small>Datos acumulados</small>
        </div>
        <div className="cash-row">
          <span>Cobrado</span>
          <b>{money(collected)}</b>
        </div>
        <div className="cash-row">
          <span>Gastos pagados</span>
          <b>-{money(paidExpenses)}</b>
        </div>
        <div className="cash-row">
          <span>Reserva fiscal estimada</span>
          <b>-{money(vatResult)}</b>
        </div>
      </div>
    </section>
  );
}
