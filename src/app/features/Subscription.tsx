import { useEffect, useRef, useState } from "react";
import type { Session } from "../services/account";
import { applyPurchase, licenseStatus, simulated } from "../plans";

const descriptions = {
  none: "Sin suscripción.",
  pending: "Suscripción sin acceso. Revisa el pago en Stripe.",
  active: "Suscripción activa.",
  ending: "Suscripción activa hasta el final del periodo contratado.",
};
type Status = {state: keyof typeof descriptions; pro: boolean; processing: boolean};
type Action = "status" | "checkout" | "portal" | "pro";
const mode = import.meta.env.VITE_BILLING_TEST === "true" ? "test"
  : import.meta.env.VITE_BILLING_LIVE === "true" ? "live" : "";

export function usePurchases(session: Session | null) {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{action: Action; href: string}>();
  const [error, setError] = useState(false);
  const inflight = useRef<AbortController | null>(null);

  async function run(action: Action, background = false) {
    if (inflight.current || !mode || !session || session.expires <= Date.now()) return;
    const controller = new AbortController();
    inflight.current = controller;
    setBusy(true);
    if (!background) setLink(undefined);
    setError(false);
    try {
      const response = await fetch(import.meta.env.VITE_SUPABASE_URL + "/functions/v1/billing", {
        method:"POST", headers:{
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization:"Bearer " + session.token, "Content-Type":"application/json",
        },
        redirect:"error", credentials:"omit",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        body: JSON.stringify({action,mode}),
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (controller.signal.aborted || session.expires <= Date.now()) return;
      if (typeof result.state === "string" && Object.hasOwn(descriptions,result.state) &&
          typeof result.pro === "boolean" && typeof result.processing === "boolean") {
        setStatus(result);
        const subscribed = result.state === "active" || result.state === "ending";
        applyPurchase(subscribed ? "subscription" : result.pro ? "pro" : undefined);
        setLink(previous => previous?.action === "pro" && (result.pro || result.processing) ||
          previous?.action === "checkout" && result.state !== "none" ? undefined : previous);
      } else {
        const url = new URL(result.url);
        const origin = action === "portal" ? "https://billing.stripe.com" : "https://checkout.stripe.com";
        if (action === "status" || url.origin !== origin || url.username || url.password) throw Error();
        setLink({action,href:url.href});
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(true);
        if (action === "status") {
          setStatus(undefined);
          applyPurchase();
        }
      }
    } finally {
      if (inflight.current === controller) {
        inflight.current = null;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    setStatus(undefined);
    setLink(undefined);
    setBusy(false);
    setError(false);
    if (!session || !mode) return;
    const refresh = () => void run("status", true);
    refresh();
    const timer = setInterval(refresh, 120000);
    window.addEventListener("focus",refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus",refresh);
      inflight.current?.abort();
      inflight.current = null;
      applyPurchase();
    };
  },[session]);
  return {status,busy,link,error,run};
}

export function Subscription({purchases}: {purchases: ReturnType<typeof usePurchases>}) {
  if (!mode) return null;
  const {status,busy,link,error,run} = purchases;
  const local = typeof licenseStatus === "object";
  return (
    <section className="subscription-test">
      <h4>Compras y suscripción{mode === "test" ? " · Pruebas" : ""}</h4>
      {mode === "test" && <small>Usa solo datos de prueba. Los permisos se aplican en esta sesión de pruebas.</small>}
      {simulated && <small>La simulación de desarrollo tiene prioridad sobre las compras.</small>}
      <small>Pro es un pago único. La suscripción incluye Pro mientras esté activa y se renueva hasta que la canceles. Stripe muestra el importe antes de confirmar.</small>
      <small>Para usar las compras de tu cuenta necesitas iniciar sesión y tener conexión. Las licencias de archivo siguen funcionando sin conexión.</small>
      <small role="status">{busy ? "Consultando…" : error ? "No se pudo verificar el pago. Actualiza el estado antes de volver a pagar."
        : status ? descriptions[status.state] : ""}</small>
      {status?.pro && <small>Compra de Pro verificada.</small>}
      {status?.processing && <small>Pago de Pro en proceso.</small>}
      {link && <>
        <a href={link.href} target="_blank" rel="noopener noreferrer">Abrir Stripe en el navegador ↗</a>
        <small>Al volver, actualiza el estado para comprobar los cambios.</small>
      </>}
      <div>
        <button type="button" className="settings-backup" disabled={busy} onClick={() => run("status")}>Actualizar estado</button>
        {status && !link && !error && <>
          {status.state === "none" && !local && !status.pro && !status.processing &&
            <button type="button" className="settings-backup" disabled={busy} onClick={() => run("pro")}>Comprar Pro</button>}
          {status.state === "none" && !status.processing &&
            <button type="button" className="settings-backup" disabled={busy} onClick={() => run("checkout")}>Suscribirme</button>}
          {(status.state !== "none" || status.pro) &&
            <button type="button" className="settings-backup" disabled={busy} onClick={() => run("portal")}>Gestionar en Stripe</button>}
        </>}
      </div>
    </section>
  );
}
