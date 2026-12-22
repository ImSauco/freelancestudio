import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { client, type Session } from "../services/account";
import { licenseStatus } from "../plans";
import { Subscription, usePurchases } from "./Subscription";
import { CloudProvider } from "./CloudSync";
import type { useWorkspace } from "../workspace/useWorkspace";

const Account = createContext<{
  session: Session | null;
  setSession: (value: Session | null) => void;
  purchases: ReturnType<typeof usePurchases>;
} | null>(null);

export function AccountProvider({ children, workspace }: { children: ReactNode; workspace: ReturnType<typeof useWorkspace> }) {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => setSession(null), Math.max(0, session.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [session]);
  const purchases = usePurchases(session);
  return <Account.Provider value={{ session, setSession, purchases }}>
    <CloudProvider session={session} workspace={workspace}>{children}</CloudProvider>
  </Account.Provider>;
}

export function AccountPanel() {
  const account = useContext(Account);
  const [email, setEmail] = useState("");
  const [register, setRegister] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!client || !account) return null;
  const { session, setSession } = account;
  const reference = typeof licenseStatus === "object" && licenseStatus.accountId;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !client) return;
    setBusy(true);
    setMessage("");
    try {
      if (session) {
        setSession(null);
        await client.logout(session);
        setMessage("Sesión cerrada.");
      } else if (sent) {
        setSession(await client.verify(email.trim(), code.trim()));
        setEmail("");
        setSent(false);
        setRegister(false);
      } else {
        await client.request(email.trim(), register);
        setSent(true);
      }
    } catch (error) {
      setMessage(session ? "Sesión cerrada en Freelio. No se pudo confirmar el cierre en el servidor."
        : error instanceof Error && error.message === "limit" ? "Espera un momento antes de volver a intentarlo."
        : sent ? "No se pudo verificar el código. Comprueba el código y tu conexión."
        : "No se pudo solicitar el código. Revisa el correo y tu conexión.");
    } finally {
      setBusy(false);
      setCode("");
    }
  }

  return (
    <form className="panel plan-summary account-panel" onSubmit={submit}>
      <h3>Cuenta de Freelio</h3>
      {session ? <>
        <strong>{session.email}</strong>
        {reference && <small>{reference === session.id
          ? "La referencia de tu licencia coincide con esta cuenta."
          : "La licencia de este perfil tiene otra referencia de cuenta."}</small>}
        <small>La sesión termina al cerrar la aplicación o cuando caduca el acceso.</small>
        <Subscription key={session.id} purchases={account.purchases} />
      </> : sent ? <>
        <label>Código enviado a {email}
          <input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}"
            value={code} onChange={e => setCode(e.target.value)} disabled={busy} />
        </label>
      </> : <>
        <small>El acceso es opcional. Tu espacio se guardará en este dispositivo hasta que decidas activar la sincronización.</small>
        <label>Correo electrónico
          <input type="email" autoComplete="email" required value={email}
            onChange={e => setEmail(e.target.value)} disabled={busy} />
        </label>
      </>}
      <button className="settings-backup" type="submit" disabled={busy}>
        {busy ? "Un momento…" : session ? "Cerrar sesión" : sent ? "Verificar código"
          : register ? "Crear cuenta con código" : "Recibir código de acceso"}
      </button>
      {!session && <button type="button" className="account-switch" disabled={busy} onClick={() => {
        if (sent) setSent(false);
        else setRegister(!register);
        setMessage("");
        setCode("");
      }}>{sent ? "Cambiar correo o pedir otro código" : register ? "Ya tengo cuenta" : "Crear una cuenta"}</button>}
      {message && <small role="status">{message}</small>}
    </form>
  );
}
